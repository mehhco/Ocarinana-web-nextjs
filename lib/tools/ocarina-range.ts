import type { FingeringSystem, InstrumentType } from '../editor/types';
import {
  getNoteLabel,
  getNoteSortKey,
  type FingeringChecker,
} from '../scores/score-variants.ts';

/**
 * 音域检测的纯逻辑：手动音域区间 → 音符集合 → 六孔/十二孔 × C/F/G 适配结果。
 * 不依赖 DOM / 数据库，方便单测。
 */

export type RangeRegister = 'low' | 'basic' | 'high';

export interface RangeNote {
  value: string;
  hasHighDot: boolean;
  hasLowDot: boolean;
  label?: string;
}

export interface RangeNoteOption {
  id: string;
  value: string;
  hasHighDot: boolean;
  hasLowDot: boolean;
  label: string;
  registerLabel: string;
  registerKey: RangeRegister;
  sortKey: number;
}

export interface RangeFitCell {
  instrumentType: InstrumentType;
  instrumentLabel: string;
  keySignature: FingeringSystem;
  keyLabel: string;
  fits: boolean;
  missing: string[];
}

const REGISTER_DEFINITIONS: Array<{
  key: RangeRegister;
  label: string;
  hasHighDot: boolean;
  hasLowDot: boolean;
}> = [
  { key: 'low', label: '低音区', hasHighDot: false, hasLowDot: true },
  { key: 'basic', label: '中音区', hasHighDot: false, hasLowDot: false },
  { key: 'high', label: '高音区', hasHighDot: true, hasLowDot: false },
];

export const RANGE_NOTE_OPTIONS: RangeNoteOption[] = REGISTER_DEFINITIONS.flatMap(
  (register) =>
    ['1', '2', '3', '4', '5', '6', '7'].map((value) => ({
      id: `${register.key}-${value}`,
      value,
      hasHighDot: register.hasHighDot,
      hasLowDot: register.hasLowDot,
      label: getNoteLabel(value, register.hasHighDot, register.hasLowDot),
      registerLabel: register.label,
      registerKey: register.key,
      sortKey: getNoteSortKey(value, register.hasHighDot, register.hasLowDot),
    }))
);

export const RANGE_INSTRUMENTS: Array<{
  instrumentType: InstrumentType;
  instrumentLabel: string;
}> = [
  { instrumentType: '6-hole', instrumentLabel: '六孔' },
  { instrumentType: '12-hole', instrumentLabel: '十二孔' },
];

export const RANGE_KEY_SIGNATURES: FingeringSystem[] = ['C', 'F', 'G'];

export function getRangeNoteOption(id: string): RangeNoteOption | null {
  return RANGE_NOTE_OPTIONS.find((option) => option.id === id) ?? null;
}

/**
 * 手动输入最低音/最高音时，生成区间内所有自然音级（不含 #6 / b7）。
 * 端点顺序写反会自动交换。
 */
export function buildRangeNotes(lowId: string, highId: string): RangeNote[] {
  const low = getRangeNoteOption(lowId);
  const high = getRangeNoteOption(highId);

  if (!low || !high) return [];

  const minSortKey = Math.min(low.sortKey, high.sortKey);
  const maxSortKey = Math.max(low.sortKey, high.sortKey);

  return RANGE_NOTE_OPTIONS.filter(
    (option) => option.sortKey >= minSortKey && option.sortKey <= maxSortKey
  ).map((option) => ({
    value: option.value,
    hasHighDot: option.hasHighDot,
    hasLowDot: option.hasLowDot,
    label: option.label,
  }));
}

export function evaluateRangeFit(
  notes: RangeNote[],
  hasFingering: FingeringChecker
): RangeFitCell[] {
  return RANGE_INSTRUMENTS.flatMap((instrument) =>
    RANGE_KEY_SIGNATURES.map((keySignature) => {
      const missing = notes
        .filter(
          (note) =>
            !hasFingering(
              keySignature,
              note.value,
              note.hasHighDot,
              note.hasLowDot,
              instrument.instrumentType
            )
        )
        .map(
          (note) =>
            note.label ??
            getNoteLabel(note.value, note.hasHighDot, note.hasLowDot)
        );

      return {
        instrumentType: instrument.instrumentType,
        instrumentLabel: instrument.instrumentLabel,
        keySignature,
        keyLabel: `1=${keySignature}`,
        fits: missing.length === 0,
        missing,
      };
    })
  );
}

export function getRangeSummary(notes: RangeNote[]): {
  lowest: RangeNote | null;
  highest: RangeNote | null;
} {
  if (notes.length === 0) return { lowest: null, highest: null };

  const sorted = [...notes].sort(
    (left, right) =>
      getNoteSortKey(left.value, left.hasHighDot, left.hasLowDot) -
      getNoteSortKey(right.value, right.hasHighDot, right.hasLowDot)
  );

  return {
    lowest: sorted[0],
    highest: sorted[sorted.length - 1],
  };
}
