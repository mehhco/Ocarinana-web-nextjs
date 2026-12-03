import assert from 'node:assert/strict';
import test from 'node:test';
import { verifyCronRequest, type CronAuthResult } from './cron-auth.ts';

const ENDPOINT = 'https://www.ocarinana.com/api/seo/auto-push';

function requestWithAuth(authorization?: string): Request {
  return new Request(ENDPOINT, {
    headers: authorization === undefined ? {} : { authorization },
  });
}

function expectFailure(result: CronAuthResult, status: number): void {
  if (result.ok) {
    assert.fail('期望鉴权失败，实际却放行了');
  }

  assert.equal(result.status, status);
  assert.ok(result.message.length > 0);
}

test('正确的 Bearer 头放行', () => {
  assert.deepEqual(verifyCronRequest(requestWithAuth('Bearer s3cret-token'), 's3cret-token'), {
    ok: true,
  });
});

test('未配置 CRON_SECRET 时拒绝，而不是默认放行', () => {
  expectFailure(verifyCronRequest(requestWithAuth('Bearer anything'), ''), 503);
  expectFailure(verifyCronRequest(requestWithAuth(), '   '), 503);
});

test('拒绝时的提示要说明怎么修', () => {
  const result = verifyCronRequest(requestWithAuth(), '');
  assert.equal(result.ok, false);
  if (result.ok) return;

  assert.match(result.message, /CRON_SECRET/);
});

test('缺少 Authorization 头返回 401', () => {
  expectFailure(verifyCronRequest(requestWithAuth(), 's3cret-token'), 401);
});

test('错误的 secret 返回 401', () => {
  expectFailure(verifyCronRequest(requestWithAuth('Bearer wrong-token'), 's3cret-token'), 401);
});

test('长度不同的 secret 直接拒绝', () => {
  expectFailure(verifyCronRequest(requestWithAuth('Bearer short'), 's3cret-token'), 401);
});

test('忽略 secret 前后的空格', () => {
  assert.deepEqual(
    verifyCronRequest(requestWithAuth('Bearer s3cret-token'), '  s3cret-token  '),
    { ok: true }
  );
});

test('请求头末尾被粘贴进空格时仍然放行', () => {
  // Vercel 文档明确提过：粘贴环境变量时带上的首尾空格会导致永远 401
  assert.deepEqual(
    verifyCronRequest(requestWithAuth('Bearer s3cret-token '), 's3cret-token'),
    { ok: true }
  );
});

test('没有 Bearer 前缀时为 401', () => {
  expectFailure(verifyCronRequest(requestWithAuth('s3cret-token'), 's3cret-token'), 401);
});

test('默认从 process.env.CRON_SECRET 读取', () => {
  const previous = process.env.CRON_SECRET;
  process.env.CRON_SECRET = 'env-token';

  try {
    assert.deepEqual(verifyCronRequest(requestWithAuth('Bearer env-token')), { ok: true });
    expectFailure(verifyCronRequest(requestWithAuth('Bearer other')), 401);
  } finally {
    if (previous === undefined) {
      delete process.env.CRON_SECRET;
    } else {
      process.env.CRON_SECRET = previous;
    }
  }
});
