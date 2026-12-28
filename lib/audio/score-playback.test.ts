import assert from 'node:assert/strict';
import test from 'node:test';
import type { ScoreDocument, ScoreElement } from '../editor/types';
import {
  buildScorePlaybackTimeline,
  getDurationBeats,
  getNoteFrequency,
  getNoteMidi,
  getFingeringNoteFrequency,
  normalizeTempo,
} from './score-playback.ts';

function makeDocument(overrides: Partial<ScoreDocument> = {}): Partial<ScoreDocument> {
  return {
    measures: [
      {
        id: 'm1',
        elements: [
          { id: 'n1', type: 'note', value: '1', duration: '1/4' },
          { id: 'n2', type: 'note', value: '2', duration: '1/4' },
          { id: 'e1', type: 'extension', value: '-', duration: '1/4' },
          { id: 'r1', type: 'rest', value: '0', duration: '1/4' },
        ],
      },
      {
        id: 'm2',
        elements: [
          { id: 'n3', type: 'note', value: '3', duration: '1/2' },
          { id: 'n4', type: 'note', value: '4', duration: '1/4' },
          { id: 'n5', type: 'note', value: '5', duration: '1/4' },
        ],
      },
    ],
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
    ...overrides,
  } as unknown as Partial<ScoreDocument>;
}

function makeSingleMeasureDocument(elements: ScoreElement[]): Partial<ScoreDocument> {
  return makeDocument({
    measures: [{ id: 'm1', elements }],
  });
}

function makeTie(
  id: string,
  startMeasureIndex: number,
  startNoteIndex: number,
  endMeasureIndex: number,
  endNoteIndex: number
) {
  return { id, startMeasureIndex, startNoteIndex, endMeasureIndex, endNoteIndex };
}

test('时值换算：四分音符为一拍，附点乘 1.5', () => {
  assert.equal(getDurationBeats('1/4'), 1);
  assert.equal(getDurationBeats('1/2'), 2);
  assert.equal(getDurationBeats('1'), 4);
  assert.equal(getDurationBeats('1/8'), 0.5);
  assert.equal(getDurationBeats('1/4', true), 1.5);
  assert.equal(getDurationBeats(undefined), 1);
});

test('音高换算：1=C/F/G 与高低音点', () => {
  assert.equal(getNoteMidi('1', false, false, 'C'), 72);
  assert.equal(getNoteMidi('1', true, false, 'C'), 84);
  assert.equal(getNoteMidi('6', false, true, 'C'), 69);
  assert.equal(getNoteMidi('1', false, false, 'F'), 77);
  assert.equal(getNoteMidi('1', false, false, 'G'), 79);
  assert.equal(getNoteMidi('1', false, false, 'D'), 74);
  assert.equal(getNoteMidi('1', false, false, 'F#'), 78);
  assert.equal(getNoteMidi('1', false, false, 'Bb'), 82);
  assert.equal(getNoteMidi('b7', false, false, 'C'), 82);
  assert.equal(getNoteMidi('#6', false, false, 'C'), 82);

  assert.ok(Math.abs(getNoteFrequency('1', false, false, 'C') - 523.2511) < 0.01);
  assert.ok(Math.abs(getNoteFrequency('6', false, true, 'C') - 440) < 0.01);
  assert.ok(Math.abs(getNoteFrequency('1', false, false, 'G') - 783.9909) < 0.01);
});

test('指法表的音名换算与谱面一致', () => {
  assert.ok(Math.abs(getFingeringNoteFrequency('1', 'basic', 'C') - 523.2511) < 0.01);
  assert.ok(Math.abs(getFingeringNoteFrequency('6', 'low', 'C') - 440) < 0.01);
  assert.ok(Math.abs(getFingeringNoteFrequency('1', 'high', 'C') - 1046.5023) < 0.01);
});

test('设置值兜底：速度限制在 40–300', () => {
  assert.equal(normalizeTempo(undefined), 120);
  assert.equal(normalizeTempo(20), 40);
  assert.equal(normalizeTempo(300), 300);
  assert.equal(normalizeTempo(999), 300);
});

test('时间线在调性切换处切换音高基准，指法独立不影响音高', () => {
  const timeline = buildScorePlaybackTimeline(
    makeDocument({
      measures: [{
        id: 'm1',
        elements: [
          { id: 'n1', type: 'note', value: '1', duration: '1/4' },
          { id: 'n2', type: 'note', value: '1', duration: '1/4' },
          { id: 'n3', type: 'note', value: '1', duration: '1/4' },
        ],
      }],
      settings: {
        instrumentType: '12-hole',
        keySignature: 'F',
        fingeringKey: 'C',
        timeSignature: '4/4',
        tempo: 72,
        showTempo: false,
        skin: 'white',
        showLyrics: false,
        showFingering: true,
      },
      keyChanges: [
        {
          id: 'k1',
          anchor: { measureId: 'm1', beforeElementId: 'n2' },
          keySignature: 'G',
          fingeringKey: 'F',
        },
      ],
    })
  );

  assert.deepEqual(timeline.steps.map((step) => step.midi), [77, 79, 79]);
  assert.deepEqual(timeline.steps.map((step) => step.value), ['1', '1', '1']);
});

test('时间线：休止符占时间，增时线并入前一个音', () => {
  const timeline = buildScorePlaybackTimeline(makeDocument());

  assert.equal(timeline.totalBeats, 8);
  assert.deepEqual(
    timeline.steps.map((step) => [step.type, step.value ?? '-', step.startBeat, step.durationBeat]),
    [
      ['note', '1', 0, 1],
      ['note', '2', 1, 2],
      ['rest', '-', 3, 1],
      ['note', '3', 4, 2],
      ['note', '4', 6, 1],
      ['note', '5', 7, 1],
    ]
  );
  assert.equal(timeline.tempo, 120);
});

test('延长线后的第一个同音并入前音但仍单独高亮，再下一个同音重新发声', () => {
  const timeline = buildScorePlaybackTimeline(
    makeSingleMeasureDocument([
      { id: 'n1', type: 'note', value: '6', duration: '1/4' },
      { id: 'e1', type: 'extension', value: '-', duration: '1/4' },
      { id: 'e2', type: 'extension', value: '-', duration: '1/4' },
      { id: 'n2', type: 'note', value: '6', duration: '1/4' },
      { id: 'n3', type: 'note', value: '6', duration: '1/4' },
    ])
  );

  assert.equal(timeline.totalBeats, 5);
  assert.deepEqual(
    timeline.steps.map(({ type, value, startBeat, durationBeat, elementIndex }) => [
      type,
      value,
      startBeat,
      durationBeat,
      elementIndex,
    ]),
    [
      ['note', '6', 0, 4, 0],
      ['note', '6', 4, 1, 4],
    ]
  );
  assert.deepEqual(
    timeline.cursorSteps.map(({ type, value, startBeat, durationBeat, elementIndex }) => [
      type,
      value,
      startBeat,
      durationBeat,
      elementIndex,
    ]),
    [
      ['note', '6', 0, 3, 0],
      ['note', '6', 3, 1, 3],
      ['note', '6', 4, 1, 4],
    ]
  );
});

test('小节线不会中断延长线后的同音续接', () => {
  const timeline = buildScorePlaybackTimeline(
    makeSingleMeasureDocument([
      { id: 'n1', type: 'note', value: '6', duration: '1/4' },
      { id: 'e1', type: 'extension', value: '-', duration: '1/4' },
      { id: 'b1', type: 'barline', value: '|' },
      { id: 'n2', type: 'note', value: '6', duration: '1/4' },
      { id: 'n3', type: 'note', value: '6', duration: '1/4' },
    ])
  );

  assert.deepEqual(
    timeline.steps.map(({ type, value, startBeat, durationBeat, elementIndex }) => [
      type,
      value,
      startBeat,
      durationBeat,
      elementIndex,
    ]),
    [
      ['note', '6', 0, 3, 0],
      ['note', '6', 3, 1, 4],
    ]
  );
  assert.deepEqual(
    timeline.cursorSteps.map(({ type, value, startBeat, durationBeat, elementIndex }) => [
      type,
      value,
      startBeat,
      durationBeat,
      elementIndex,
    ]),
    [
      ['note', '6', 0, 2, 0],
      ['note', '6', 2, 1, 3],
      ['note', '6', 3, 1, 4],
    ]
  );
});

test('连续同音且没有延长线时仍逐个发声', () => {
  const timeline = buildScorePlaybackTimeline(
    makeSingleMeasureDocument([
      { id: 'n1', type: 'note', value: '6', duration: '1/4' },
      { id: 'n2', type: 'note', value: '6', duration: '1/4' },
      { id: 'n3', type: 'note', value: '6', duration: '1/4' },
    ])
  );

  assert.deepEqual(
    timeline.steps.map(({ startBeat, durationBeat, elementIndex }) => [startBeat, durationBeat, elementIndex]),
    [
      [0, 1, 0],
      [1, 1, 1],
      [2, 1, 2],
    ]
  );
});

test('音高或音区不同不会误并入', () => {
  const differentPitch = buildScorePlaybackTimeline(
    makeSingleMeasureDocument([
      { id: 'n1', type: 'note', value: '6', duration: '1/4' },
      { id: 'e1', type: 'extension', value: '-', duration: '1/4' },
      { id: 'n2', type: 'note', value: '7', duration: '1/4' },
      { id: 'n3', type: 'note', value: '7', duration: '1/4' },
    ])
  );
  const differentRegister = buildScorePlaybackTimeline(
    makeSingleMeasureDocument([
      { id: 'n1', type: 'note', value: '6', duration: '1/4' },
      { id: 'e1', type: 'extension', value: '-', duration: '1/4' },
      { id: 'n2', type: 'note', value: '6', duration: '1/4', hasHighDot: true },
      { id: 'n3', type: 'note', value: '6', duration: '1/4', hasHighDot: true },
    ])
  );

  assert.deepEqual(
    differentPitch.steps.map(({ startBeat, durationBeat, elementIndex }) => [startBeat, durationBeat, elementIndex]),
    [
      [0, 2, 0],
      [2, 1, 2],
      [3, 1, 3],
    ]
  );
  assert.deepEqual(
    differentRegister.steps.map(({ startBeat, durationBeat, elementIndex }) => [startBeat, durationBeat, elementIndex]),
    [
      [0, 2, 0],
      [2, 1, 2],
      [3, 1, 3],
    ]
  );
});

test('休止符会中断延长线后的同音续接', () => {
  const timeline = buildScorePlaybackTimeline(
    makeSingleMeasureDocument([
      { id: 'n1', type: 'note', value: '6', duration: '1/4' },
      { id: 'e1', type: 'extension', value: '-', duration: '1/4' },
      { id: 'r1', type: 'rest', value: '0', duration: '1/4' },
      { id: 'n2', type: 'note', value: '6', duration: '1/4' },
    ])
  );

  assert.deepEqual(
    timeline.steps.map(({ type, startBeat, durationBeat, elementIndex }) => [
      type,
      startBeat,
      durationBeat,
      elementIndex,
    ]),
    [
      ['note', 0, 2, 0],
      ['rest', 2, 1, 2],
      ['note', 3, 1, 3],
    ]
  );
});

test('被并入的同音后仍有延长线时可继续合并', () => {
  const timeline = buildScorePlaybackTimeline(
    makeSingleMeasureDocument([
      { id: 'n1', type: 'note', value: '6', duration: '1/4' },
      { id: 'e1', type: 'extension', value: '-', duration: '1/4' },
      { id: 'n2', type: 'note', value: '6', duration: '1/4' },
      { id: 'e2', type: 'extension', value: '-', duration: '1/4' },
      { id: 'n3', type: 'note', value: '6', duration: '1/4' },
      { id: 'n4', type: 'note', value: '6', duration: '1/4' },
    ])
  );

  assert.deepEqual(
    timeline.steps.map(({ startBeat, durationBeat, elementIndex }) => [startBeat, durationBeat, elementIndex]),
    [
      [0, 5, 0],
      [5, 1, 5],
    ]
  );
  assert.deepEqual(
    timeline.cursorSteps.map(({ startBeat, durationBeat, elementIndex }) => [startBeat, durationBeat, elementIndex]),
    [
      [0, 2, 0],
      [2, 2, 2],
      [4, 1, 4],
      [5, 1, 5],
    ]
  );
});

test('同音双音延音线只起音一次，第二个音仍保留自己的高亮时点', () => {
  const timeline = buildScorePlaybackTimeline(
    makeDocument({
      measures: [{
        id: 'm1',
        elements: [
          { id: 'n1', type: 'note', value: '6', duration: '1/4' },
          { id: 'n2', type: 'note', value: '6', duration: '1/4' },
        ],
      }],
      ties: [makeTie('t1', 0, 0, 0, 1)],
    })
  );

  assert.equal(timeline.totalBeats, 2);
  assert.deepEqual(
    timeline.steps.map(({ type, value, startBeat, durationBeat, elementIndex }) => [
      type,
      value,
      startBeat,
      durationBeat,
      elementIndex,
    ]),
    [['note', '6', 0, 2, 0]]
  );
  assert.deepEqual(
    timeline.cursorSteps.map(({ startBeat, durationBeat, elementIndex }) => [
      startBeat,
      durationBeat,
      elementIndex,
    ]),
    [
      [0, 1, 0],
      [1, 1, 1],
    ]
  );
});

test('同音延音线可以跨小节线连接两个音', () => {
  const timeline = buildScorePlaybackTimeline(
    makeDocument({
      measures: [
        {
          id: 'm1',
          elements: [{ id: 'n1', type: 'note', value: '6', duration: '1/4' }],
        },
        {
          id: 'm2',
          elements: [{ id: 'n2', type: 'note', value: '6', duration: '1/4' }],
        },
      ],
      ties: [makeTie('t1', 0, 0, 1, 0)],
    })
  );

  assert.deepEqual(
    timeline.steps.map(({ measureIndex, elementIndex, startBeat, durationBeat }) => [
      measureIndex,
      elementIndex,
      startBeat,
      durationBeat,
    ]),
    [[0, 0, 0, 2]]
  );
  assert.equal(timeline.totalBeats, 2);
});

test('连续同音延音线可以形成一条持续音', () => {
  const timeline = buildScorePlaybackTimeline(
    makeDocument({
      measures: [{
        id: 'm1',
        elements: [
          { id: 'n1', type: 'note', value: '6', duration: '1/4' },
          { id: 'n2', type: 'note', value: '6', duration: '1/4' },
          { id: 'n3', type: 'note', value: '6', duration: '1/4' },
        ],
      }],
      ties: [makeTie('t1', 0, 0, 0, 1), makeTie('t2', 0, 1, 0, 2)],
    })
  );

  assert.deepEqual(
    timeline.steps.map(({ value, startBeat, durationBeat }) => [value, startBeat, durationBeat]),
    [['6', 0, 3]]
  );
  assert.deepEqual(
    timeline.cursorSteps.map(({ startBeat }) => startBeat),
    [0, 1, 2]
  );
});

test('不同音高或音区的弧线不按延音线合并', () => {
  const differentPitch = buildScorePlaybackTimeline(
    makeDocument({
      measures: [{
        id: 'm1',
        elements: [
          { id: 'n1', type: 'note', value: '6', duration: '1/4' },
          { id: 'n2', type: 'note', value: '7', duration: '1/4' },
        ],
      }],
      ties: [makeTie('t1', 0, 0, 0, 1)],
    })
  );
  const differentRegister = buildScorePlaybackTimeline(
    makeDocument({
      measures: [{
        id: 'm1',
        elements: [
          { id: 'n1', type: 'note', value: '6', duration: '1/4' },
          { id: 'n2', type: 'note', value: '6', duration: '1/4', hasHighDot: true },
        ],
      }],
      ties: [makeTie('t1', 0, 0, 0, 1)],
    })
  );

  assert.deepEqual(
    differentPitch.steps.map(({ startBeat, durationBeat }) => [startBeat, durationBeat]),
    [
      [0, 1],
      [1, 1],
    ]
  );
  assert.deepEqual(
    differentRegister.steps.map(({ startBeat, durationBeat }) => [startBeat, durationBeat]),
    [
      [0, 1],
      [1, 1],
    ]
  );
});

test('延音线两端因转调而实际音高不同时不合并', () => {
  const timeline = buildScorePlaybackTimeline(
    makeDocument({
      measures: [{
        id: 'm1',
        elements: [
          { id: 'n1', type: 'note', value: '6', duration: '1/4' },
          { id: 'n2', type: 'note', value: '6', duration: '1/4' },
        ],
      }],
      ties: [makeTie('t1', 0, 0, 0, 1)],
      keyChanges: [{
        id: 'k1',
        anchor: { measureId: 'm1', beforeElementId: 'n2' },
        keySignature: 'G',
        fingeringKey: 'G',
      }],
    })
  );

  assert.deepEqual(
    timeline.steps.map(({ startBeat, durationBeat }) => [startBeat, durationBeat]),
    [
      [0, 1],
      [1, 1],
    ]
  );
});

test('跨多音或跨休止符的弧线不按延音线合并', () => {
  const multiNote = buildScorePlaybackTimeline(
    makeDocument({
      measures: [{
        id: 'm1',
        elements: [
          { id: 'n1', type: 'note', value: '6', duration: '1/4' },
          { id: 'n2', type: 'note', value: '6', duration: '1/4' },
          { id: 'n3', type: 'note', value: '6', duration: '1/4' },
        ],
      }],
      ties: [makeTie('t1', 0, 0, 0, 2)],
    })
  );
  const acrossRest = buildScorePlaybackTimeline(
    makeDocument({
      measures: [{
        id: 'm1',
        elements: [
          { id: 'n1', type: 'note', value: '6', duration: '1/4' },
          { id: 'r1', type: 'rest', value: '0', duration: '1/4' },
          { id: 'n2', type: 'note', value: '6', duration: '1/4' },
        ],
      }],
      ties: [makeTie('t1', 0, 0, 0, 2)],
    })
  );

  assert.deepEqual(
    multiNote.steps.map(({ startBeat, durationBeat }) => [startBeat, durationBeat]),
    [
      [0, 1],
      [1, 1],
      [2, 1],
    ]
  );
  assert.deepEqual(
    acrossRest.steps.map(({ type, startBeat, durationBeat }) => [type, startBeat, durationBeat]),
    [
      ['note', 0, 1],
      ['rest', 1, 1],
      ['note', 2, 1],
    ]
  );
});

test('同音延音线与延长线续接重叠时不会重复累加时值', () => {
  const timeline = buildScorePlaybackTimeline(
    makeDocument({
      measures: [{
        id: 'm1',
        elements: [
          { id: 'n1', type: 'note', value: '6', duration: '1/4' },
          { id: 'e1', type: 'extension', value: '-', duration: '1/4' },
          { id: 'n2', type: 'note', value: '6', duration: '1/4' },
        ],
      }],
      ties: [makeTie('t1', 0, 0, 0, 2)],
    })
  );

  assert.deepEqual(
    timeline.steps.map(({ value, startBeat, durationBeat }) => [value, startBeat, durationBeat]),
    [['6', 0, 3]]
  );
  assert.deepEqual(
    timeline.cursorSteps.map(({ startBeat, durationBeat }) => [startBeat, durationBeat]),
    [
      [0, 2],
      [2, 1],
    ]
  );
});

test('反复起止线会按记谱重复演奏一次', () => {
  const timeline = buildScorePlaybackTimeline(
    makeSingleMeasureDocument([
      { id: 'rs', type: 'barline', value: '|', barlineType: 'repeat-start' },
      { id: 'n1', type: 'note', value: '1', duration: '1/4' },
      { id: 'n2', type: 'note', value: '2', duration: '1/4' },
      { id: 're', type: 'barline', value: '|', barlineType: 'repeat-end' },
      { id: 'n3', type: 'note', value: '3', duration: '1/4' },
    ])
  );

  assert.deepEqual(
    timeline.steps.map(({ value }) => value),
    ['1', '2', '1', '2', '3']
  );
  assert.deepEqual(
    timeline.cursorSteps.map(({ elementIndex }) => elementIndex),
    [1, 2, 1, 2, 4]
  );
  assert.equal(timeline.totalBeats, 5);
});

test('没有反复起线时，反复止线从曲首重新演奏', () => {
  const timeline = buildScorePlaybackTimeline(
    makeSingleMeasureDocument([
      { id: 'n1', type: 'note', value: '1', duration: '1/4' },
      { id: 'n2', type: 'note', value: '2', duration: '1/4' },
      { id: 're', type: 'barline', value: '|', barlineType: 'repeat-end' },
      { id: 'n3', type: 'note', value: '3', duration: '1/4' },
    ])
  );

  assert.deepEqual(
    timeline.steps.map(({ value }) => value),
    ['1', '2', '1', '2', '3']
  );
  assert.equal(timeline.totalBeats, 5);
});

test('未闭合的反复起线不改变播放顺序', () => {
  const timeline = buildScorePlaybackTimeline(
    makeSingleMeasureDocument([
      { id: 'n1', type: 'note', value: '1', duration: '1/4' },
      { id: 'rs', type: 'barline', value: '|', barlineType: 'repeat-start' },
      { id: 'n2', type: 'note', value: '2', duration: '1/4' },
      { id: 'n3', type: 'note', value: '3', duration: '1/4' },
    ])
  );

  assert.deepEqual(
    timeline.steps.map(({ value }) => value),
    ['1', '2', '3']
  );
  assert.equal(timeline.totalBeats, 3);
});

test('已设置段落播放顺序时优先按 playbackOrder，不额外展开反复线', () => {
  const document = makeDocument({
    measures: [
      {
        id: 'm1',
        elements: [
          { id: 'rs', type: 'barline', value: '|', barlineType: 'repeat-start' },
          { id: 'n1', type: 'note', value: '1', duration: '1/4' },
          { id: 'n2', type: 'note', value: '2', duration: '1/4' },
          { id: 're', type: 'barline', value: '|', barlineType: 'repeat-end' },
        ],
      },
      {
        id: 'm2',
        elements: [{ id: 'n3', type: 'note', value: '3', duration: '1/4' }],
      },
    ],
    sections: [
      { id: 'sA', label: 'A', anchor: { measureId: 'm1', beforeElementId: 'n1' } },
      { id: 'sB', label: 'B', anchor: { measureId: 'm2', beforeElementId: 'n3' } },
    ],
    playbackOrder: ['sB', 'sA'],
  });

  assert.deepEqual(
    buildScorePlaybackTimeline(document).steps.map(({ value }) => value),
    ['3', '1', '2']
  );
});

test('不同音高的圆滑线只标记连奏，不合并时值和步数', () => {
  const timeline = buildScorePlaybackTimeline(
    makeDocument({
      measures: [{
        id: 'm1',
        elements: [
          { id: 'n1', type: 'note', value: '1', duration: '1/4' },
          { id: 'n2', type: 'note', value: '2', duration: '1/4' },
          { id: 'n3', type: 'note', value: '3', duration: '1/4' },
        ],
      }],
      ties: [makeTie('s1', 0, 0, 0, 2)],
    })
  );

  assert.deepEqual(
    timeline.steps.map(({ value, durationBeat, legatoFromPrevious, legatoToNext }) => [
      value,
      durationBeat,
      Boolean(legatoFromPrevious),
      Boolean(legatoToNext),
    ]),
    [
      ['1', 1, false, true],
      ['2', 1, true, true],
      ['3', 1, true, false],
    ]
  );
});

test('跨多音的同音圆滑线仍按独立起音处理，不标成连奏', () => {
  const timeline = buildScorePlaybackTimeline(
    makeDocument({
      measures: [{
        id: 'm1',
        elements: [
          { id: 'n1', type: 'note', value: '6', duration: '1/4' },
          { id: 'n2', type: 'note', value: '6', duration: '1/4' },
          { id: 'n3', type: 'note', value: '6', duration: '1/4' },
        ],
      }],
      ties: [makeTie('s1', 0, 0, 0, 2)],
    })
  );

  assert.deepEqual(
    timeline.steps.map(({ durationBeat }) => durationBeat),
    [1, 1, 1]
  );
  assert.equal(
    timeline.steps.some(({ legatoToNext, legatoFromPrevious }) => legatoToNext || legatoFromPrevious),
    false
  );
});

test('圆滑线经过休止符时不标记连奏', () => {
  const timeline = buildScorePlaybackTimeline(
    makeDocument({
      measures: [{
        id: 'm1',
        elements: [
          { id: 'n1', type: 'note', value: '1', duration: '1/4' },
          { id: 'r1', type: 'rest', value: '0', duration: '1/4' },
          { id: 'n2', type: 'note', value: '2', duration: '1/4' },
        ],
      }],
      ties: [makeTie('s1', 0, 0, 0, 2)],
    })
  );

  assert.equal(
    timeline.steps.some(({ legatoToNext, legatoFromPrevious }) => legatoToNext || legatoFromPrevious),
    false
  );
});

test('圆滑线遇到换气记号时在该处断开连奏', () => {
  const timeline = buildScorePlaybackTimeline(
    makeDocument({
      measures: [{
        id: 'm1',
        elements: [
          { id: 'n1', type: 'note', value: '1', duration: '1/4' },
          { id: 'n2', type: 'note', value: '2', duration: '1/4' },
          { id: 'n3', type: 'note', value: '3', duration: '1/4' },
        ],
      }],
      ties: [makeTie('s1', 0, 0, 0, 2)],
      expressions: [
        { id: 'b1', measureIndex: 0, noteIndex: 0, type: 'breath', value: 'breath' },
      ],
    })
  );

  assert.deepEqual(
    timeline.steps.map(({ value, breathAfter, legatoFromPrevious, legatoToNext }) => [
      value,
      Boolean(breathAfter),
      Boolean(legatoFromPrevious),
      Boolean(legatoToNext),
    ]),
    [
      ['1', true, false, false],
      ['2', false, false, true],
      ['3', false, true, false],
    ]
  );
});

test('力度记号从所在音开始并延续到下一次力度变化', () => {
  const timeline = buildScorePlaybackTimeline(
    makeDocument({
      measures: [{
        id: 'm1',
        elements: [
          { id: 'n1', type: 'note', value: '1', duration: '1/4' },
          { id: 'n2', type: 'note', value: '2', duration: '1/4' },
          { id: 'n3', type: 'note', value: '3', duration: '1/4' },
        ],
      }],
      expressions: [
        { id: 'p1', measureIndex: 0, noteIndex: 0, type: 'dynamic', value: 'p' },
        { id: 'p2', measureIndex: 0, noteIndex: 2, type: 'dynamic', value: 'f' },
      ],
    })
  );

  assert.deepEqual(
    timeline.steps.map(({ dynamic }) => dynamic),
    ['p', 'p', 'f']
  );
});

test('换气记号和波音会进入播放步骤', () => {
  const breathMark = buildScorePlaybackTimeline(
    makeDocument({
      measures: [{
        id: 'm1',
        elements: [
          { id: 'n1', type: 'note', value: '1', duration: '1/4' },
          { id: 'e1', type: 'extension', value: '-', duration: '1/4' },
          { id: 'n2', type: 'note', value: '2', duration: '1/4' },
        ],
      }],
      expressions: [
        { id: 'b1', measureIndex: 0, noteIndex: 1, type: 'breath', value: 'breath' },
      ],
    })
  );
  const ornamentMark = buildScorePlaybackTimeline(
    makeDocument({
      measures: [{
        id: 'm1',
        elements: [
          { id: 'n1', type: 'note', value: '1', duration: '1/4' },
          { id: 'n2', type: 'note', value: '7', duration: '1/4' },
        ],
      }],
      expressions: [
        { id: 'o1', measureIndex: 0, noteIndex: 0, type: 'ornament', value: 'upper-mordent' },
        { id: 'o2', measureIndex: 0, noteIndex: 1, type: 'ornament', value: 'lower-mordent' },
      ],
    })
  );

  assert.equal(breathMark.steps[0]?.breathAfter, true);
  assert.equal(Boolean(breathMark.steps[1]?.breathAfter), false);
  assert.equal(ornamentMark.steps[0]?.ornament, 'upper-mordent');
  assert.equal(ornamentMark.steps[0]?.ornamentNeighborValue, '2');
  assert.ok(
    (ornamentMark.steps[0]?.ornamentNeighborMidi ?? 0) >
      (ornamentMark.steps[0]?.midi ?? 0)
  );
  assert.equal(ornamentMark.steps[1]?.ornament, 'lower-mordent');
  assert.equal(ornamentMark.steps[1]?.ornamentNeighborValue, '6');
  assert.ok(
    (ornamentMark.steps[1]?.ornamentNeighborMidi ?? 0) <
      (ornamentMark.steps[1]?.midi ?? 0)
  );
});

test('按段落播放顺序展开（A-B-A）', () => {
  const withMeasureStart = makeDocument({
    measures: [
      {
        id: 'm1',
        elements: [
          { id: 'a1', type: 'note', value: '1', duration: '1/4' },
          { id: 'a2', type: 'note', value: '2', duration: '1/4' },
        ],
      },
      {
        id: 'm2',
        elements: [{ id: 'b1', type: 'note', value: '3', duration: '1/4' }],
      },
    ],
    sections: [
      { id: 'sA', label: 'A', anchor: { measureId: 'm1', beforeElementId: 'a1' } },
      { id: 'sB', label: 'B', anchor: { measureId: 'm2', beforeElementId: 'b1' } },
    ],
    playbackOrder: ['sA', 'sB', 'sA'],
  });

  const timeline = buildScorePlaybackTimeline(withMeasureStart);

  assert.deepEqual(
    timeline.steps.map((step) => step.value),
    ['1', '2', '3', '1', '2']
  );
  assert.equal(timeline.totalBeats, 5);
});

test('段落锚点为空元素表示小节末尾，从下一小节开始算该段', () => {
  const document = makeDocument({
    measures: [
      {
        id: 'm1',
        elements: [{ id: 'x1', type: 'note', value: '1', duration: '1/4' }],
      },
      {
        id: 'm2',
        elements: [{ id: 'x2', type: 'note', value: '2', duration: '1/4' }],
      },
      {
        id: 'm3',
        elements: [{ id: 'x3', type: 'note', value: '3', duration: '1/4' }],
      },
    ],
    sections: [
      { id: 's1', label: 'A', anchor: { measureId: 'm1', beforeElementId: null } },
      { id: 's2', label: 'B', anchor: { measureId: 'm3', beforeElementId: 'x3' } },
    ],
    playbackOrder: ['s1', 's2'],
  });

  const timeline = buildScorePlaybackTimeline(document);

  assert.deepEqual(
    timeline.steps.map((step) => step.value),
    ['2', '3']
  );
});

test('空谱面返回空时间线，不抛错', () => {
  assert.deepEqual(buildScorePlaybackTimeline(null), {
    steps: [],
    cursorSteps: [],
    totalBeats: 0,
    tempo: 120,
  });
  assert.deepEqual(buildScorePlaybackTimeline({}).steps, []);
});
