/**
 * 百度主动推送的「推什么、推多少」。
 *
 * 之前每天推的是 20 个固定静态页：它们发布后就不变了，反复推既浪费配额，
 * 又挤掉了真正需要加速收录的乐谱页。而乐谱页是本站唯一会持续增长、
 * 且对应「歌名 + 陶笛谱」真实搜索需求的内容。
 *
 * 现在按「最近公开的乐谱」推送，条数受百度日配额约束。
 */

/** 百度普通收录的日配额偏低（本站实测约 10 条），默认按 10 推 */
export const DEFAULT_DAILY_PUSH_LIMIT = 10;
export const MAX_DAILY_PUSH_LIMIT = 100;

export function getDailyPushLimit(
  raw: string | undefined = process.env.BAIDU_PUSH_DAILY_LIMIT
): number {
  if (!raw) {
    return DEFAULT_DAILY_PUSH_LIMIT;
  }

  const parsed = Number.parseInt(raw.trim(), 10);

  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_DAILY_PUSH_LIMIT;
  }

  return Math.min(parsed, MAX_DAILY_PUSH_LIMIT);
}

/** 乐谱页地址：{baseUrl}/scores/{score_id} */
export function buildScoreUrls(
  scoreIds: ReadonlyArray<string | null | undefined>,
  baseUrl: string
): string[] {
  const normalizedBase = baseUrl.trim().replace(/\/+$/, '');

  if (!normalizedBase) {
    return [];
  }

  const seen = new Set<string>();
  const urls: string[] = [];

  for (const rawId of scoreIds) {
    const scoreId = rawId?.trim();

    if (!scoreId || seen.has(scoreId)) {
      continue;
    }

    seen.add(scoreId);
    urls.push(`${normalizedBase}/scores/${scoreId}`);
  }

  return urls;
}
