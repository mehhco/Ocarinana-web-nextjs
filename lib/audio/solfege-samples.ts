"use client";

import type { SolfegeSyllable } from './solfege';

/**
 * 唱名母带由 SightSinger 生成，声线为 Qixuan / 绮萱（DiffSinger 声库）。
 * 每条母带包含 14 个唱名：C4 的 do–si，接着 C5 的 do–si。
 * 下面记录每个唱名在母带里的时间范围与归一化增益，加载时在浏览器里切出来。
 */
export type SolfegeSampleAnchor = 'c4' | 'c5';
export type SolfegeSampleVariant = 'short' | 'long';

export interface SolfegeSample {
  buffer: AudioBuffer;
  gain: number;
}

export const SOLFEGE_SAMPLE_ANCHOR_FREQUENCIES: Record<SolfegeSampleAnchor, number> = {
  c4: 261.6256,
  c5: 523.2511,
};

interface SegmentDefinition {
  start: number;
  end: number;
  gain: number;
}

const SHORT_SEGMENTS: SegmentDefinition[] = [
  { start: 0.04, end: 0.69, gain: 0.941 },
  { start: 1.27, end: 2.03, gain: 1.179 },
  { start: 2.51, end: 3.38, gain: 1.663 },
  { start: 3.96, end: 4.73, gain: 0.92 },
  { start: 5.1, end: 6.03, gain: 0.808 },
  { start: 6.55, end: 7.37, gain: 0.891 },
  { start: 7.75, end: 8.74, gain: 0.868 },
  { start: 9.28, end: 10.06, gain: 0.677 },
  { start: 10.58, end: 11.41, gain: 0.673 },
  { start: 11.88, end: 12.75, gain: 0.746 },
  { start: 13.28, end: 14.08, gain: 0.713 },
  { start: 14.46, end: 15.37, gain: 0.604 },
  { start: 15.84, end: 16.74, gain: 0.634 },
  { start: 17.13, end: 18.04, gain: 0.8 },
];

// C5 的 la 在长音母带里被 Qixuan 分成了两段来唱；只取开头一段，
// 足够覆盖普通长音。其它 13 个音都是完整的 4 秒左右长音。
const LONG_SEGMENTS: SegmentDefinition[] = [
  { start: 0, end: 4.03, gain: 0.932 },
  { start: 4.89, end: 9.04, gain: 1.299 },
  { start: 9.82, end: 14.02, gain: 1.283 },
  { start: 14.94, end: 19.09, gain: 0.932 },
  { start: 19.81, end: 24.06, gain: 1.069 },
  { start: 24.83, end: 29.05, gain: 1.222 },
  { start: 29.95, end: 34.1, gain: 1.605 },
  { start: 34.95, end: 39.08, gain: 0.79 },
  { start: 39.95, end: 44.1, gain: 0.648 },
  { start: 44.85, end: 49.09, gain: 0.834 },
  { start: 49.95, end: 54.08, gain: 0.717 },
  { start: 54.79, end: 59.06, gain: 0.713 },
  { start: 59.9, end: 61.69, gain: 0.849 },
  { start: 64.82, end: 69.08, gain: 0.915 },
];

const SAMPLE_TRACKS: Record<
  SolfegeSampleVariant,
  { url: string; segments: SegmentDefinition[] }
> = {
  short: {
    url: '/audio/solfege/qixuan-c4-c5-short.mp3',
    segments: SHORT_SEGMENTS,
  },
  long: {
    url: '/audio/solfege/qixuan-c4-c5-long.mp3',
    segments: LONG_SEGMENTS,
  },
};

const SAMPLE_SYLLABLES: SolfegeSyllable[] = ['do', 're', 'mi', 'fa', 'sol', 'la', 'si'];
const SAMPLE_VARIANTS: SolfegeSampleVariant[] = ['short', 'long'];
const SAMPLE_ANCHORS: SolfegeSampleAnchor[] = ['c4', 'c5'];
const sampleBuffers = new Map<string, SolfegeSample>();
let loadingPromise: Promise<void> | null = null;

type OfflineAudioContextCtor = new (
  numberOfChannels: number,
  length: number,
  sampleRate: number
) => OfflineAudioContext;

type AudioContextCtor = new (contextOptions?: AudioContextOptions) => AudioContext;

function sampleKey(
  variant: SolfegeSampleVariant,
  anchor: SolfegeSampleAnchor,
  syllable: SolfegeSyllable
): string {
  return `${variant}:${anchor}:${syllable}`;
}

function getDecodeContext(): BaseAudioContext | null {
  if (typeof window === 'undefined') return null;

  const offlineCtor =
    (window as Window & { OfflineAudioContext?: OfflineAudioContextCtor }).OfflineAudioContext ||
    (window as Window & { webkitOfflineAudioContext?: OfflineAudioContextCtor })
      .webkitOfflineAudioContext;

  if (typeof offlineCtor === 'function') {
    try {
      return new offlineCtor(1, 1, 44100);
    } catch {
      // fall through to AudioContext
    }
  }

  const audioCtor =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;

  if (typeof audioCtor !== 'function') return null;

  try {
    return new audioCtor();
  } catch {
    return null;
  }
}

function createSegmentBuffer(
  context: BaseAudioContext,
  source: AudioBuffer,
  startSeconds: number,
  endSeconds: number
): AudioBuffer | null {
  const sampleRate = source.sampleRate;
  const startIndex = Math.max(0, Math.floor(startSeconds * sampleRate));
  const endIndex = Math.min(source.length, Math.ceil(endSeconds * sampleRate));
  const length = endIndex - startIndex;

  if (length <= 0) return null;

  const segment = context.createBuffer(source.numberOfChannels, length, sampleRate);

  for (let channel = 0; channel < source.numberOfChannels; channel += 1) {
    segment.getChannelData(channel).set(
      source.getChannelData(channel).subarray(startIndex, startIndex + length)
    );
  }

  return segment;
}

async function decodeSamples() {
  const context = getDecodeContext();

  if (!context) return;

  try {
    await Promise.all(
      SAMPLE_VARIANTS.map(async (variant) => {
        const track = SAMPLE_TRACKS[variant];

        try {
          const response = await fetch(track.url);

          if (!response.ok) return;

          const masterBuffer = await context.decodeAudioData(await response.arrayBuffer());

          track.segments.forEach((segment, index) => {
            const anchor = SAMPLE_ANCHORS[Math.floor(index / SAMPLE_SYLLABLES.length)];
            const syllable = SAMPLE_SYLLABLES[index % SAMPLE_SYLLABLES.length];
            const buffer = createSegmentBuffer(
              context,
              masterBuffer,
              segment.start,
              segment.end
            );

            if (!buffer || !anchor) return;

            sampleBuffers.set(sampleKey(variant, anchor, syllable), {
              buffer,
              gain: segment.gain,
            });
          });
        } catch {
          // 单条母带失败时，其余可用采样继续工作；播放会回退到共振峰合成
        }
      })
    );
  } finally {
    if ('close' in context) {
      (context as AudioContext).close().catch(() => {});
    }
  }
}

export function loadSolfegeSamples(): Promise<void> {
  if (!loadingPromise) {
    loadingPromise = decodeSamples()
      .catch(() => {})
      .then(() => {
        if (!isSolfegeSamplesReady()) {
          loadingPromise = null;
        }
      });
  }

  return loadingPromise;
}

export function getSolfegeSample(
  syllable: SolfegeSyllable,
  anchor: SolfegeSampleAnchor,
  variant: SolfegeSampleVariant
): SolfegeSample | null {
  return sampleBuffers.get(sampleKey(variant, anchor, syllable)) ?? null;
}

export function getNearestSolfegeAnchor(frequency: number): SolfegeSampleAnchor {
  if (!Number.isFinite(frequency) || frequency <= 0) return 'c4';

  const distanceToC4 = Math.abs(Math.log2(frequency / SOLFEGE_SAMPLE_ANCHOR_FREQUENCIES.c4));
  const distanceToC5 = Math.abs(Math.log2(frequency / SOLFEGE_SAMPLE_ANCHOR_FREQUENCIES.c5));

  return distanceToC4 <= distanceToC5 ? 'c4' : 'c5';
}

export function isSolfegeSamplesReady(): boolean {
  return SAMPLE_VARIANTS.every((variant) =>
    SAMPLE_ANCHORS.every((anchor) =>
      SAMPLE_SYLLABLES.every((syllable) =>
        sampleBuffers.has(sampleKey(variant, anchor, syllable))
      )
    )
  );
}
