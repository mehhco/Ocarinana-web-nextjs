import type { NoteAccidental, NoteDegree, NoteValue } from './types.ts';

const DEGREE_SEMITONES: Record<NoteDegree, number> = {
  '1': 0,
  '2': 2,
  '3': 4,
  '4': 5,
  '5': 7,
  '6': 9,
  '7': 11,
};

const DEGREE_NAMES: Record<NoteDegree, string> = {
  '1': 'do',
  '2': 're',
  '3': 'mi',
  '4': 'fa',
  '5': 'sol',
  '6': 'la',
  '7': 'si',
};

export function parseNoteValue(value: string): {
  degree: NoteDegree;
  accidental: NoteAccidental;
} | null {
  const match = /^([#b]?)([1-7])$/.exec(value);
  if (!match) return null;
  return {
    degree: match[2] as NoteDegree,
    accidental: match[1] as NoteAccidental,
  };
}

/** Semitones above the active tonic (major-scale degrees by default). */
export function getNoteSemitones(value: string): number {
  const parsed = parseNoteValue(value);
  if (!parsed) return 0;
  const accidentalOffset = parsed.accidental === '#' ? 1 : parsed.accidental === 'b' ? -1 : 0;
  return DEGREE_SEMITONES[parsed.degree] + accidentalOffset;
}

export function isAccidentalNote(value: string): boolean {
  return value.startsWith('#') || value.startsWith('b');
}

export function formatNoteValue(value: string): string {
  return value.replace('#', '♯').replace('b', '♭');
}

export function getNoteSolfegeName(value: string): string {
  const parsed = parseNoteValue(value);
  if (!parsed) return value;
  const prefix = parsed.accidental === '#' ? '升' : parsed.accidental === 'b' ? '降' : '';
  return `${prefix}${prefix ? ' ' : ''}${DEGREE_NAMES[parsed.degree]}`;
}

export function getNoteLabel(value: string, hasHighDot = false, hasLowDot = false): string {
  const label = formatNoteValue(value);
  if (hasHighDot) return `高音${label}`;
  if (hasLowDot) return `低音${label}`;
  return label;
}

/** Sort key across registers; accidentals sit just below/above their natural degree. */
export function getNoteSortKey(
  value: string,
  hasHighDot = false,
  hasLowDot = false
): number {
  const parsed = parseNoteValue(value);
  const octaveBase = hasHighDot ? 20 : hasLowDot ? 0 : 10;
  const degree = parsed ? Number(parsed.degree) : 0;
  const accidentalOffset = parsed?.accidental === 'b' ? -0.5 : parsed?.accidental === '#' ? 0.5 : 0;
  return octaveBase + degree + accidentalOffset;
}

export function isNoteValue(value: unknown): value is NoteValue {
  return typeof value === 'string' && /^[#b]?[1-7]$/.test(value);
}
