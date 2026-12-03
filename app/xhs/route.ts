import { NextResponse } from 'next/server';
import { buildInboundRedirectUrl } from '@/lib/analytics/inbound-links';

/**
 * 小红书主页短链：ocarinana.com/xhs
 * 307 保留原始方式，跳转后由 utm 参数完成归因。
 */
export function GET(request: Request) {
  return NextResponse.redirect(buildInboundRedirectUrl(request.url, 'xhs'), 307);
}
