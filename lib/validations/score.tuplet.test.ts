import assert from 'node:assert/strict';
import test from 'node:test';
import { scoreDocumentSchema } from './score.ts';

function baseDocument() {
  return {
    version: '2.0',
    scoreId: 'tuplet-schema-test',
    title: '三连音校验',
    producer: 'www.ocarinana.com',
    measures: [
      {
        id: 'm1',
        elements: [
          { id: 'n1', type: 'note', value: '1', duration: '1/8' },
          { id: 'n2', type: 'note', value: '2', duration: '1/8' },
          { id: 'n3', type: 'rest', value: '0', duration: '1/8' },
          { id: 'n4', type: 'note', value: '#4', duration: '1/8' },
          { id: 'n5', type: 'note', value: '5', duration: '1/8' },
          { id: 'n6', type: 'note', value: '6', duration: '1/8' },
          { id: 'bar', type: 'barline', value: '|' },
        ],
      },
    ],
    sections: [],
    playbackOrder: [],
    settings: {
      instrumentType: '12-hole',
      keySignature: 'C',
      timeSignature: '4/4',
      tempo: 72,
      showTempo: false,
      skin: 'white',
      showLyrics: true,
      showFingering: true,
    },
  };
}

const triplet = {
  id: 't1',
  startMeasureIndex: 0,
  startNoteIndex: 0,
  endMeasureIndex: 0,
  endNoteIndex: 2,
  actualNotes: 3,
  normalNotes: 2,
};

test('合法三连音与通用 #4 可保存', () => {
  const doc = baseDocument() as unknown as { tupletGroups: unknown[] };
  doc.tupletGroups = [triplet];
  const parsed = scoreDocumentSchema.parse(doc);
  assert.equal(parsed.tupletGroups.length, 1);
  assert.equal(parsed.measures[0] && !Array.isArray(parsed.measures[0]) ? parsed.measures[0].elements[3].id : '', 'n4');
});

test('连音组的比例、数量、元素类型、跨小节、越界和重叠会被拒绝', () => {
  const cases = [
    [{ ...triplet, actualNotes: 4 }],
    [{ ...triplet, endNoteIndex: 1 }],
    [{ ...triplet, startNoteIndex: 4, endNoteIndex: 6 }],
    [triplet, { ...triplet, id: 't2', startNoteIndex: 2, endNoteIndex: 4 }],
    [triplet, { ...triplet, id: 't1' }],
    [{ ...triplet, startMeasureIndex: 0, endMeasureIndex: 1 }],
    [{ ...triplet, startMeasureIndex: 4, endMeasureIndex: 4 }],
  ];

  for (const tupletGroups of cases) {
    const doc = baseDocument() as unknown as { tupletGroups: unknown[] };
    doc.tupletGroups = tupletGroups;
    assert.equal(scoreDocumentSchema.safeParse(doc).success, false);
  }
});
