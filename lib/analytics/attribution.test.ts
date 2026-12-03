import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAcquisitionMetadata,
  deserializeAttribution,
  normalizeReferrerHost,
  parseAttribution,
  readCookieValue,
  serializeAttribution,
  type Attribution,
} from './attribution.ts';

const NOW = new Date('2026-11-27T12:00:00.000Z');

function parse(search: string, overrides: Partial<Parameters<typeof parseAttribution>[0]> = {}) {
  return parseAttribution({
    search,
    referrer: '',
    landingPath: '/',
    siteHost: 'ocarinana.com',
    now: NOW,
    ...overrides,
  });
}

test('utm 参数优先，来源与媒介原样保留', () => {
  const result = parse('?utm_source=xiaohongshu&utm_medium=social&utm_campaign=song_series');

  assert.ok(result);
  assert.equal(result.source, 'xiaohongshu');
  assert.equal(result.medium, 'social');
  assert.equal(result.campaign, 'song_series');
  assert.equal(result.at, NOW.toISOString());
});

test('只有 utm_source 时媒介记为 unknown', () => {
  const result = parse('?utm_source=wechat');

  assert.ok(result);
  assert.equal(result.source, 'wechat');
  assert.equal(result.medium, 'unknown');
});

test('不带问号的裸查询串也能解析', () => {
  const result = parse('utm_source=bilibili');

  assert.ok(result);
  assert.equal(result.source, 'bilibili');
});

test('没有 utm 时识别广告点击 id', () => {
  assert.equal(parse('?gclid=abc123')?.source, 'google');
  assert.equal(parse('?gclid=abc123')?.medium, 'cpc');
  assert.equal(parse('?bd_vid=xyz')?.source, 'baidu');
});

test('没有 utm 和点击 id 时回退到站外来源域名', () => {
  const result = parse('', { referrer: 'https://www.xiaohongshu.com/explore/123' });

  assert.ok(result);
  assert.equal(result.source, 'xiaohongshu.com');
  assert.equal(result.medium, 'referral');
  assert.equal(result.referrer, 'xiaohongshu.com');
});

test('站内跳转不算来源，直接访问返回 null', () => {
  assert.equal(parse('', { referrer: 'https://ocarinana.com/scores' }), null);
  assert.equal(parse('', { referrer: '' }), null);
});

test('utm 命中时仍记录站外来源，便于分析渠道组合', () => {
  const result = parse('?utm_source=xiaohongshu', {
    referrer: 'https://www.xiaohongshu.com/explore/123',
  });

  assert.equal(result?.referrer, 'xiaohongshu.com');
});

test('来源域名去掉 www 前缀并转小写', () => {
  assert.equal(normalizeReferrerHost('https://WWW.Example.COM/a'), 'example.com');
  assert.equal(normalizeReferrerHost('not a url'), undefined);
  assert.equal(normalizeReferrerHost(''), undefined);
});

test('超长和带控制字符的参数被截断清洗', () => {
  const longSource = 'a'.repeat(200);
  const result = parse(`?utm_source=${longSource}`);

  assert.equal(result?.source.length, 80);
});

test('序列化往返保持一致', () => {
  const original: Attribution = {
    source: 'xiaohongshu',
    medium: 'social',
    campaign: 'song_series',
    referrer: 'xiaohongshu.com',
    landing: '/scores',
    at: NOW.toISOString(),
  };

  assert.deepEqual(deserializeAttribution(serializeAttribution(original)), original);
});

test('脏 cookie 解析失败返回 null，不抛错', () => {
  assert.equal(deserializeAttribution(''), null);
  assert.equal(deserializeAttribution('not-json'), null);
  assert.equal(deserializeAttribution(encodeURIComponent('[]')), null);
  assert.equal(deserializeAttribution(encodeURIComponent('{"medium":"social"}')), null);
});

test('从 document.cookie 串里取出归因值', () => {
  const cookie = `sb-auth=token; oc_attr=${serializeAttribution({
    source: 'bilibili',
    at: NOW.toISOString(),
  })}; other=1`;

  const value = readCookieValue(cookie);
  assert.equal(value?.includes('bilibili'), true);
  assert.equal(deserializeAttribution(value)?.source, 'bilibili');
});

test('cookie 名不完全匹配时不误取', () => {
  assert.equal(readCookieValue('oc_attr_extra=1; other=2'), null);
});

test('注册 metadata 展开成 acquisition_* 平铺字段', () => {
  const metadata = buildAcquisitionMetadata({
    source: 'xiaohongshu',
    medium: 'social',
    campaign: 'song_series',
    landing: '/scores',
    at: NOW.toISOString(),
  });

  assert.deepEqual(metadata, {
    acquisition_source: 'xiaohongshu',
    acquisition_medium: 'social',
    acquisition_campaign: 'song_series',
    acquisition_landing: '/scores',
    acquisition_at: NOW.toISOString(),
  });
});

test('没有归因时不写入任何 metadata', () => {
  assert.deepEqual(buildAcquisitionMetadata(null), {});
});
