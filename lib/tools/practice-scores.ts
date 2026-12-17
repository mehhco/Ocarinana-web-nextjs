import type { InstrumentType, KeySignature } from "@/lib/editor/types";
import { fetchPublicScores } from "@/lib/scores/public-list";
import {
  getInstrumentShortLabel,
  getNativeScoreSettings,
} from "@/lib/scores/score-variants";

export interface PracticeScore {
  id: string;
  title: string;
  instrumentType: InstrumentType;
  instrumentLabel: string;
  keySignature: KeySignature;
  keyLabel: string;
  tempo: number;
  href: string;
}

/**
 * 「用这首歌练手」优先展示的曲目。
 *
 * 曲库还会继续增长，所以这里只影响排序，不要求这些歌一定存在。
 */
const PREFERRED_TITLES = [
  "小星星",
  "送别",
  "虫儿飞",
  "沧海一声笑",
  "月亮代表我的心",
  "故乡的原风景",
  "成都",
  "莫斯科郊外的晚上",
  "左手指月",
  "反乌托邦优化版",
  "疯狂果宝",
];

interface GetPracticeScoresOptions {
  limit?: number;
  instrumentType?: InstrumentType;
}

function normalizeTempo(value: unknown): number {
  const numeric = Number(value);

  if (!Number.isFinite(numeric)) return 120;

  return Math.min(240, Math.max(40, Math.round(numeric)));
}

function getPreferredIndex(title: string): number {
  const index = PREFERRED_TITLES.findIndex((preferred) =>
    title.includes(preferred)
  );

  return index === -1 ? Number.MAX_SAFE_INTEGER : index;
}

export async function getPracticeScores({
  limit = 3,
  instrumentType,
}: GetPracticeScoresOptions = {}): Promise<PracticeScore[]> {
  const list = await fetchPublicScores({ limit: 200 });
  const scores: PracticeScore[] = [];
  const seen = new Set<string>();

  for (const item of list) {
    const settings = item.document?.settings as
      | {
          instrumentType?: string | null;
          keySignature?: string | null;
          tempo?: number | null;
        }
      | undefined;
    const native = getNativeScoreSettings(settings);

    if (instrumentType && native.instrumentType !== instrumentType) {
      continue;
    }

    const dedupeKey = `${item.title}::${native.instrumentType}::${native.keySignature}`;

    if (seen.has(dedupeKey)) continue;

    seen.add(dedupeKey);
    scores.push({
      id: item.score_id,
      title: item.title || "未命名曲谱",
      instrumentType: native.instrumentType,
      instrumentLabel: getInstrumentShortLabel(native.instrumentType),
      keySignature: native.keySignature,
      keyLabel: `1=${native.keySignature}`,
      tempo: normalizeTempo(settings?.tempo),
      href: `/scores/${item.score_id}`,
    });
  }

  return scores
    .map((score, index) => ({
      score,
      index,
      preferredIndex: getPreferredIndex(score.title),
    }))
    .sort(
      (left, right) =>
        left.preferredIndex - right.preferredIndex || left.index - right.index
    )
    .slice(0, Math.max(0, limit))
    .map(({ score }) => score);
}
