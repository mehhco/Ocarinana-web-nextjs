import assert from 'node:assert/strict';
import test from 'node:test';
import { getScoreElementHighlightClassName } from './scoreElementHighlight.ts';

test('播放高亮优先于选中、插入、符杠和连音线状态', () => {
  const className = getScoreElementHighlightClassName({
    isPlaying: true,
    isInsertTarget: true,
    isBeamActive: true,
    isTieActive: true,
    isSelected: true,
  });

  assert.match(className, /\bbg-emerald-50\b/);
  assert.match(className, /\bring-emerald-500\b/);
  assert.doesNotMatch(className, /\bbg-(amber|sky|indigo)-50\b/);
});

test('未播放时保持原有高亮状态优先级', () => {
  assert.match(
    getScoreElementHighlightClassName({
      isInsertTarget: true,
      isBeamActive: true,
      isTieActive: true,
      isSelected: true,
    }),
    /\bafter:absolute\b/
  );
  assert.match(
    getScoreElementHighlightClassName({
      isBeamActive: true,
      isTieActive: true,
      isSelected: true,
    }),
    /\bbg-amber-50\b/
  );
  assert.match(
    getScoreElementHighlightClassName({
      isTieActive: true,
      isSelected: true,
    }),
    /\bbg-sky-50\b/
  );
  assert.match(
    getScoreElementHighlightClassName({ isSelected: true }),
    /\bbg-indigo-50\b/
  );
});
