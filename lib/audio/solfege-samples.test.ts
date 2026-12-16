import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SOLFEGE_SAMPLE_ANCHOR_FREQUENCIES,
  getNearestSolfegeAnchor,
  isSolfegeSamplesReady,
} from './solfege-samples.ts';

test('唱名锚点选择：低音选 C4，高音选 C5', () => {
  assert.equal(getNearestSolfegeAnchor(220), 'c4');
  assert.equal(getNearestSolfegeAnchor(261.6256), 'c4');
  assert.equal(getNearestSolfegeAnchor(330), 'c4');
  assert.equal(getNearestSolfegeAnchor(440), 'c5');
  assert.equal(getNearestSolfegeAnchor(523.2511), 'c5');
  assert.equal(getNearestSolfegeAnchor(698.4565), 'c5');
  assert.equal(getNearestSolfegeAnchor(0), 'c4');
  assert.equal(getNearestSolfegeAnchor(Number.NaN), 'c4');
});

test('C4/C5 锚点频率与加载前状态', () => {
  assert.ok(SOLFEGE_SAMPLE_ANCHOR_FREQUENCIES.c4 < SOLFEGE_SAMPLE_ANCHOR_FREQUENCIES.c5);
  assert.equal(SOLFEGE_SAMPLE_ANCHOR_FREQUENCIES.c4, 261.6256);
  assert.equal(SOLFEGE_SAMPLE_ANCHOR_FREQUENCIES.c5, 523.2511);
  assert.equal(isSolfegeSamplesReady(), false);
});
