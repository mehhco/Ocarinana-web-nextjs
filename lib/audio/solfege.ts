import { parseNoteValue } from '../editor/note-values.ts';

export type SolfegeSyllable = 'do' | 're' | 'mi' | 'fa' | 'sol' | 'la' | 'si';

export type PlaybackVoiceMode = 'tone' | 'solfege';

export interface SolfegeVowelFormants {
  f1: number;
  f2: number;
  f3: number;
}

export interface SolfegeConsonant {
  /** 噪声带通中心频率（Hz） */
  center: number;
  /** 噪声峰值增益 */
  gain: number;
  /** 噪声持续时间（秒） */
  duration: number;
}

export interface SolfegeProfile {
  syllable: SolfegeSyllable;
  vowel: SolfegeVowelFormants;
  consonant: SolfegeConsonant | null;
}

/**
 * 唱名元音的共振峰近似值（儿童/女声偏亮一些）：
 * do / sol → /o/，re → /e/，mi / si → /i/，fa / la → /a/。
 * 辅音只做很短的带通噪声，用来区分 d/s/f/m 等音头。
 */
export const SOLFEGE_PROFILES: Record<SolfegeSyllable, SolfegeProfile> = {
  do: {
    syllable: 'do',
    vowel: { f1: 500, f2: 900, f3: 2850 },
    consonant: { center: 3200, gain: 0.06, duration: 0.018 },
  },
  re: {
    syllable: 're',
    vowel: { f1: 560, f2: 1950, f3: 2750 },
    consonant: { center: 1800, gain: 0.03, duration: 0.02 },
  },
  mi: {
    syllable: 'mi',
    vowel: { f1: 330, f2: 2450, f3: 3150 },
    consonant: { center: 300, gain: 0.05, duration: 0.03 },
  },
  fa: {
    syllable: 'fa',
    vowel: { f1: 830, f2: 1250, f3: 2850 },
    consonant: { center: 2600, gain: 0.06, duration: 0.045 },
  },
  sol: {
    syllable: 'sol',
    vowel: { f1: 520, f2: 880, f3: 2850 },
    consonant: { center: 5200, gain: 0.09, duration: 0.05 },
  },
  la: {
    syllable: 'la',
    vowel: { f1: 830, f2: 1250, f3: 2850 },
    consonant: { center: 1700, gain: 0.03, duration: 0.025 },
  },
  si: {
    syllable: 'si',
    vowel: { f1: 330, f2: 2450, f3: 3150 },
    consonant: { center: 5200, gain: 0.09, duration: 0.05 },
  },
};

const SYLLABLE_BY_DEGREE: Record<string, SolfegeSyllable> = {
  '1': 'do',
  '2': 're',
  '3': 'mi',
  '4': 'fa',
  '5': 'sol',
  '6': 'la',
  '7': 'si',
};

export function getSolfegeSyllable(noteValue: string): SolfegeSyllable {
  const parsed = parseNoteValue(noteValue);
  return parsed ? SYLLABLE_BY_DEGREE[parsed.degree] : 'do';
}
