import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildInboundRedirectUrl,
  getInboundLink,
  inboundLinks,
} from './inbound-links.ts';

test('小红书短链跳到乐谱广场并补齐 utm', () => {
  const url = buildInboundRedirectUrl('https://www.ocarinana.com/xhs', 'xhs');

  assert.equal(url.origin, 'https://www.ocarinana.com');
  assert.equal(url.pathname, '/scores');
  assert.equal(url.searchParams.get('utm_source'), 'xiaohongshu');
  assert.equal(url.searchParams.get('utm_medium'), 'social');
  assert.equal(url.searchParams.get('utm_campaign'), 'bio');
});

test('B 站短链跳到首页并补齐 utm', () => {
  const url = buildInboundRedirectUrl('https://www.ocarinana.com/bilibili', 'bilibili');

  assert.equal(url.pathname, '/');
  assert.equal(url.searchParams.get('utm_source'), 'bilibili');
});

test('保留请求的端口，本地调试也能用', () => {
  const url = buildInboundRedirectUrl('http://localhost:3000/xhs', 'xhs');

  assert.equal(url.origin, 'http://localhost:3000');
});

test('未登记的 slug 直接报错，避免静默跳到错页面', () => {
  assert.throws(() => getInboundLink('weibo'));
  assert.throws(() => buildInboundRedirectUrl('https://www.ocarinana.com/weibo', 'weibo'));
});

test('每条短链的 slug 与 utm_source 都不重复', () => {
  const slugs = new Set(inboundLinks.map((item) => item.slug));
  const sources = new Set(inboundLinks.map((item) => item.source));

  assert.equal(slugs.size, inboundLinks.length);
  assert.equal(sources.size, inboundLinks.length);
});
