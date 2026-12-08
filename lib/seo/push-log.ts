/**
 * 百度主动推送的运行记录。
 *
 * 为什么要落库：推送成功与否原来只能去 Vercel 平台翻 cron 日志，
 * 而这件事本来就该在自己的后台看得见。每次推送（成功或失败）都写一条。
 *
 * 两个函数都**不会抛错**：记录失败绝不能影响推送本身，
 * 表还没建时也要让界面优雅降级。
 */

import { createAdminClient } from '@/lib/supabase/admin';

export type PushLogTrigger = 'cron' | 'manual';
/**
 * auth = 定时任务被鉴权拦下（没能走到推送逻辑）。
 * 单独标出来，否则「没跑」和「被拦住」在后台看起来都是没有记录。
 */
export type PushLogTarget = 'scores' | 'static' | 'custom' | 'auth';

export type PushLogStatus = 'ok' | 'missing' | 'error';

export interface PushLogInput {
  trigger: PushLogTrigger;
  target: PushLogTarget;
  success: boolean;
  pushed: number;
  failed: number;
  remain?: number | null;
  message: string;
  details?: unknown;
}

export interface PushLogEntry {
  id: string;
  ranAt: string;
  trigger: string;
  target: string;
  success: boolean;
  pushed: number;
  failed: number;
  remain: number | null;
  message: string | null;
}

export interface PushLogResult {
  entries: PushLogEntry[];
  status: PushLogStatus;
}

interface PushLogRow {
  id: string;
  ran_at: string;
  trigger_source: string | null;
  target: string | null;
  success: boolean | null;
  pushed: number | null;
  failed: number | null;
  remain: number | null;
  message: string | null;
}

const MAX_MESSAGE_LENGTH = 2000;

function normalizeRow(row: PushLogRow): PushLogEntry {
  return {
    id: row.id,
    ranAt: row.ran_at,
    trigger: row.trigger_source || 'unknown',
    target: row.target || 'unknown',
    success: row.success === true,
    pushed: row.pushed ?? 0,
    failed: row.failed ?? 0,
    remain: typeof row.remain === 'number' ? row.remain : null,
    message: row.message,
  };
}

function isMissingTableError(error: { code?: string; message?: string }): boolean {
  if (error.code === '42P01') {
    return true;
  }

  return /does not exist|relation .* not found/i.test(error.message ?? '');
}

/** 写入一条推送记录。失败只记日志，不抛出。 */
export async function recordPushLog(input: PushLogInput): Promise<void> {
  try {
    const supabase = createAdminClient();

    const { error } = await supabase.from('seo_push_logs').insert({
      trigger_source: input.trigger,
      target: input.target,
      success: input.success,
      pushed: input.pushed,
      failed: input.failed,
      remain: input.remain ?? null,
      message: input.message.slice(0, MAX_MESSAGE_LENGTH),
      details: input.details ?? null,
    });

    if (error) {
      console.error('记录百度推送日志失败:', error.message);
    }
  } catch (error) {
    console.error('记录百度推送日志异常:', error);
  }
}

/** 读取最近的推送记录，供后台展示。 */
export async function fetchRecentPushLogs(limit = 14): Promise<PushLogResult> {
  try {
    const supabase = createAdminClient();

    const { data, error } = await supabase
      .from('seo_push_logs')
      .select('id, ran_at, trigger_source, target, success, pushed, failed, remain, message')
      .order('ran_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.error('读取百度推送日志失败:', error.message);
      return { entries: [], status: isMissingTableError(error) ? 'missing' : 'error' };
    }

    return {
      entries: ((data || []) as PushLogRow[]).map(normalizeRow),
      status: 'ok',
    };
  } catch (error) {
    console.error('读取百度推送日志异常:', error);
    return { entries: [], status: 'error' };
  }
}

/** 后台展示用：把记录转成「推了 N 条 / 剩余 M」的一句话 */
export function formatPushLogSummary(entry: PushLogEntry): string {
  if (!entry.success) {
    return entry.message || '推送失败';
  }

  const remain = entry.remain === null ? '未知' : String(entry.remain);
  return `推送 ${entry.pushed} 条，剩余配额 ${remain}`;
}
