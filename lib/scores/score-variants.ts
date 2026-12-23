import type { FingeringSystem, InstrumentType, KeySignature, ScoreDocument } from '@/lib/editor/types';
import { FINGERING_SYSTEMS, KEY_SIGNATURE_VALUES } from '../editor/types.ts';
import {
  formatNoteValue,
  getNoteSortKey as getNoteSortKeyFromValue,
  isAccidentalNote,
} from '../editor/note-values.ts';
import { buildElementTonalityMap, getTonalityChangePosition } from '../editor/tonality.ts';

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
  keySignature: FingeringSystem,
  noteValue: string,
  hasHighDot: boolean,
  hasLowDot: boolean,
  instrumentType: InstrumentType
) => boolean;

export interface ScoreSettingsInput {
  instrumentType?: string | null;
  keySignature?: string | null;
  fingeringKey?: string | null;
  timeSignature?: string | null;
}

export interface NativeScoreSettings {
  instrumentType: InstrumentType;
  keySignature: KeySignature;
  fingeringKey?: FingeringSystem;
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
  measureIndex: number;
  elementId: string;
}

export interface ScoreProfile {
  measureCount: number;
  noteCount: number;
  distinctNotes: ScoreNoteRef[];
  notePositions: ScoreNotePosition[];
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
  fingeringKey: FingeringSystem;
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

export function getInstrumentShortLabel(instrumentType: InstrumentType | string): '六孔' | '十二孔' {
  return instrumentType === '6-hole' ? '六孔' : '十二孔';
}

export function getKeyLabel(keySignature: KeySignature | string): string {
  return `1=${keySignature}`;
}

function getFingeringForKey(keySignature: KeySignature | string): FingeringSystem {
  return (FINGERING_SYSTEMS as readonly string[]).includes(keySignature)
    ? (keySignature as FingeringSystem)
    : 'C';
}

export function getNoteLabel(
  value: string,
  hasHighDot: boolean = false,
  hasLowDot: boolean = false
): string {
  const symbol = formatNoteValue(value).replace('♭', '降').replace('♯', '升');
  if (hasHighDot) return `高音${symbol}`;
  if (hasLowDot) return `低音${symbol}`;
  return symbol;
}

export function getNoteSortKey(
  value: string,
  hasHighDot: boolean = false,
  hasLowDot: boolean = false
): number {
  return getNoteSortKeyFromValue(value, hasHighDot, hasLowDot);
}

export function getNativeScoreSettings(
  settings: ScoreSettingsInput | null | undefined
): NativeScoreSettings {
  const instrumentType = settings?.instrumentType === '6-hole' ? '6-hole' : '12-hole';
  const key = typeof settings?.keySignature === 'string' ? settings.keySignature : 'C';
  const keySignature = (KEY_SIGNATURE_VALUES as readonly string[]).includes(key)
    ? (key as KeySignature)
    : 'C';
  const fingering = typeof settings?.fingeringKey === 'string' ? settings.fingeringKey : null;
  const fingeringKey = (FINGERING_SYSTEMS as readonly string[]).includes(fingering ?? '')
    ? (fingering as FingeringSystem)
    : getFingeringForKey(keySignature);

  return {
    instrumentType,
    keySignature,
    ...(fingeringKey !== keySignature ? { fingeringKey } : {}),
  };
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

      if (isAccidentalNote(value)) accidentalCount += 1;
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
        measureIndex,
        elementId: element.id,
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
    notePositions: positionedNotes,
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
  keySignature: FingeringSystem,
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

export interface ScoreInstrumentCoverage {
  supported: Record<InstrumentType, boolean>;
  missingNotes: Record<InstrumentType, ScoreNoteRef[]>;
}

const INSTRUMENT_TYPES: readonly InstrumentType[] = ['6-hole', '12-hole'];

function getNoteRefKey(note: Pick<ScoreNoteRef, 'value' | 'hasHighDot' | 'hasLowDot'>): string {
  return `${note.value}|${note.hasHighDot ? 'h' : ''}|${note.hasLowDot ? 'l' : ''}`;
}

function cloneMissingNotes(notes: ScoreNoteRef[]): ScoreNoteRef[] {
  return notes.map((note) => ({ ...note }));
}

/**
 * 一份乐谱的孔数资格必须按音符所在位置的生效指法逐音检查。
 * 只看开头指法会把中途转调后的缺指法漏掉，也会漏掉只有换段后才有的指法。
 * 无法完整分析时宁可全部判为不支持，由调用方保留原生孔数展示，不给出虚假转换资格。
 */
export function analyzeScoreInstruments(
  document: Partial<ScoreDocument> | null | undefined,
  hasFingering: FingeringChecker
): ScoreInstrumentCoverage {
  const profile = buildScoreProfile(document);
  const unsupported = (): ScoreInstrumentCoverage => ({
    supported: { '6-hole': false, '12-hole': false },
    missingNotes: {
      '6-hole': cloneMissingNotes(profile.distinctNotes),
      '12-hole': cloneMissingNotes(profile.distinctNotes),
    },
  });

  const measures = document?.measures;
  if (
    !document ||
    profile.noteCount === 0 ||
    !Array.isArray(measures) ||
    !measures.every((measure) => measure && Array.isArray(measure.elements))
  ) {
    return unsupported();
  }

  const changes = Array.isArray(document.keyChanges) ? document.keyChanges : [];
  if (changes.some((change) => getTonalityChangePosition(change, measures) === null)) {
    return unsupported();
  }

  const uniqueElementIds = new Set(profile.notePositions.map((note) => note.elementId));
  if (
    profile.notePositions.some((note) => !note.elementId) ||
    uniqueElementIds.size !== profile.notePositions.length
  ) {
    return unsupported();
  }

  const tonalityByElementId = buildElementTonalityMap({ ...document, keyChanges: changes });
  const missingNotes: Record<InstrumentType, ScoreNoteRef[]> = {
    '6-hole': [],
    '12-hole': [],
  };
  const supported: Record<InstrumentType, boolean> = {
    '6-hole': false,
    '12-hole': false,
  };

  for (const instrumentType of INSTRUMENT_TYPES) {
    const missingByKey = new Map<string, ScoreNoteRef>();

    for (const note of profile.notePositions) {
      const tonality = tonalityByElementId.get(note.elementId);
      const noteKey = getNoteRefKey(note);

      if (
        !tonality ||
        !hasFingering(
          tonality.fingeringKey,
          note.value,
          note.hasHighDot,
          note.hasLowDot,
          instrumentType
        )
      ) {
        if (!missingByKey.has(noteKey)) {
          missingByKey.set(noteKey, {
            value: note.value,
            hasHighDot: note.hasHighDot,
            hasLowDot: note.hasLowDot,
            count: 0,
            label: note.label,
            sortKey: note.sortKey,
          });
        }
      }
    }

    missingNotes[instrumentType] = Array.from(missingByKey.values()).sort(
      (left, right) => left.sortKey - right.sortKey
    );
    supported[instrumentType] = missingByKey.size === 0;
  }

  return { supported, missingNotes };
}

export function getConvertedInstrumentTypes(
  document: Partial<ScoreDocument> | null | undefined,
  hasFingering: FingeringChecker
): InstrumentType[] {
  if (!document) return [];

  const native = getNativeScoreSettings(document.settings);
  const coverage = analyzeScoreInstruments(document, hasFingering);

  return INSTRUMENT_TYPES.filter(
    (instrumentType) =>
      instrumentType !== native.instrumentType && coverage.supported[instrumentType]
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
  fingeringKey: FingeringSystem;
  resolvedMissingNotes?: ScoreNoteRef[];
  resolvedSupported?: boolean;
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
    fingeringKey,
  } = input;
  const instrumentLabel = getInstrumentShortLabel(instrumentType);
  const missingNotes =
    input.resolvedMissingNotes ??
    findMissingFingering(profile, fingeringKey, instrumentType, hasFingering);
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
    fingeringKey,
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
    supported: input.resolvedSupported ?? missingNotes.length === 0,
    missingNotes,
  };
}

export function buildScoreVariants(input: {
  scoreId: string;
  title: string;
  native: NativeScoreSettings;
  profile: ScoreProfile;
  document: Partial<ScoreDocument> | null | undefined;
  timeSignature: string;
  hasFingering: FingeringChecker;
  allowKeyVariants?: boolean;
}): ScoreVariantDescriptor[] {
  const {
    scoreId,
    title,
    native,
    profile,
    document,
    timeSignature,
    hasFingering,
    allowKeyVariants = true,
  } = input;
  const nativeFingeringKey = native.fingeringKey ?? getFingeringForKey(native.keySignature);
  const instrumentCoverage = analyzeScoreInstruments(document, hasFingering);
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
      fingeringKey: nativeFingeringKey,
      resolvedMissingNotes: instrumentCoverage.missingNotes[native.instrumentType],
      resolvedSupported: instrumentCoverage.supported[native.instrumentType],
    }),
  ];

  for (const slug of SCORE_VARIANT_SLUGS) {
    const target = resolveVariantTarget(slug, native);

    if (!target) continue;
    if (!allowKeyVariants && keyVariantSlug(slug)) continue;
    if (
      target.instrumentType === native.instrumentType &&
      target.keySignature === native.keySignature
    ) {
      continue;
    }

    const isInstrumentVariant = target.instrumentType !== native.instrumentType;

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
        fingeringKey: keyVariantSlug(slug) ? getFingeringForKey(target.keySignature) : nativeFingeringKey,
        resolvedMissingNotes: isInstrumentVariant
          ? instrumentCoverage.missingNotes[target.instrumentType]
          : undefined,
        resolvedSupported: isInstrumentVariant
          ? instrumentCoverage.supported[target.instrumentType]
          : undefined,
      })
    );
  }

  return variants;
}

function keyVariantSlug(slug: ScoreVariantSlug): boolean {
  return slug === '1-c' || slug === '1-f' || slug === '1-g';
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
