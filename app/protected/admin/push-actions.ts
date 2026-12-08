"use server";

import { revalidatePath } from 'next/cache';
import { requireAdminUser } from '@/lib/admin/access';
import { autoPushRecentScores } from '@/lib/seo/auto-push';
import { recordPushLog } from '@/lib/seo/push-log';

/**
 * 后台手动触发一次百度推送。
 *
 * 存在的理由：cron 出问题或者想立刻验证 token 是否可用时，
 * 原来只能等第二天 10 点才有反馈。现在点一下就有结果，而且会照常写进推送记录。
 *
 * 注意：成功推送会消耗百度当日配额（一条 URL 占一条），token 无效时不消耗。
 */
export async function pushRecentScoresNowAction(): Promise<void> {
  await requireAdminUser();

  const result = await autoPushRecentScores();

  await recordPushLog({
    trigger: 'manual',
    target: 'scores',
    success: result.success,
    pushed: result.pushed,
    failed: result.failed,
    remain: result.details?.remain ?? null,
    message: result.message,
    details: result.details,
  });

  revalidatePath('/protected/admin');
}
