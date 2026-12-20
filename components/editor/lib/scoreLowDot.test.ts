import assert from 'node:assert/strict';
import test from 'node:test';
import { getLowDotOffsetTop } from './scoreLowDot.ts';

test('低音点只扣除时值槽比自身时值线多出的槽高', () => {
  assert.equal(
    getLowDotOffsetTop(1, 3),
    'calc(var(--score-low-dot-offset-1) - var(--score-duration-slot-3) + var(--score-duration-slot-1))'
  );
  assert.equal(
    getLowDotOffsetTop(2, 3),
    'calc(var(--score-low-dot-offset-2) - var(--score-duration-slot-3) + var(--score-duration-slot-2))'
  );
});

test('时值槽与自身时值线数量一致时保留基础偏移', () => {
  assert.equal(
    getLowDotOffsetTop(1, 1),
    'calc(var(--score-low-dot-offset-1) - var(--score-duration-slot-1) + var(--score-duration-slot-1))'
  );
  assert.equal(
    getLowDotOffsetTop(3, 3),
    'calc(var(--score-low-dot-offset-3) - var(--score-duration-slot-3) + var(--score-duration-slot-3))'
  );
});
