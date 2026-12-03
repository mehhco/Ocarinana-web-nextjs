import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_DAILY_PUSH_LIMIT,
  buildScoreUrls,
  getDailyPushLimit,
} from './push-targets.ts';

test('默认按 10 条推，避免超出百度日配额', () => {
  assert.equal(DEFAULT_DAILY_PUSH_LIMIT, 10);
  assert.equal(getDailyPushLimit(undefined), 10);
  assert.equal(getDailyPushLimit(''), 10);
});

test('可以用环境变量调小或调大', () => {
  assert.equal(getDailyPushLimit('5'), 5);
  assert.equal(getDailyPushLimit(' 8 '), 8);
});

test('非法值回退到默认值', () => {
  assert.equal(getDailyPushLimit('abc'), DEFAULT_DAILY_PUSH_LIMIT);
  assert.equal(getDailyPushLimit('0'), DEFAULT_DAILY_PUSH_LIMIT);
  assert.equal(getDailyPushLimit('-3'), DEFAULT_DAILY_PUSH_LIMIT);
});

test('过大的值被上限截断', () => {
  assert.equal(getDailyPushLimit('99999'), 100);
});

test('乐谱页地址按 /scores/{id} 拼接', () => {
  assert.deepEqual(buildScoreUrls(['abc', 'def'], 'https://www.ocarinana.com'), [
    'https://www.ocarinana.com/scores/abc',
    'https://www.ocarinana.com/scores/def',
  ]);
});

test('baseUrl 末尾的斜杠被去掉', () => {
  assert.deepEqual(buildScoreUrls(['abc'], 'https://www.ocarinana.com/'), [
    'https://www.ocarinana.com/scores/abc',
  ]);
});

test('过滤空 id、空白 id 和重复 id', () => {
  assert.deepEqual(buildScoreUrls(['abc', '', '  ', null, undefined, 'abc'], 'https://x.com'), [
    'https://x.com/scores/abc',
  ]);
});

test('baseUrl 为空时返回空数组，不产出坏链接', () => {
  assert.deepEqual(buildScoreUrls(['abc'], '   '), []);
});
