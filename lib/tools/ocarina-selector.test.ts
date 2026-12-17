import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SELECTOR_QUESTIONS,
  getSelectorRecommendation,
  isSelectorComplete,
} from './ocarina-selector.ts';

test('asks exactly three questions', () => {
  assert.equal(SELECTOR_QUESTIONS.length, 3);
  assert.ok(SELECTOR_QUESTIONS.every((question) => question.options.length === 3));
});

test('requires all three answers before producing a result', () => {
  assert.equal(getSelectorRecommendation({}), null);
  assert.equal(
    isSelectorComplete({ repertoire: 'kids', range: 'basic' }),
    false
  );
  assert.equal(
    isSelectorComplete({
      repertoire: 'kids',
      range: 'basic',
      experience: 'low-cost',
    }),
    true
  );
});

test('recommends six-hole for beginner / classroom use', () => {
  const result = getSelectorRecommendation({
    repertoire: 'kids',
    range: 'basic',
    experience: 'low-cost',
  });

  assert.equal(result?.instrumentType, '6-hole');
  assert.equal(result?.instrumentLabel, '六孔');
  assert.match(result?.title ?? '', /六孔/);
  assert.ok((result?.reasons.length ?? 0) >= 1);
});

test('recommends twelve-hole when the goal is wider repertoire or long-term study', () => {
  const stage = getSelectorRecommendation({
    repertoire: 'stage',
    range: 'basic',
    experience: 'low-cost',
  });
  const wide = getSelectorRecommendation({
    repertoire: 'kids',
    range: 'wide',
    experience: 'portable',
  });
  const longTerm = getSelectorRecommendation({
    repertoire: 'kids',
    range: 'basic',
    experience: 'long-term',
  });

  assert.equal(stage?.instrumentType, '12-hole');
  assert.equal(wide?.instrumentType, '12-hole');
  assert.equal(longTerm?.instrumentType, '12-hole');
  assert.match(stage?.title ?? '', /十二孔/);
});

test('falls back to six-hole for portable or unsure low-cost choices', () => {
  const unsure = getSelectorRecommendation({
    repertoire: 'unsure',
    range: 'unsure',
    experience: 'portable',
  });

  assert.equal(unsure?.instrumentType, '6-hole');
});

test('returns null for unknown option values', () => {
  assert.equal(
    getSelectorRecommendation({
      repertoire: 'unknown',
      range: 'basic',
      experience: 'low-cost',
    }),
    null
  );
});
