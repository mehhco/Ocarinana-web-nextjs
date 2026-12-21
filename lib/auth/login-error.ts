const EMAIL_NOT_CONFIRMED_CODE = 'email_not_confirmed';
const EMAIL_NOT_CONFIRMED_MESSAGE =
  '邮箱尚未验证。请先打开注册时收到的确认邮件并点击确认链接，完成验证后再登录。';

export function getLoginErrorMessage(error: unknown): string {
  if (error && typeof error === 'object') {
    const candidate = error as { code?: unknown; message?: unknown };
    const code = typeof candidate.code === 'string' ? candidate.code : '';
    const message = typeof candidate.message === 'string' ? candidate.message.trim() : '';

    if (
      code === EMAIL_NOT_CONFIRMED_CODE ||
      /email\s+not\s+confirmed/i.test(message)
    ) {
      return EMAIL_NOT_CONFIRMED_MESSAGE;
    }

    if (message) return message;
  }

  if (typeof error === 'string' && error.trim()) {
    return error.trim();
  }

  return '登录失败，请稍后重试';
}
