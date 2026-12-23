import { cache } from 'react';
import { hasFingering } from '@/components/editor/lib/fingeringMap';
import {
  getPublicScore,
  getRelatedScores,
  getScoreSettings,
  type PublicScoreRecord,
  type RelatedPublicScoreRecord,
} from './public-score';
import {
  buildScoreProfile,
  buildScoreVariants,
  getNativeScoreSettings,
  type NativeScoreSettings,
  type ScoreProfile,
  type ScoreVariantDescriptor,
  type ScoreVariantKey,
} from './score-variants';
import { hasAdvancedTonality } from '../editor/tonality';

export interface PublicScoreView {
  score: PublicScoreRecord;
  native: NativeScoreSettings;
  profile: ScoreProfile;
  variants: ScoreVariantDescriptor[];
  active: ScoreVariantDescriptor | null;
  relatedScores: RelatedPublicScoreRecord[];
}

/**
 * 曲谱详情页的共享数据视图：基础页与版本页都走这里，
 * 保证标题、描述、版本列表与相关曲目只有一套计算逻辑。
 */
export const getPublicScoreView = cache(
  async (
    scoreId: string,
    activeKey: ScoreVariantKey
  ): Promise<PublicScoreView | null> => {
    const score = await getPublicScore(scoreId);

    if (!score) return null;

    const settings = getScoreSettings(score.document);
    const native = getNativeScoreSettings(settings);
    const profile = buildScoreProfile(score.document);
    const variants = buildScoreVariants({
      scoreId: score.score_id,
      title: score.title,
      native,
      profile,
      document: score.document,
      timeSignature: settings.timeSignature || '4/4',
      hasFingering,
      allowKeyVariants: !hasAdvancedTonality(score.document),
    });
    const active = variants.find((variant) => variant.key === activeKey) ?? null;
    const relatedScores = active
      ? await getRelatedScores(
          score.score_id,
          active.instrumentType,
          active.keySignature
        )
      : [];

    return { score, native, profile, variants, active, relatedScores };
  }
);
