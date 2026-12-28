import assert from 'node:assert/strict';
import test from 'node:test';
import type { TimeSignature } from '../editor/types.ts';
import {
  buildPlaybackMetronomePulses,
  getPlaybackMetronomeGrid,
} from './playback-metronome.ts';
import {
  METRONOME_STORAGE_KEY,
  readMetronomePreference,
  writeMetronomePreference,
} from './metronome-preference.ts';

test('2/4、3/4、4/4 每拍一下，每小节第一拍为重音', () => {
  const fourFour = buildPlaybackMetronomePulses('4/4', 4, 0);
  assert.deepEqual(fourFour.map((pulse) => pulse.beat), [0, 1, 2, 3]);
  assert.deepEqual(fourFour.map((pulse) => pulse.accent), [true, false, false, false]);

  const threeFour = buildPlaybackMetronomePulses('3/4', 6, 0);
  assert.deepEqual(threeFour.map((pulse) => pulse.beat), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(
    threeFour.map((pulse) => pulse.accent),
    [true, false, false, true, false, false]
  );

  const twoFour = buildPlaybackMetronomePulses('2/4', 4, 0);
  assert.deepEqual(twoFour.map((pulse) => pulse.accent), [true, false, true, false]);
});

test('6/8 按八分音符打六拍，第 1、4 拍重音', () => {
  const pulses = buildPlaybackMetronomePulses('6/8', 3, 0);

  assert.deepEqual(pulses.map((pulse) => pulse.beat), [0, 0.5, 1, 1.5, 2, 2.5]);
  assert.deepEqual(
    pulses.map((pulse) => pulse.accent),
    [true, false, false, true, false, false]
  );
  assert.deepEqual(getPlaybackMetronomeGrid('6/8'), {
    pulsesPerQuarter: 2,
    pulsesPerMeasure: 6,
    accentPulses: [0, 3],
  });
});

test('中途起播不会凭空补拍，只从下一个拍点继续', () => {
  const fourFour = buildPlaybackMetronomePulses('4/4', 4, 0.5);
  assert.deepEqual(fourFour.map((pulse) => pulse.beat), [1, 2, 3]);

  const aligned = buildPlaybackMetronomePulses('4/4', 4, 1);
  assert.deepEqual(aligned.map((pulse) => pulse.beat), [1, 2, 3]);

  const sixEight = buildPlaybackMetronomePulses('6/8', 3, 0.75);
  assert.deepEqual(sixEight.map((pulse) => pulse.beat), [1, 1.5, 2, 2.5]);
  assert.deepEqual(
    sixEight.map((pulse) => pulse.accent),
    [false, true, false, false]
  );
});

test('结束在拍点之前的尾音不会再补出一拍', () => {
  const pulses = buildPlaybackMetronomePulses('4/4', 2.5, 0);
  assert.deepEqual(pulses.map((pulse) => pulse.beat), [0, 1, 2]);
});

test('服务端/无 window 环境下节拍偏好默认关闭，写入不抛错', () => {
  const meter: TimeSignature = '4/4';
  assert.ok(meter);
  assert.equal(METRONOME_STORAGE_KEY, 'ocarinana.playback.metronome');
  assert.equal(readMetronomePreference(), false);
  assert.doesNotThrow(() => writeMetronomePreference(true));
});
