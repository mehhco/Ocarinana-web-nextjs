import assert from 'node:assert/strict';
import test from 'node:test';
import { isSameHrefTarget, toHrefKey } from './href-key.ts';

test('字符串 href 原样返回', () => {
  assert.equal(toHrefKey('/scores?page=2'), '/scores?page=2');
  assert.equal(toHrefKey('/scores/a1b2'), '/scores/a1b2');
});

test('非字符串输入安全返回空串', () => {
  assert.equal(toHrefKey(null), '');
  assert.equal(toHrefKey(undefined), '');
  assert.equal(toHrefKey(123), '');
  assert.equal(toHrefKey({}), '');
});

test('UrlObject 的 pathname 与 query 对象被序列化', () => {
  assert.equal(
    toHrefKey({ pathname: '/scores', query: { page: '2', sort: 'published' } }),
    '/scores?page=2&sort=published'
  );
});

test('query 为字符串时不重复加问号', () => {
  assert.equal(toHrefKey({ pathname: '/scores', query: 'page=3' }), '/scores?page=3');
  assert.equal(toHrefKey({ pathname: '/scores', query: '?page=3' }), '/scores?page=3');
});

test('search 优先于 query', () => {
  assert.equal(
    toHrefKey({ pathname: '/scores', search: '?page=2', query: { page: '9' } }),
    '/scores?page=2'
  );
});

test('query 里的数组值展开成重复参数', () => {
  assert.equal(
    toHrefKey({ pathname: '/scores', query: { key: ['C', 'F'] } }),
    '/scores?key=C&key=F'
  );
});

test('hash 保留在末尾', () => {
  assert.equal(toHrefKey({ pathname: '/faq', hash: '#a' }), '/faq#a');
});

test('pending 指向同一链接时为 true', () => {
  assert.equal(isSameHrefTarget('/scores?page=3', '/scores?page=3'), true);
});

test('翻页后 href 变化，pending 自动失效', () => {
  // 第 2 页点「下一页」时记下 ?page=3；到第 3 页后该链接已指向 ?page=4
  assert.equal(isSameHrefTarget('/scores?page=3', '/scores?page=4'), false);
});

test('没有 pending 时一律为 false', () => {
  assert.equal(isSameHrefTarget(null, '/scores?page=3'), false);
});

test('两种 href 形态指向同一地址时判定相等', () => {
  assert.equal(
    isSameHrefTarget('/scores?page=2', { pathname: '/scores', query: { page: '2' } }),
    true
  );
});
