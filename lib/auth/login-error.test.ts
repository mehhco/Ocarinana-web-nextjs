import assert from 'node:assert/strict';
import test from 'node:test';
import { getLoginErrorMessage } from './login-error.ts';

test('未确认邮箱的登录错误转换为中文验证引导', () => {
  const errors = [
    { code: 'email_not_confirmed', message: 'Email not confirmed' },
    { message: 'Email not confirmed' },
    Object.assign(new Error('Email not confirmed'), { code: 'email_not_confirmed' }),
  ];

  for (const error of errors) {
    const message = getLoginErrorMessage(error);
    assert.match(message, /邮箱尚未验证/);
    assert.match(message, /确认邮件/);
    assert.match(message, /确认链接/);
  }
});

test('其他登录错误保留原始信息', () => {
  assert.equal(getLoginErrorMessage(new Error('Invalid login credentials')), 'Invalid login credentials');
  assert.equal(
    getLoginErrorMessage({ code: 'invalid_credentials', message: 'Invalid login credentials' }),
    'Invalid login credentials'
  );
});

test('未知错误使用兜底提示', () => {
  assert.equal(getLoginErrorMessage(null), '登录失败，请稍后重试');
  assert.equal(getLoginErrorMessage({}), '登录失败，请稍后重试');
});
