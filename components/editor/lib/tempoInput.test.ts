import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getTempoInputCommit,
  getTempoToApplyFromPlayback,
  normalizeTempoDraft,
} from './tempoInput.ts';

test('输入未完成的数字时不提交，避免被提前夹到范围边界', () => {
  assert.equal(getTempoInputCommit('8'), null);
  assert.equal(getTempoInputCommit('12'), null);
  assert.equal(getTempoInputCommit('30'), null);
  assert.equal(getTempoInputCommit(''), null);
});

test('输入完整的合法速度时提交整数', () => {
  assert.equal(getTempoInputCommit('40'), 40);
  assert.equal(getTempoInputCommit('80'), 80);
  assert.equal(getTempoInputCommit('120'), 120);
  assert.equal(getTempoInputCommit('300'), 300);
  assert.equal(getTempoInputCommit('120.5'), null);
});

test('失焦时把越界或非数字草稿恢复为合法速度', () => {
  assert.equal(normalizeTempoDraft('8', 120), 40);
  assert.equal(normalizeTempoDraft('400', 120), 300);
  assert.equal(normalizeTempoDraft('', 120), 120);
  assert.equal(normalizeTempoDraft('abc', 120), 120);
  assert.equal(normalizeTempoDraft('120.6', 120), 121);
});

test('把试听倍速折算为可写入谱面的速度', () => {
  assert.equal(getTempoToApplyFromPlayback(120, 0.5), 60);
  assert.equal(getTempoToApplyFromPlayback(120, 1.25), 150);
  assert.equal(getTempoToApplyFromPlayback(150, 2), 300);
  assert.equal(getTempoToApplyFromPlayback(120, 1), null);
  assert.equal(getTempoToApplyFromPlayback(120, 0.25), null);
  assert.equal(getTempoToApplyFromPlayback(160, 2), null);
});
