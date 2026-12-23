import assert from 'node:assert/strict';
import test from 'node:test';
import { scoreDocumentSchema } from './score.ts';

function baseDocument() {
  return {
    version: '2.0',
    scoreId: 'schema-test',
    title: '校验测试',
    producer: 'www.ocarinana.com',
    measures: [
      {
        id: 'm1',
        elements: [
          { id: 'n1', type: 'note', value: '1', duration: '1/4' },
          { id: 'n2', type: 'note', value: '2', duration: '1/4' },
        ],
      },
    ],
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

test('校验接受合法的 finger/key 分离与分段调性', () => {
  const doc = baseDocument();
  (doc.settings as Record<string, unknown>).fingeringKey = 'C';
  const changed = doc as typeof doc & { keyChanges: Array<Record<string, unknown>> };
  changed.keyChanges = [
    {
      id: 'k1',
      anchor: { measureId: 'm1', beforeElementId: 'n2' },
      keySignature: 'G',
      fingeringKey: 'F',
    },
    {
      id: 'k2-after-last',
      anchor: { measureId: 'm1', beforeElementId: null, afterElementId: 'n2' },
      keySignature: 'C',
    },
  ];

  const parsed = scoreDocumentSchema.parse(doc);
  assert.equal(parsed.settings.fingeringKey, 'C');
  assert.equal(parsed.keyChanges.length, 2);
  assert.deepEqual(parsed.keyChanges[0].anchor, { measureId: 'm1', beforeElementId: 'n2' });
  assert.deepEqual(parsed.keyChanges[1].anchor, {
    measureId: 'm1',
    beforeElementId: null,
    afterElementId: 'n2',
  });
});

test('12 个记谱调号均可保存，独立指法只允许 C/F/G', () => {
  for (const key of ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']) {
    const doc = baseDocument();
    (doc.settings as Record<string, unknown>).keySignature = key;
    (doc.settings as Record<string, unknown>).fingeringKey = 'C';
    assert.equal(scoreDocumentSchema.safeParse(doc).success, true, key);
  }
  for (const fingering of ['C', 'F', 'G']) {
    const doc = baseDocument();
    (doc.settings as Record<string, unknown>).fingeringKey = fingering;
    assert.equal(scoreDocumentSchema.safeParse(doc).success, true, fingering);
  }
});

test('不支持的调号、拍号与指法会被拒绝，不再静默回落', () => {
  for (const [field, value] of [
    ['keySignature', 'G#'],
    ['keySignature', 'H'],
    ['timeSignature', '9/8'],
    ['timeSignature', '12/8'],
    ['fingeringKey', 'Bb'],
  ] as const) {
    const doc = baseDocument();
    (doc.settings as Record<string, unknown>)[field] = value;
    assert.equal(scoreDocumentSchema.safeParse(doc).success, false, `${field}=${value}`);
  }
});

test('调性切换的 id、锚点和位置有唯一性与存在性校验', () => {
  const valid = baseDocument();
  const change = {
    id: 'k1',
    anchor: { measureId: 'm1', beforeElementId: 'n2' },
    keySignature: 'G' as const,
  };
  (valid as unknown as { keyChanges: unknown[] }).keyChanges = [change];
  assert.equal(scoreDocumentSchema.safeParse(valid).success, true);

  for (const changeList of [
    [change, { ...change, id: 'k2' }],
    [change, { ...change, anchor: { measureId: 'm1', beforeElementId: 'n1' } }],
    [{ ...change, anchor: { measureId: 'm1', beforeElementId: 'missing' } }],
    [{ ...change, anchor: { measureId: 'missing', beforeElementId: 'n2' } }],
    [{ ...change, anchor: { measureId: 'm1', beforeElementId: null, afterElementId: 'missing' } }],
    [{ ...change, anchor: { measureId: 'm1', beforeElementId: null } }],
    [{ ...change, anchor: { measureId: 'm1', beforeElementId: 'n2', afterElementId: 'n2' } }],
  ]) {
    const doc = baseDocument() as unknown as { keyChanges: unknown[] };
    doc.keyChanges = changeList;
    assert.equal(scoreDocumentSchema.safeParse(doc).success, false);
  }
});
