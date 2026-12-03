/**
 * Vercel Cron 调用鉴权。
 *
 * 推送接口会消耗百度每日配额（本站约 10 条/天），而站点是公开的，
 * 任何人访问一次 URL 就能替你把这些配额刷完。所以定时任务必须带上
 * Vercel 自动注入的 `Authorization: Bearer $CRON_SECRET`。
 *
 * 设计取舍：没配 CRON_SECRET 时**拒绝**而不是放行。
 * 宁可日志里报错、推送停一天，也不要在线上留一个谁都能调的烧配额接口。
 */

export interface CronAuthFailure {
  ok: false;
  status: number;
  message: string;
}

export type CronAuthResult = { ok: true } | CronAuthFailure;

/**
 * 定长比较，避免通过响应时间逐字节猜 secret。
 * 长度不同直接返回 false，会泄漏长度信息，但 secret 长度本身不是秘密。
 */
function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) {
    return false;
  }

  let diff = 0;
  for (let index = 0; index < left.length; index += 1) {
    diff |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }

  return diff === 0;
}

export function verifyCronRequest(
  request: Request,
  secret = process.env.CRON_SECRET
): CronAuthResult {
  const trimmed = secret?.trim();

  if (!trimmed) {
    return {
      ok: false,
      status: 503,
      message:
        'CRON_SECRET 未配置，推送接口已拒绝所有请求。请在 Vercel 环境变量中新增 CRON_SECRET（Secret 类型），' +
        'Vercel Cron 会自动携带 Authorization: Bearer <CRON_SECRET>。',
    };
  }

  const header = (request.headers.get('authorization') ?? '').trim();

  if (!constantTimeEqual(header, `Bearer ${trimmed}`)) {
    return {
      ok: false,
      status: 401,
      message: '未授权的推送请求：缺少或错误的 Authorization 头。',
    };
  }

  return { ok: true };
}
