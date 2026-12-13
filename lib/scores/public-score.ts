import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import type { ScoreDocument } from '@/lib/editor/types';

export interface PublicScoreRecord {
  score_id: string;
  title: string;
  document: Partial<ScoreDocument> | null;
  updated_at: string | null;
  published_at: string | null;
  public_author_label: string | null;
}

export type RelatedPublicScoreRecord = Pick<
  PublicScoreRecord,
  'score_id' | 'title' | 'document' | 'published_at'
>;

function dedupeRelatedScores(
  rows: RelatedPublicScoreRecord[],
  limit: number
): RelatedPublicScoreRecord[] {
  const seen = new Set<string>();
  const result: RelatedPublicScoreRecord[] = [];

  for (const row of rows) {
    const key = (row.title || '').trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(row);
    if (result.length >= limit) break;
  }

  return result;
}

export function getScoreSettings(document: unknown): Partial<ScoreDocument['settings']> {
  if (!document || typeof document !== 'object') {
    return {};
  }

  return (document as Partial<ScoreDocument>).settings || {};
}

export function isV2Document(document: unknown): document is Partial<ScoreDocument> {
  if (!document || typeof document !== 'object') return false;

  const measures = (document as { measures?: unknown }).measures;

  return (
    Array.isArray(measures) &&
    measures.every((measure) => {
      return (
        !!measure &&
        typeof measure === 'object' &&
        Array.isArray((measure as { elements?: unknown }).elements)
      );
    })
  );
}

export const getPublicScore = cache(
  async (id: string): Promise<PublicScoreRecord | null> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('scores')
      .select('score_id, title, document, updated_at, published_at, public_author_label')
      .eq('score_id', id)
      .eq('is_public', true)
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    return data as PublicScoreRecord;
  }
);

/**
 * 相关曲目：优先同孔数同调号，其次同孔数，最后按发布时间兜底。
 * 避免曲谱页出现“随机推荐”导致内链失效。
 */
export const getRelatedScores = cache(
  async (
    currentScoreId: string,
    instrumentType: string | undefined,
    keySignature: string,
    limit = 3
  ): Promise<RelatedPublicScoreRecord[]> => {
    const supabase = await createClient();
    const selectColumns = 'score_id, title, document, published_at';

    let exactQuery = supabase
      .from('scores')
      .select(selectColumns)
      .eq('is_public', true)
      .neq('score_id', currentScoreId)
      .eq('document->settings->>keySignature', keySignature);

    exactQuery =
      instrumentType === '6-hole'
        ? exactQuery.eq('document->settings->>instrumentType', '6-hole')
        : exactQuery.or(
            'document->settings->>instrumentType.eq.12-hole,document->settings->>instrumentType.is.null'
          );

    const exactResult = await exactQuery
      .order('published_at', { ascending: false, nullsFirst: false })
      .limit(limit + 3);

    if (!exactResult.error && exactResult.data?.length) {
      return dedupeRelatedScores(exactResult.data as RelatedPublicScoreRecord[], limit);
    }

    let instrumentQuery = supabase
      .from('scores')
      .select(selectColumns)
      .eq('is_public', true)
      .neq('score_id', currentScoreId);

    instrumentQuery =
      instrumentType === '6-hole'
        ? instrumentQuery.eq('document->settings->>instrumentType', '6-hole')
        : instrumentQuery.or(
            'document->settings->>instrumentType.eq.12-hole,document->settings->>instrumentType.is.null'
          );

    const instrumentResult = await instrumentQuery
      .order('published_at', { ascending: false, nullsFirst: false })
      .limit(limit + 3);

    if (!instrumentResult.error && instrumentResult.data?.length) {
      return dedupeRelatedScores(instrumentResult.data as RelatedPublicScoreRecord[], limit);
    }

    const fallbackResult = await supabase
      .from('scores')
      .select(selectColumns)
      .eq('is_public', true)
      .neq('score_id', currentScoreId)
      .order('published_at', { ascending: false, nullsFirst: false })
      .limit(limit + 3);

    return fallbackResult.error
      ? []
      : dedupeRelatedScores(
          (fallbackResult.data || []) as RelatedPublicScoreRecord[],
          limit
        );
  }
);
