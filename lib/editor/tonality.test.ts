import assert from 'node:assert/strict';
import test from 'node:test';
import type { ScoreDocument, ScoreTonalityChange } from './types.ts';
import {
  buildElementTonalityMap,
  formatTonalityHintBadge,
  getEffectiveFingeringKey,
  getInitialTonality,
  getTonalityHints,
  getTonalityChangePosition,
  getTonalityInsertAnchorAfterSelection,
  hasAdvancedTonality,
  normalizeTonalityChanges,
  relocateTonalityChangesBeforeElementDelete,
  resolveTonalityAtPosition,
  sortTonalityChangesByPosition,
} from './tonality.ts';

function makeDocument(): ScoreDocument {
  return {
    version: '2.0',
    scoreId: 'tonality-test',
    title: '分段调性测试',
    producer: 'www.ocarinana.com',
    measures: [
      {
        id: 'm1',
        elements: [
          { id: 'm1n1', type: 'note', value: '1', duration: '1/4' },
          { id: 'm1n2', type: 'note', value: '2', duration: '1/4' },
          { id: 'm1n3', type: 'note', value: '3', duration: '1/4' },
        ],
      },
      {
        id: 'm2',
        elements: [
          { id: 'm2n1', type: 'note', value: '5', duration: '1/4' },
          { id: 'm2n2', type: 'note', value: '6', duration: '1/4' },
        ],
      },
    ],
    ties: [],
    beams: [],
    expressions: [],
    lyrics: [],
    sections: [],
    playbackOrder: [],
    settings: {
      instrumentType: '12-hole',
      keySignature: 'F',
      timeSignature: '4/4',
      tempo: 72,
      showTempo: false,
      skin: 'white',
      showLyrics: true,
      showFingering: true,
    },
  };
}

const changeAtM1N2: ScoreTonalityChange = {
  id: 'k1',
  anchor: { measureId: 'm1', beforeElementId: 'm1n2' },
  keySignature: 'G',
  fingeringKey: 'G',
};

const changeAtM2N2: ScoreTonalityChange = {
  id: 'k2',
  anchor: { measureId: 'm2', beforeElementId: 'm2n2' },
  keySignature: 'C',
};

test('指法默认跟随调号，也可单独指定且不受旧字段影响', () => {
  assert.deepEqual(getInitialTonality({ keySignature: 'F' }), {
    keySignature: 'F',
    fingeringKey: 'F',
  });
  assert.deepEqual(getInitialTonality({ keySignature: 'F', fingeringKey: 'C' }), {
    keySignature: 'F',
    fingeringKey: 'C',
  });
  assert.equal(getEffectiveFingeringKey({ keySignature: 'G' }), 'G');
  assert.deepEqual(getInitialTonality({ keySignature: 'D' }), {
    keySignature: 'D',
    fingeringKey: 'C',
  });
  assert.equal(getEffectiveFingeringKey(null), 'C');
});

test('分段调性按元素锚点依次生效，并保持上一个状态到下一段', () => {
  const doc = makeDocument();
  doc.keyChanges = [changeAtM2N2, changeAtM1N2];

  assert.deepEqual(resolveTonalityAtPosition(doc, 0, 0), { keySignature: 'F', fingeringKey: 'F' });
  assert.deepEqual(resolveTonalityAtPosition(doc, 0, 1), { keySignature: 'G', fingeringKey: 'G' });
  assert.deepEqual(resolveTonalityAtPosition(doc, 0, 2), { keySignature: 'G', fingeringKey: 'G' });
  assert.deepEqual(resolveTonalityAtPosition(doc, 1, 0), { keySignature: 'G', fingeringKey: 'G' });
  assert.deepEqual(resolveTonalityAtPosition(doc, 1, 1), { keySignature: 'C', fingeringKey: 'C' });

  const map = buildElementTonalityMap(doc);
  assert.deepEqual(map.get('m1n1'), { keySignature: 'F', fingeringKey: 'F' });
  assert.deepEqual(map.get('m1n2'), { keySignature: 'G', fingeringKey: 'G' });
  assert.deepEqual(map.get('m2n1'), { keySignature: 'G', fingeringKey: 'G' });
  assert.deepEqual(map.get('m2n2'), { keySignature: 'C', fingeringKey: 'C' });
});

test('切换可以只换指法而保持调号，并由 normalize 按位置排序', () => {
  const doc = makeDocument();
  const onlyFingering: ScoreTonalityChange = {
    id: 'fingering-only',
    anchor: { measureId: 'm2', beforeElementId: 'm2n1' },
    keySignature: 'F',
    fingeringKey: 'C',
  };
  doc.keyChanges = [changeAtM2N2, changeAtM1N2, onlyFingering];
  const normalized = normalizeTonalityChanges(doc.keyChanges, doc.measures);

  assert.deepEqual(normalized.map((change) => change.id), ['k1', 'fingering-only', 'k2']);
  assert.deepEqual(resolveTonalityAtPosition(doc, 1, 0), { keySignature: 'F', fingeringKey: 'C' });
  assert.deepEqual(resolveTonalityAtPosition(doc, 1, 1), { keySignature: 'C', fingeringKey: 'C' });
  assert.equal(getTonalityChangePosition(onlyFingering, doc.measures)?.elementIndex, 0);
  assert.deepEqual(
    sortTonalityChangesByPosition(doc.keyChanges, doc.measures).map((change) => change.id),
    ['k1', 'fingering-only', 'k2']
  );
});

test('normalize 丢掉失效锚点、重复 id 与重复位置', () => {
  const doc = makeDocument();
  const normalized = normalizeTonalityChanges(
    [
      changeAtM1N2,
      { ...changeAtM1N2, id: 'duplicate-position' },
      { ...changeAtM1N2, id: 'k1', anchor: { measureId: 'm2', beforeElementId: 'm2n1' } },
      { ...changeAtM1N2, id: 'missing', anchor: { measureId: 'm1', beforeElementId: 'gone' } },
      { ...changeAtM1N2, id: 'bad-key', keySignature: 'D' },
      { ...changeAtM1N2, id: 'bad-fingering', fingeringKey: 'Bb' },
    ],
    doc.measures
  );

  assert.deepEqual(normalized.map((change) => change.id), ['k1']);
  assert.deepEqual(normalizeTonalityChanges([], doc.measures), []);
});

test('删除锚点元素时调性切换移到下一个元素，末尾则移除', () => {
  const doc = makeDocument();
  const moved = relocateTonalityChangesBeforeElementDelete(
    [changeAtM1N2],
    doc.measures[0],
    1,
    1
  );
  assert.equal(moved[0].anchor.beforeElementId, 'm1n3');

  const removed = relocateTonalityChangesBeforeElementDelete(
    [changeAtM1N2],
    doc.measures[0],
    1,
    2
  );
  assert.deepEqual(removed, []);
});

test('高级调性识别：分段切换或独立指法会禁用单键变体生成', () => {
  const doc = makeDocument();
  assert.equal(hasAdvancedTonality(doc), false);
  doc.settings.fingeringKey = 'C';
  assert.equal(hasAdvancedTonality(doc), true);
  doc.settings.fingeringKey = 'F';
  assert.equal(hasAdvancedTonality(doc), false);
  doc.keyChanges = [changeAtM1N2];
  assert.equal(hasAdvancedTonality(doc), true);
  const notationOnly = makeDocument();
  notationOnly.settings.keySignature = 'D';
  assert.equal(hasAdvancedTonality(notationOnly), true);
});

test('轻提示：普通单调性谱无提示，高级调性从起始与切换点依次编号', () => {
  const plain = makeDocument();
  assert.deepEqual(getTonalityHints(plain), []);

  const doc = makeDocument();
  doc.keyChanges = [changeAtM1N2];
  const hints = getTonalityHints(doc);
  assert.deepEqual(hints.map((hint) => [hint.index, hint.kind, hint.anchorElementId]), [
    [1, 'initial', 'm1n1'],
    [2, 'change', 'm1n2'],
  ]);
  assert.deepEqual(hints.map((hint) => [hint.keySignature, hint.fingeringKey]), [
    ['F', 'F'],
    ['G', 'G'],
  ]);
  assert.equal(hints[1].changeId, 'k1');
  assert.deepEqual([1, 2, 20, 21].map(formatTonalityHintBadge), ['①', '②', '⑳', '(21)']);
});

test('切换按钮：新节点锚在选中音之后，未来插入的新音也立即使用新调号', () => {
  const doc = makeDocument();
  const afterSecond = getTonalityInsertAnchorAfterSelection(doc, 0, 1);
  assert.deepEqual(afterSecond, {
    measureId: 'm1',
    afterElementId: 'm1n2',
    measureIndex: 0,
    elementIndex: 2,
  });

  const afterLast = getTonalityInsertAnchorAfterSelection(doc, 0, 2);
  assert.equal(afterLast?.afterElementId, 'm1n3');
  assert.equal(afterLast?.elementIndex, 3);

  doc.keyChanges = [{
    id: 'after-last',
    anchor: { measureId: 'm1', beforeElementId: null, afterElementId: 'm1n3' },
    keySignature: 'G',
  }];
  assert.equal(getTonalityChangePosition(doc.keyChanges[0], doc.measures)?.elementIndex, 3);
  assert.deepEqual(resolveTonalityAtPosition(doc, 0, 2), { keySignature: 'F', fingeringKey: 'F' });

  doc.measures[0].elements.push({ id: 'm1n4', type: 'note', value: '4', duration: '1/4' });
  assert.deepEqual(resolveTonalityAtPosition(doc, 0, 3), { keySignature: 'G', fingeringKey: 'G' });
  assert.equal(getTonalityHints(doc)[1].anchorElementId, 'm1n4');

  const afterNone = getTonalityInsertAnchorAfterSelection(doc, null, null);
  assert.equal(afterNone?.measureIndex, 1);
  assert.equal(afterNone?.afterElementId, 'm2n2');
  assert.deepEqual(normalizeTonalityChanges(doc.keyChanges, doc.measures), doc.keyChanges);
  assert.equal(getTonalityInsertAnchorAfterSelection({ ...doc, measures: [] }, null, null), null);
});

test('after 锚点删除后回到删除位置的边界', () => {
  const doc = makeDocument();
  const afterLast: ScoreTonalityChange = {
    id: 'after-last',
    anchor: { measureId: 'm1', beforeElementId: null, afterElementId: 'm1n3' },
    keySignature: 'G',
  };
  const moved = relocateTonalityChangesBeforeElementDelete([afterLast], doc.measures[0], 2, 1);
  assert.equal(moved.length, 1);
  assert.equal(moved[0].anchor.afterElementId, 'm1n2');
});
