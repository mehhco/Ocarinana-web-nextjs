/**
 * Editor data types for the score editor.
 */

export const NOTE_VALUES = [
  '1', '2', '3', '4', '5', '6', '7',
  '#1', '#2', '#3', '#4', '#5', '#6', '#7',
  'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7',
] as const;

export type NoteValue = (typeof NOTE_VALUES)[number];

/** 1–7 scale degree and an optional sharp/flat, used to parse and transpose notes. */
export type NoteDegree = '1' | '2' | '3' | '4' | '5' | '6' | '7';

export type NoteAccidental = '' | '#' | 'b';

export type Duration = '1' | '1/2' | '1/4' | '1/8' | '1/16' | '1/32';

export const KEY_SIGNATURE_VALUES = [
  'C',
  'C#',
  'D',
  'Eb',
  'E',
  'F',
  'F#',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
] as const;

export type KeySignature = (typeof KEY_SIGNATURE_VALUES)[number];

/** The fingering system is separate from the printed/notated key. */
export const FINGERING_SYSTEMS = ['C', 'F', 'G'] as const;

export type FingeringSystem = (typeof FINGERING_SYSTEMS)[number];

export type InstrumentType = '12-hole' | '6-hole';

export const TIME_SIGNATURE_VALUES = ['2/4', '3/4', '4/4', '6/8'] as const;

export type TimeSignature = (typeof TIME_SIGNATURE_VALUES)[number];

export type SkinType = 'white' | 'light-beige' | 'light-blue';

export type ElementType = 'note' | 'rest' | 'extension' | 'barline';

export type BarlineType = 'single' | 'double' | 'final' | 'repeat-start' | 'repeat-end';

export type DynamicMark = 'p' | 'mp' | 'mf' | 'f';

export type OrnamentMark = 'upper-mordent' | 'lower-mordent';

export type LyricLine = 1 | 2;

export interface Note {
  id: string;
  type: 'note';
  value: NoteValue;
  duration: Duration;
  hasHighDot?: boolean;
  hasLowDot?: boolean;
  hasAugmentationDot?: boolean;
  lyrics?: string;
}

export interface Rest {
  id: string;
  type: 'rest';
  value: '0';
  duration: Duration;
  hasAugmentationDot?: boolean;
  restGroup?: 'full' | 'half';
}

export interface Extension {
  id: string;
  type: 'extension';
  value: '-';
  duration: Duration;
}

export interface Barline {
  id: string;
  type: 'barline';
  value: '|';
  barlineType?: BarlineType;
}

export type ScoreElement = Note | Rest | Extension | Barline;

export interface Beam {
  id: string;
  startMeasureIndex: number;
  startNoteIndex: number;
  endMeasureIndex: number;
  endNoteIndex: number;
  level: number;
}

export interface Tie {
  id: string;
  startMeasureIndex: number;
  startNoteIndex: number;
  endMeasureIndex: number;
  endNoteIndex: number;
}

export interface TupletGroup {
  id: string;
  startMeasureIndex: number;
  startNoteIndex: number;
  endMeasureIndex: number;
  endNoteIndex: number;
  /** Number of written notes in the group, e.g. 3 for a triplet. */
  actualNotes: number;
  /** Number of normal notes they replace, e.g. 2 for a 3:2 triplet. */
  normalNotes: number;
}

export interface Lyric {
  measureIndex: number;
  noteIndex: number;
  line?: LyricLine;
  text: string;
}

export interface DynamicExpressionMark {
  id: string;
  measureIndex: number;
  noteIndex: number;
  type: 'dynamic';
  value: DynamicMark;
}

export interface BreathExpressionMark {
  id: string;
  measureIndex: number;
  noteIndex: number;
  type: 'breath';
  value: 'breath';
}

export interface OrnamentExpressionMark {
  id: string;
  measureIndex: number;
  noteIndex: number;
  type: 'ornament';
  value: OrnamentMark;
}

export type ExpressionMark = DynamicExpressionMark | BreathExpressionMark | OrnamentExpressionMark;

export interface Measure {
  id: string;
  elements: ScoreElement[];
}

export interface ScoreSection {
  id: string;
  label: string;
  anchor: {
    measureId: string;
    beforeElementId: string | null;
  };
}

/**
 * A tonality change starts immediately before the anchored element.
 * `beforeElementId: null` means end of the anchored measure.
 *
 * `keySignature` is the notation key (also the playback tonic), while the
 * optional `fingeringKey` selects the fingering diagrams. When `fingeringKey`
 * is omitted, the fingering follows the key, preserving the common case.
 */
export interface ScoreTonalityChange {
  id: string;
  anchor: {
    measureId: string;
    beforeElementId: string | null;
    /** If set, the change starts after this element (before the following one). */
    afterElementId?: string;
  };
  keySignature: KeySignature;
  fingeringKey?: FingeringSystem;
}

export interface ScoreDocument {
  version: string;
  scoreId: string;
  ownerUserId?: string;
  title: string;
  producer: string;
  lyricist?: string;
  composer?: string;
  additionalInfo?: string;
  measures: Measure[];
  beams?: Beam[];
  ties?: Tie[];
  tupletGroups?: TupletGroup[];
  expressions?: ExpressionMark[];
  lyrics: Lyric[];
  sections: ScoreSection[];
  playbackOrder: string[];
  keyChanges?: ScoreTonalityChange[];
  settings: ScoreSettings;
  createdAt?: string;
  updatedAt?: string;
}

export interface ScoreSettings {
  instrumentType: InstrumentType;
  keySignature: KeySignature;
  /** Effective initially: falls back to keySignature when omitted. */
  fingeringKey?: FingeringSystem;
  timeSignature: TimeSignature;
  tempo: number;
  showTempo: boolean;
  skin: SkinType;
  showLyrics: boolean;
  showFingering: boolean;
}

export interface EditorState {
  document: ScoreDocument;
  selectedMeasureIndex: number | null;
  selectedNoteIndex: number | null;
  isDirty: boolean;
  isExporting: boolean;
  isSaving: boolean;
  isBeamMode: boolean;
  beamStartPosition: { measureIndex: number; noteIndex: number } | null;
}

export interface HistoryState {
  document: ScoreDocument;
  selectedMeasureIndex: number | null;
  selectedNoteIndex: number | null;
}

export interface History {
  states: HistoryState[];
  currentIndex: number;
  maxSize: number;
}

export type FingeringKey = NoteValue | `${NoteValue}-high` | `${NoteValue}-low`;

export type FingeringMap = Record<InstrumentType, Partial<Record<FingeringSystem, Partial<Record<FingeringKey, string>>>>>;

export interface RenderOptions {
  container: HTMLElement;
  measures: Measure[];
  lyrics: Lyric[];
  settings: ScoreSettings;
  selectedMeasureIndex: number | null;
  selectedNoteIndex: number | null;
}

export interface MeasureRenderInfo {
  index: number;
  measure: Measure;
  isVisible: boolean;
  top: number;
  height: number;
}
