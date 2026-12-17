import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detectPitchFromTimeDomain,
  frequencyToNoteReading,
} from './pitch-detection.ts';

function makeTone(
  frequency: number,
  sampleRate = 48000,
  length = 2048,
  amplitude = 0.35
): Float32Array {
  const samples = new Float32Array(length);

  for (let index = 0; index < length; index += 1) {
    samples[index] =
      amplitude * Math.sin((2 * Math.PI * frequency * index) / sampleRate);
  }

  return samples;
}

test('detects common tuning tones', () => {
  for (const frequency of [261.63, 440, 523.25, 880, 1396.91]) {
    const result = detectPitchFromTimeDomain(makeTone(frequency), 48000);

    assert.ok(result, `expected to detect ${frequency} Hz`);
    assert.ok(
      Math.abs(result.frequency - frequency) < 2,
      `detected ${result?.frequency} instead of ${frequency}`
    );
    assert.ok(result.confidence > 0.8);
  }
});

test('returns null for silence and for very quiet signals', () => {
  assert.equal(
    detectPitchFromTimeDomain(new Float32Array(2048), 48000),
    null
  );
  assert.equal(
    detectPitchFromTimeDomain(makeTone(440, 48000, 2048, 0.0001), 48000),
    null
  );
});

test('handles a harmonic-rich tone without jumping an octave', () => {
  const sampleRate = 48000;
  const length = 2048;
  const frequency = 440;
  const samples = new Float32Array(length);

  for (let index = 0; index < length; index += 1) {
    const phase = (2 * Math.PI * frequency * index) / sampleRate;
    samples[index] =
      0.28 * Math.sin(phase) +
      0.18 * Math.sin(2 * phase + 0.2) +
      0.08 * Math.sin(3 * phase + 0.5);
  }

  const result = detectPitchFromTimeDomain(samples, sampleRate);

  assert.ok(result);
  assert.ok(Math.abs(result.frequency - 440) < 2);
});

test('converts frequency to note name, octave and cents', () => {
  const a4 = frequencyToNoteReading(440);

  assert.equal(a4?.noteName, 'A');
  assert.equal(a4?.octave, 4);
  assert.equal(a4?.cents, 0);

  const c5 = frequencyToNoteReading(523.25);

  assert.equal(c5?.noteName, 'C');
  assert.equal(c5?.octave, 5);
  assert.equal(c5?.cents, 0);

  const sharpA4 = frequencyToNoteReading(466.16);

  assert.equal(sharpA4?.noteName, 'A#');
  assert.equal(sharpA4?.octave, 4);
  assert.ok(Math.abs(sharpA4?.cents ?? 999) < 3);

  assert.equal(frequencyToNoteReading(0), null);
});
