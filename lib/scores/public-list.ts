import { createClient } from '@supabase/supabase-js';
import { getInstrumentSearchFilter } from './instrument-search';
import type { PublicScoreSettingsSample } from './landing-policy';

export interface PublicScoreSettings {
  instrumentType?: string | null;
  keySignature?: string | null;
  timeSignature?: string | null;
}

export interface PublicScoreListItem {
  score_id: string;
  title: string;
  document: { settings?: PublicScoreSettings | null } | null;
  published_at: string | null;
  public_author_label: string | null;
}

interface FetchPublicScoresOptions {
  instrumentType?: '6-hole' | '12-hole';
  keySignature?: 'C' | 'F' | 'G';
  limit?: number;
}

function createPublicClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_OR_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return null;
  }

  return createClient(supabaseUrl, supabaseKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

/**
 * 读取公开乐谱列表。
 *
 * 落地页是给搜索引擎和首次访问者看的，不需要登录态，
 * 所以这里用匿名客户端（而不是读 cookie 的 server client），
 * 让页面可以按 ISR 缓存，避免每次抓取都打一次数据库。
 */
export async function fetchPublicScores({
  instrumentType,
  keySignature,
  limit = 18,
}: FetchPublicScoresOptions = {}): Promise<PublicScoreListItem[]> {
  const supabase = createPublicClient();

  if (!supabase) {
    return [];
  }

  let query = supabase
    .from('scores')
    .select('score_id, title, document, published_at, public_author_label')
    .eq('is_public', true);

  if (instrumentType) {
    query = query.or(getInstrumentSearchFilter(instrumentType));
  }

  if (keySignature) {
    query = query.eq('document->settings->>keySignature', keySignature);
  }

  const { data, error } = await query
    .order('published_at', { ascending: false, nullsFirst: false })
    .limit(limit);

  if (error || !data) {
    return [];
  }

  return data as PublicScoreListItem[];
}

export function getScoreSettings(score: PublicScoreListItem): PublicScoreSettings {
  return score.document?.settings ?? {};
}

/**
 * 只取公开谱的设置字段用于统计，避免把整份谱面 JSON 拉下来。
 *
 * 返回 null 表示读不到（环境变量缺失或查询失败），调用方据此决定
 * 是回退到旧行为（全部收录）还是按统计结果过滤。
 */
export async function fetchPublicScoreSettingsSamples(
  limit = 1000
): Promise<PublicScoreSettingsSample[] | null> {
  const supabase = createPublicClient();

  if (!supabase) {
    return null;
  }

  const { data, error } = await supabase
    .from('scores')
    .select(
      'settings:document->settings, converted_instrument_types, instrument_search_rule_version'
    )
    .eq('is_public', true)
    .limit(limit);

  if (error || !data) {
    return null;
  }

  return (
    data as Array<{
      settings?: PublicScoreSettings | null;
      converted_instrument_types?: string[] | null;
      instrument_search_rule_version?: number | null;
    }>
  ).map((row) => ({
    instrumentType: row.settings?.instrumentType,
    keySignature: row.settings?.keySignature,
    convertedInstrumentTypes: (row.converted_instrument_types ?? []).filter(
      (value): value is '6-hole' | '12-hole' =>
        value === '6-hole' || value === '12-hole'
    ),
    instrumentSearchRuleVersion: row.instrument_search_rule_version ?? 0,
  }));
}

/**
 * 只取最近公开乐谱的 score_id，用于百度主动推送。
 *
 * 不 select document：推送只需要 URL，没必要把整份谱面 JSON 拉下来。
 */
export async function fetchRecentPublicScoreIds(limit: number): Promise<string[]> {
  if (!Number.isFinite(limit) || limit <= 0) {
    return [];
  }

  const supabase = createPublicClient();

  if (!supabase) {
    return [];
  }

  const { data, error } = await supabase
    .from('scores')
    .select('score_id')
    .eq('is_public', true)
    .order('published_at', { ascending: false, nullsFirst: false })
    .limit(limit);

  if (error || !data) {
    return [];
  }

  return (data as Array<{ score_id?: string | null }>)
    .map((row) => row.score_id)
    .filter((id): id is string => typeof id === 'string' && id.length > 0);
}

export function getInstrumentLabel(instrumentType: string | null | undefined): string {
  return instrumentType === '6-hole' ? '六孔' : '十二孔';
}
