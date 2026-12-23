import assert from 'node:assert/strict';
import test from 'node:test';
import type { ScoreDocument, TupletGroup } from './types.ts';
import {
  findTupletGroupAtPosition,
  getTupletMeasureBeats,
  normalizeTupletGroups,
  reindexTupletGroupsAfterElementDelete,
  reindexTupletGroupsAfterElementInsert,
  reindexTupletGroupsAfterMeasureDelete,
} from './tuplets.ts';
import { getExpectedMeasureBeats } from './rhythm.ts';
import { buildScorePlaybackTimeline } from '../audio/score-playback.ts';

function makeDocument(elements: ScoreDocument['measures'][number]['elements']): ScoreDocument {
  return {
    version: '2.0',
    scoreId: 'tuplet-test',
    title: '三连音测试',
    producer: 'www.ocarinana.com',
    measures: [{ id: 'm1', elements }],
    ties: [],
    beams: [],
    lyrics: [],
    sections: [],
    playbackOrder: [],
    settings: {
      instrumentType: '12-hole',
      keySignature: 'C',
      timeSignature: '4/4',
      tempo: 120,
      showTempo: true,
      skin: 'white',
      showLyrics: false,
      showFingering: true,
    },
  };
}

const triplet: TupletGroup = {
  id: 'triplet-1',
  startMeasureIndex: 0,
  startNoteIndex: 3,
  endMeasureIndex: 0,
  endNoteIndex: 5,
  actualNotes: 3,
  normalNotes: 2,
};

test('三连音使 4/4 小节从 4.5 拍回到 4 拍，三个八分音符各占 1/3 拍', () => {
  const doc = makeDocument([
    { id: 'q1', type: 'note', value: '1', duration: '1/4' },
    { id: 'q2', type: 'note', value: '2', duration: '1/4' },
    { id: 'q3', type: 'note', value: '3', duration: '1/4' },
    { id: 'e1', type: 'note', value: '4', duration: '1/8' },
    { id: 'e2', type: 'note', value: '5', duration: '1/8' },
    { id: 'e3', type: 'note', value: '6', duration: '1/8' },
  ]);

  assert.equal(getExpectedMeasureBeats('4/4'), 4);
  assert.equal(getTupletMeasureBeats(doc.measures[0], [], 0), 4.5);

  doc.tupletGroups = [triplet];
  assert.equal(getTupletMeasureBeats(doc.measures[0], doc.tupletGroups, 0), 4);
  assert.equal(findTupletGroupAtPosition(doc.tupletGroups, 0, 3)?.id, 'triplet-1');
  assert.equal(findTupletGroupAtPosition(doc.tupletGroups, 0, 2), null);

  const timeline = buildScorePlaybackTimeline(doc);
  assert.equal(timeline.totalBeats, 4);
  assert.deepEqual(
    timeline.steps.slice(3).map((step) => step.durationBeat),
    [1 / 3, 1 / 3, 1 / 3]
  );
});

test('normalize 只保留结构合法、3:2/2:3 且不重叠的组', () => {
  const doc = makeDocument([
    { id: 'n1', type: 'note', value: '1', duration: '1/8' },
    { id: 'n2', type: 'note', value: '2', duration: '1/8' },
    { id: 'n3', type: 'rest', value: '0', duration: '1/8' },
    { id: 'n4', type: 'note', value: '3', duration: '1/8' },
    { id: 'n5', type: 'note', value: '4', duration: '1/8' },
    { id: 'n6', type: 'note', value: '5', duration: '1/8' },
    { id: 'bar1', type: 'barline', value: '|' },
  ]);
  const valid = normalizeTupletGroups([triplet], doc.measures);
  assert.deepEqual(valid, [triplet]);

  const invalid = normalizeTupletGroups([
    triplet,
    { ...triplet, id: 'overlap', startNoteIndex: 2, endNoteIndex: 4 },
    { ...triplet, id: 'bad-count', endNoteIndex: 4 },
    { ...triplet, id: 'bad-ratio', actualNotes: 4, normalNotes: 2 },
    { ...triplet, id: 'not-note', startNoteIndex: 4, endNoteIndex: 6 },
  ], doc.measures);
  assert.deepEqual(invalid.map((group) => group.id), ['triplet-1']);
});

test('2:3 连音组也可解析：两个八分音符占通常三个八分音符的时值', () => {
  const doc = makeDocument([
    { id: 'd1', type: 'note', value: '1', duration: '1/8' },
    { id: 'd2', type: 'rest', value: '0', duration: '1/8' },
  ]);
  doc.tupletGroups = [{
    id: 'duplet-1',
    startMeasureIndex: 0,
    startNoteIndex: 0,
    endMeasureIndex: 0,
    endNoteIndex: 1,
    actualNotes: 2,
    normalNotes: 3,
  }];
  assert.equal(getTupletMeasureBeats(doc.measures[0], doc.tupletGroups, 0), 1.5);
  assert.equal(buildScorePlaybackTimeline(doc).steps[0].durationBeat, 0.75);
});

test('插入/删除/删除小节后三连音索引保持正确或自动失效', () => {
  const after = reindexTupletGroupsAfterElementInsert([triplet], 0, 4, 1);
  assert.deepEqual(after, []);
  assert.equal(reindexTupletGroupsAfterElementInsert([triplet], 0, 6, 1)[0].startNoteIndex, 3);
  assert.equal(reindexTupletGroupsAfterElementInsert([triplet], 0, 0, 1)[0].startNoteIndex, 4);
  assert.equal(reindexTupletGroupsAfterElementInsert([triplet], 0, 1, 1)[0].startNoteIndex, 4);

  assert.deepEqual(reindexTupletGroupsAfterElementDelete([triplet], 0, 4, 1), []);
  assert.equal(reindexTupletGroupsAfterElementDelete([triplet], 0, 0, 1)[0].startNoteIndex, 2);
  assert.equal(reindexTupletGroupsAfterElementDelete([triplet], 0, 6, 1)[0].startNoteIndex, 3);

  const anotherMeasure = { ...triplet, startMeasureIndex: 1, endMeasureIndex: 1 };
  assert.equal(reindexTupletGroupsAfterMeasureDelete([anotherMeasure], 0)[0].startMeasureIndex, 0);
  assert.deepEqual(reindexTupletGroupsAfterMeasureDelete([triplet], 0), []);
});
