import { hasFingering } from '@/components/editor/lib/fingeringMap';
import type { InstrumentType, KeySignature, ScoreDocument } from '@/lib/editor/types';
import { hasAdvancedTonality } from '@/lib/editor/tonality';
import { fetchPublicScores } from '@/lib/scores/public-list';
import {
  buildScoreProfile,
  buildScoreVariants,
  getNativeScoreSettings,
} from '@/lib/scores/score-variants';
import type { RangeNote } from './ocarina-range';

export interface RangeCheckVariantLink {
  key: string;
  label: string;
  href: string;
}

export interface RangeCheckScore {
  id: string;
  title: string;
  author: string | null;
  noteCount: number;
  measureCount: number;
  notes: RangeNote[];
  nativeInstrument: InstrumentType;
  nativeKey: KeySignature;
  nativeLabel: string;
  variants: RangeCheckVariantLink[];
}

const NATIVE_LABELS: Record<InstrumentType, string> = {
  '6-hole': '六孔',
  '12-hole': '十二孔',
};

export async function getRangeCheckScores(): Promise<RangeCheckScore[]> {
  const list = await fetchPublicScores({ limit: 200 });
  const scores: RangeCheckScore[] = [];

  for (const item of list) {
    const document = item.document as unknown as Partial<ScoreDocument> | null;
    const profile = buildScoreProfile(document);

    if (profile.noteCount === 0 || profile.distinctNotes.length === 0) continue;

    const settings = document?.settings;
    const native = getNativeScoreSettings(settings);
    const variants = buildScoreVariants({
      scoreId: item.score_id,
      title: item.title,
      native,
      profile,
      document,
      timeSignature: settings?.timeSignature || '4/4',
      hasFingering,
      allowKeyVariants: !hasAdvancedTonality(document),
    });

    scores.push({
      id: item.score_id,
      title: item.title,
      author: item.public_author_label,
      noteCount: profile.noteCount,
      measureCount: profile.measureCount,
      notes: profile.distinctNotes.map((note) => ({
        value: note.value,
        hasHighDot: note.hasHighDot,
        hasLowDot: note.hasLowDot,
        label: note.label,
      })),
      nativeInstrument: native.instrumentType,
      nativeKey: native.keySignature,
      nativeLabel: `${NATIVE_LABELS[native.instrumentType]} 1=${native.keySignature}`,
      variants: variants
        .filter((variant) => variant.supported)
        .map((variant) => ({
          key: variant.key,
          label: variant.label,
          href: variant.href,
        })),
    });
  }

  return scores;
}
