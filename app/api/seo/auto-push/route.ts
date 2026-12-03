import { NextRequest, NextResponse } from 'next/server';
import { autoPushRecentScores, autoPushSitemap } from '@/lib/seo/auto-push';
import { verifyCronRequest } from '@/lib/seo/cron-auth';
import { recordPushLog } from '@/lib/seo/push-log';

// 定时任务必须每次真实执行：一旦被静态化或缓存，推送就不会跑，日志里也看不到。
export const dynamic = 'force-dynamic';

/**
 * 百度主动推送
 *
 * GET  /api/seo/auto-push —— 定时任务入口（见 vercel.json 的 crons）
 *      推最近公开的乐谱页。静态页发布后基本不变，不再每天重复推送。
 *
 * POST /api/seo/auto-push —— 手动推送
 *      请求体：{ "urls": ["https://.../page1"] }，不传则推全量静态页。
 *
 * 两个方法都要求 `Authorization: Bearer <CRON_SECRET>`，
 * 否则任何人都能触发推送、把每天有限的配额刷完。
 */
export async function POST(request: NextRequest) {
  const auth = verifyCronRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ success: false, message: auth.message }, { status: auth.status });
  }

  try {
    let body: { urls?: string[] } = {};

    try {
      body = await request.json();
    } catch {
      // 没有请求体时推全量静态页
    }

    const result = await autoPushSitemap({ urls: body.urls });

    await recordPushLog({
      trigger: 'manual',
      target: body.urls?.length ? 'custom' : 'static',
      success: result.success,
      pushed: result.pushed,
      failed: result.failed,
      remain: result.details?.remain ?? null,
      message: result.message,
      details: result.details,
    });

    return NextResponse.json(result, {
      status: result.success ? 200 : 400,
    });
  } catch (error) {
    console.error('自动化推送API错误:', error);
    return NextResponse.json(
      {
        success: false,
        message: error instanceof Error ? error.message : '服务器错误',
        pushed: 0,
        failed: 0,
      },
      { status: 500 }
    );
  }
}

/**
 * GET：定时任务真实调用的方法。
 * 推「最近公开的乐谱」，条数受 BAIDU_PUSH_DAILY_LIMIT 限制。
 */
export async function GET(request: NextRequest) {
  const auth = verifyCronRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ success: false, message: auth.message }, { status: auth.status });
  }

  try {
    const result = await autoPushRecentScores();

    await recordPushLog({
      trigger: 'cron',
      target: 'scores',
      success: result.success,
      pushed: result.pushed,
      failed: result.failed,
      remain: result.details?.remain ?? null,
      message: result.message,
      details: result.details,
    });

    return NextResponse.json(result, {
      status: result.success ? 200 : 400,
    });
  } catch (error) {
    console.error('自动化推送API错误:', error);
    return NextResponse.json(
      {
        success: false,
        message: error instanceof Error ? error.message : '服务器错误',
        pushed: 0,
        failed: 0,
      },
      { status: 500 }
    );
  }
}
