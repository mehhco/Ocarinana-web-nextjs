import type { InstrumentType, KeySignature, ScoreDocument } from '@/lib/editor/types';

/**
 * 曲谱版本（variant）解析与内容分析。
 *
 * 一首公开曲谱可以被渲染成多个“版本”：
 * - 孔数版本：6-hole / 12-hole（同一调号，换一套指法表）
 * - 调号版本：1-c / 1-f / 1-g（同一孔数，换一套指法表）
 *
 * 数字简谱的音符不变，变的是 settings 里的 instrumentType / keySignature，
 * 因此不需要移调，也不会改动谱面内容。
 *
 * 这个模块保持纯净：不读数据库、不碰 DOM，指法覆盖检查由调用方注入，
 * 方便在 node:test 里直接测试。
 */

export const SCORE_VARIANT_SLUGS = ['6-hole', '12-hole', '1-c', '1-f', '1-g'] as const;

export type ScoreVariantSlug = (typeof SCORE_VARIANT_SLUGS)[number];

export type ScoreVariantKey = 'native' | ScoreVariantSlug;

export type FingeringChecker = (
  keySignature: KeySignature,
  noteValue: string,
  hasHighDot: boolean,
  hasLowDot: boolean,
  instrumentType: InstrumentType
) => boolean;

export interface ScoreSettingsInput {
  instrumentType?: string | null;
  keySignature?: string | null;
  timeSignature?: string | null;
}

export interface NativeScoreSettings {
  instrumentType: InstrumentType;
  keySignature: KeySignature;
}

export interface ScoreNoteRef {
  value: string;
  hasHighDot: boolean;
  hasLowDot: boolean;
  count: number;
  label: string;
  sortKey: number;
}

export interface ScoreNotePosition extends ScoreNoteRef {
  measureNumber: number;
}

export interface ScoreProfile {
  measureCount: number;
  noteCount: number;
  distinctNotes: ScoreNoteRef[];
  highest: ScoreNotePosition | null;
  lowest: ScoreNotePosition | null;
  accidentalCount: number;
  dottedNoteCount: number;
  shortNoteCount: number;
  lyricNoteCount: number;
  hasLyrics: boolean;
}

export interface ScoreVariantDescriptor {
  key: ScoreVariantKey;
  slug: ScoreVariantSlug | null;
  instrumentType: InstrumentType;
  keySignature: KeySignature;
  isNative: boolean;
  href: string;
  label: string;
  seoTitle: string;
  seoDescription: string;
  keywords: string[];
  supported: boolean;
  missingNotes: ScoreNoteRef[];
}

const KEY_BY_VARIANT_SLUG: Record<string, KeySignature> = {
  '1-c': 'C',
  '1-f': 'F',
  '1-g': 'G',
};

const KEY_SIGNATURES: KeySignature[] = ['C', 'F', 'G'];

const NOTE_DEGREE: Record<string, number> = {
  '1': 1,
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
};

export function getInstrumentShortLabel(instrumentType: InstrumentType | string): '六孔' | '十二孔' {
  return instrumentType === '6-hole' ? '六孔' : '十二孔';
}

export function getKeyLabel(keySignature: KeySignature | string): string {
  return `1=${keySignature}`;
}

export function getNoteLabel(
  value: string,
  hasHighDot: boolean = false,
  hasLowDot: boolean = false
): string {
  const symbol = value === 'b7' ? '降7' : value === '#6' ? '升6' : value;
  if (hasHighDot) return `高音${symbol}`;
  if (hasLowDot) return `低音${symbol}`;
  return symbol;
}

export function getNoteSortKey(
  value: string,
  hasHighDot: boolean = false,
  hasLowDot: boolean = false
): number {
  const degree =
    NOTE_DEGREE[value] ??
    (Number.isFinite(Number(value.replace(/\D/g, '')))
      ? Number(value.replace(/\D/g, ''))
      : 0);
  const octaveBase = hasHighDot ? 20 : hasLowDot ? 0 : 10;
  const accidental = value.startsWith('b') ? -0.5 : value.startsWith('#') ? 0.5 : 0;

  return octaveBase + degree + accidental;
}

export function getNativeScoreSettings(
  settings: ScoreSettingsInput | null | undefined
): NativeScoreSettings {
  const instrumentType = settings?.instrumentType === '6-hole' ? '6-hole' : '12-hole';
  const key = typeof settings?.keySignature === 'string' ? settings.keySignature : 'C';
  const keySignature = (KEY_SIGNATURES as string[]).includes(key)
    ? (key as KeySignature)
    : 'C';

  return { instrumentType, keySignature };
}

export function resolveVariantTarget(
  slug: string,
  native: NativeScoreSettings
): { instrumentType: InstrumentType; keySignature: KeySignature } | null {
  if (slug === '6-hole' || slug === '12-hole') {
    return { instrumentType: slug, keySignature: native.keySignature };
  }

  const keySignature = KEY_BY_VARIANT_SLUG[slug];

  if (keySignature) {
    return { instrumentType: native.instrumentType, keySignature };
  }

  return null;
}

export function buildScoreProfile(
  document: Partial<ScoreDocument> | null | undefined
): ScoreProfile {
  const measures = Array.isArray(document?.measures) ? document.measures : [];
  const distinct = new Map<string, ScoreNoteRef>();

  let noteCount = 0;
  let accidentalCount = 0;
  let dottedNoteCount = 0;
  let shortNoteCount = 0;
  let lyricNoteCount = 0;
  const positionedNotes: ScoreNotePosition[] = [];

  measures.forEach((measure, measureIndex) => {
    const elements = Array.isArray(measure?.elements) ? measure.elements : [];

    elements.forEach((element) => {
      if (!element || element.type !== 'note') return;

      const value = typeof element.value === 'string' ? element.value : '1';
      const hasHighDot = Boolean(element.hasHighDot);
      const hasLowDot = Boolean(element.hasLowDot);
      const sortKey = getNoteSortKey(value, hasHighDot, hasLowDot);
      const key = `${value}|${hasHighDot ? 'h' : ''}|${hasLowDot ? 'l' : ''}`;
      const existing = distinct.get(key);

      noteCount += 1;

      if (existing) {
        existing.count += 1;
      } else {
        distinct.set(key, {
          value,
          hasHighDot,
          hasLowDot,
          count: 1,
          label: getNoteLabel(value, hasHighDot, hasLowDot),
          sortKey,
        });
      }

      if (value === 'b7' || value === '#6') accidentalCount += 1;
      if (element.hasAugmentationDot) dottedNoteCount += 1;
      if (element.duration === '1/8' || element.duration === '1/16' || element.duration === '1/32') {
        shortNoteCount += 1;
      }
      if (typeof element.lyrics === 'string' && element.lyrics.trim()) {
        lyricNoteCount += 1;
      }

      positionedNotes.push({
        value,
        hasHighDot,
        hasLowDot,
        count: 1,
        label: getNoteLabel(value, hasHighDot, hasLowDot),
        sortKey,
        measureNumber: measureIndex + 1,
      });
    });
  });

  const highest = positionedNotes.reduce<ScoreNotePosition | null>(
    (best, note) => (!best || note.sortKey > best.sortKey ? note : best),
    null
  );
  const lowest = positionedNotes.reduce<ScoreNotePosition | null>(
    (best, note) => (!best || note.sortKey < best.sortKey ? note : best),
    null
  );

  return {
    measureCount: measures.length,
    noteCount,
    distinctNotes: Array.from(distinct.values()).sort((a, b) => a.sortKey - b.sortKey),
    highest,
    lowest,
    accidentalCount,
    dottedNoteCount,
    shortNoteCount,
    lyricNoteCount,
    hasLyrics: lyricNoteCount > 0,
  };
}

export function findMissingFingering(
  profile: ScoreProfile,
  keySignature: KeySignature,
  instrumentType: InstrumentType,
  hasFingering: FingeringChecker
): ScoreNoteRef[] {
  return profile.distinctNotes.filter(
    (note) =>
      !hasFingering(
        keySignature,
        note.value,
        note.hasHighDot,
        note.hasLowDot,
        instrumentType
      )
  );
}

export function getRangeLabel(profile: ScoreProfile): string {
  if (!profile.highest || !profile.lowest) return '—';

  return `${profile.lowest.label}～${profile.highest.label}`;
}

export function buildScoreVariantHref(scoreId: string, slug: ScoreVariantSlug | null): string {
  return slug ? `/scores/${scoreId}/${slug}` : `/scores/${scoreId}`;
}

export function isNativeVariantSlug(
  slug: string,
  native: NativeScoreSettings
): boolean {
  const target = resolveVariantTarget(slug, native);

  if (!target) return false;

  return (
    target.instrumentType === native.instrumentType &&
    target.keySignature === native.keySignature
  );
}

function buildSeoDescription(input: {
  title: string;
  instrumentType: InstrumentType;
  keySignature: KeySignature;
  timeSignature: string;
  profile: ScoreProfile;
}): string {
  const { title, instrumentType, keySignature, timeSignature, profile } = input;
  const instrumentLabel = getInstrumentShortLabel(instrumentType);
  const range = getRangeLabel(profile);

  if (profile.noteCount === 0) {
    return `《${title}》是 Ocarinana 乐谱广场公开的${instrumentLabel}陶笛数字简谱，1=${keySignature}，拍号 ${timeSignature}，可在线预览谱面与指法图。`;
  }

  return `《${title}》${instrumentLabel}陶笛数字简谱，1=${keySignature}，拍号 ${timeSignature}，共 ${profile.measureCount} 小节、${profile.noteCount} 个音符，音域 ${range}。可在线查看逐音指法图、切换六孔/十二孔与调号版本，并导出高清图片打印。`;
}

function buildVariantDescriptor(input: {
  scoreId: string;
  title: string;
  native: NativeScoreSettings;
  profile: ScoreProfile;
  timeSignature: string;
  hasFingering: FingeringChecker;
  key: ScoreVariantKey;
  slug: ScoreVariantSlug | null;
  instrumentType: InstrumentType;
  keySignature: KeySignature;
}): ScoreVariantDescriptor {
  const {
    scoreId,
    title,
    profile,
    timeSignature,
    hasFingering,
    key,
    slug,
    instrumentType,
    keySignature,
  } = input;
  const instrumentLabel = getInstrumentShortLabel(instrumentType);
  const missingNotes = findMissingFingering(profile, keySignature, instrumentType, hasFingering);
  const isNative = key === 'native';
  const label = isNative
    ? `${instrumentLabel} ${getKeyLabel(keySignature)}`
    : instrumentType !== input.native.instrumentType
      ? `${instrumentLabel}版`
      : `${keySignature} 调版`;

  return {
    key,
    slug,
    instrumentType,
    keySignature,
    isNative,
    href: buildScoreVariantHref(scoreId, slug),
    label,
    seoTitle: `《${title}》${instrumentLabel}陶笛谱 1=${keySignature}`,
    seoDescription: buildSeoDescription({
      title,
      instrumentType,
      keySignature,
      timeSignature,
      profile,
    }),
    keywords: [
      title,
      `${title}陶笛谱`,
      `${title}简谱`,
      `${instrumentLabel}陶笛谱`,
      `${keySignature}调陶笛谱`,
      `${title}${instrumentLabel}版`,
      '陶笛数字简谱',
      '陶笛指法图',
    ],
    supported: missingNotes.length === 0,
    missingNotes,
  };
}

export function buildScoreVariants(input: {
  scoreId: string;
  title: string;
  native: NativeScoreSettings;
  profile: ScoreProfile;
  timeSignature: string;
  hasFingering: FingeringChecker;
}): ScoreVariantDescriptor[] {
  const { scoreId, title, native, profile, timeSignature, hasFingering } = input;
  const variants: ScoreVariantDescriptor[] = [
    buildVariantDescriptor({
      scoreId,
      title,
      native,
      profile,
      timeSignature,
      hasFingering,
      key: 'native',
      slug: null,
      instrumentType: native.instrumentType,
      keySignature: native.keySignature,
    }),
  ];

  for (const slug of SCORE_VARIANT_SLUGS) {
    const target = resolveVariantTarget(slug, native);

    if (!target) continue;
    if (
      target.instrumentType === native.instrumentType &&
      target.keySignature === native.keySignature
    ) {
      continue;
    }

    variants.push(
      buildVariantDescriptor({
        scoreId,
        title,
        native,
        profile,
        timeSignature,
        hasFingering,
        key: slug,
        slug,
        instrumentType: target.instrumentType,
        keySignature: target.keySignature,
      })
    );
  }

  return variants;
}

export function getActiveVariant(
  variants: ScoreVariantDescriptor[],
  activeKey: ScoreVariantKey
): ScoreVariantDescriptor {
  return variants.find((variant) => variant.key === activeKey) ?? variants[0];
}

export function getIndexableScoreVariants(
  variants: ScoreVariantDescriptor[]
): ScoreVariantDescriptor[] {
  return variants.filter((variant) => !variant.isNative && variant.supported);
}
