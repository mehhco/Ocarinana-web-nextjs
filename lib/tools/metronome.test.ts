import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateTapTempo,
  clampMetronomeBpm,
  getBeatAccentMap,
  getBeatIntervalSeconds,
  getMetronomeMeter,
  METRONOME_METERS,
} from './metronome.ts';

test('clamps BPM to 30–240 and falls back for invalid values', () => {
  assert.equal(clampMetronomeBpm(20), 30);
  assert.equal(clampMetronomeBpm(300), 240);
  assert.equal(clampMetronomeBpm('96.4'), 96);
  assert.equal(clampMetronomeBpm('abc'), 120);
  assert.equal(clampMetronomeBpm(undefined, 80), 80);
});

test('builds accent maps for each meter', () => {
  assert.deepEqual(
    METRONOME_METERS.map((meter) => meter.value),
    ['2/4', '3/4', '4/4', '6/8']
  );
  assert.deepEqual(getBeatAccentMap(getMetronomeMeter('4/4')), [
    true,
    false,
    false,
    false,
  ]);
  assert.deepEqual(getBeatAccentMap(getMetronomeMeter('6/8')), [
    true,
    false,
    false,
    true,
    false,
    false,
  ]);
  assert.equal(getMetronomeMeter('unknown').value, '4/4');
});

test('computes beat interval from BPM', () => {
  assert.equal(getBeatIntervalSeconds(60), 1);
  assert.ok(Math.abs(getBeatIntervalSeconds(120) - 0.5) < 1e-9);
  assert.ok(Math.abs(getBeatIntervalSeconds(30) - 2) < 1e-9);
});

test('tap tempo uses the average of recent intervals', () => {
  assert.equal(calculateTapTempo([0]), null);
  assert.equal(calculateTapTempo([]), null);
  assert.equal(calculateTapTempo([0, 500, 1000, 1500]), 120);

  const uneven = calculateTapTempo([0, 400, 1000, 1600]);

  assert.ok(uneven);
  assert.ok(uneven >= 30 && uneven <= 240);

  assert.equal(calculateTapTempo([0, 9000]), null);
});
