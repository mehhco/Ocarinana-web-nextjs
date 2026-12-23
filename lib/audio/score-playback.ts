import type {
  KeySignature,
  ScoreDocument,
  ScoreElement,
  ScoreSection,
} from '../editor/types';
import { buildElementTonalityMap, getInitialTonality } from '../editor/tonality.ts';
import { getNoteSemitones } from '../editor/note-values.ts';
import { getDurationBeats } from '../editor/rhythm.ts';
import { getTupletMultiplierAtPosition } from '../editor/tuplets.ts';
export { getDurationBeats };

/**
 * 曲谱播放的纯逻辑：音高换算、时值换算、按段落/播放顺序展开时间线。
 *
 * 不依赖 DOM / Web Audio，方便单测；实际发声在 ocarina-audio.ts。
 */

export type PlaybackStepType = 'note' | 'rest';

export interface PlaybackStep {
  measureIndex: number;
  elementIndex: number;
  type: PlaybackStepType;
  value?: string;
  hasHighDot?: boolean;
  hasLowDot?: boolean;
  midi?: number;
  frequency?: number;
  startBeat: number;
  durationBeat: number;
}

export interface PlaybackCursorStep {
  measureIndex: number;
  elementIndex: number;
  type: PlaybackStepType;
  value?: string;
  startBeat: number;
  durationBeat: number;
}

export interface ScorePlaybackTimeline {
  steps: PlaybackStep[];
  /** 每个谱面音符/休止符的高亮切换点；被并入延长的同音也会保留自己的切换点 */
  cursorSteps: PlaybackCursorStep[];
  totalBeats: number;
  tempo: number;
}

export type FingeringRegister = 'low' | 'basic' | 'high';

const TONIC_PITCH_CLASS: Record<KeySignature, number> = {
  C: 0,
  'C#': 1,
  D: 2,
  Eb: 3,
  E: 4,
  F: 5,
  'F#': 6,
  G: 7,
  Ab: 8,
  A: 9,
  Bb: 10,
  B: 11,
};

/**
 * 中音区 1 的八度。
 * 1=C 时中音 1 = C5；1=F 时 = F5；1=G 时 = G5。
 * 与 12 孔中音 C 陶笛的实际音域（A4–F6 左右）对得上。
 */
const MIDDLE_REGISTER_OCTAVE = 5;

interface FlatElement {
  measureIndex: number;
  elementIndex: number;
  element: ScoreElement;
}

export function normalizeTempo(value: unknown): number {
  const numeric = typeof value === 'number' && Number.isFinite(value) ? value : 120;
  return Math.min(300, Math.max(40, Math.round(numeric)));
}

function getTonicMidi(keySignature: KeySignature): number {
  return 12 * (MIDDLE_REGISTER_OCTAVE + 1) + TONIC_PITCH_CLASS[keySignature];
}

export function getNoteMidi(
  value: string,
  hasHighDot: boolean,
  hasLowDot: boolean,
  keySignature: KeySignature
): number {
  const semitone = getNoteSemitones(value);
  const octaveOffset = hasHighDot ? 12 : hasLowDot ? -12 : 0;

  return getTonicMidi(keySignature) + semitone + octaveOffset;
}

export function getMidiFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function getNoteFrequency(
  value: string,
  hasHighDot: boolean,
  hasLowDot: boolean,
  keySignature: KeySignature
): number {
  return getMidiFrequency(
    getNoteMidi(value, hasHighDot, hasLowDot, keySignature)
  );
}

export function getFingeringNoteMidi(
  degree: string,
  register: FingeringRegister,
  keySignature: KeySignature
): number {
  const semitone = getNoteSemitones(degree);
  const octaveOffset = register === 'high' ? 12 : register === 'low' ? -12 : 0;

  return getTonicMidi(keySignature) + semitone + octaveOffset;
}

export function getFingeringNoteFrequency(
  degree: string,
  register: FingeringRegister,
  keySignature: KeySignature
): number {
  return getMidiFrequency(getFingeringNoteMidi(degree, register, keySignature));
}

function getSectionStartIndex(
  section: ScoreSection,
  measures: ScoreDocument['measures'],
  measureStartIndexes: Map<number, number>,
  measureIndexById: Map<string, number>
): number | null {
  const measureId = section?.anchor?.measureId;

  if (typeof measureId !== 'string') return null;

  const measureIndex = measureIndexById.get(measureId);

  if (measureIndex === undefined) return null;

  const measure = measures[measureIndex];
  const elements = Array.isArray(measure?.elements) ? measure.elements : [];
  const beforeElementId = section.anchor.beforeElementId;
  const elementIndex =
    beforeElementId === null
      ? elements.length
      : elements.findIndex((element) => element?.id === beforeElementId);
  const safeElementIndex = elementIndex < 0 ? elements.length : elementIndex;

  return (measureStartIndexes.get(measureIndex) ?? 0) + safeElementIndex;
}

function getOrderedElements(
  measures: ScoreDocument['measures'],
  flat: FlatElement[],
  sections: ScoreSection[],
  playbackOrder: string[]
): FlatElement[] {
  if (flat.length === 0) return [];

  const hasPlayableSections = sections.length > 0 && playbackOrder.length > 0;

  if (!hasPlayableSections) return flat;

  const measureStartIndexes = new Map<number, number>();
  let offset = 0;

  measures.forEach((measure, measureIndex) => {
    measureStartIndexes.set(measureIndex, offset);
    offset += Array.isArray(measure?.elements) ? measure.elements.length : 0;
  });

  const measureIndexById = new Map<string, number>();

  measures.forEach((measure, measureIndex) => {
    if (measure && typeof measure.id === 'string') {
      measureIndexById.set(measure.id, measureIndex);
    }
  });

  const positionedSections = sections
    .map((section, originalIndex) => ({
      id: section?.id,
      originalIndex,
      start: section ? getSectionStartIndex(section, measures, measureStartIndexes, measureIndexById) : null,
    }))
    .filter(
      (entry): entry is { id: string; originalIndex: number; start: number } =>
        typeof entry.id === 'string' && entry.id.length > 0 && entry.start !== null
    )
    .sort((left, right) => left.start - right.start || left.originalIndex - right.originalIndex);

  if (positionedSections.length === 0) return flat;

  const ranges = new Map<string, { start: number; end: number }>();

  positionedSections.forEach((entry, index) => {
    const nextStart = positionedSections[index + 1]?.start ?? flat.length;
    ranges.set(entry.id, { start: entry.start, end: Math.max(entry.start, nextStart) });
  });

  const ordered: FlatElement[] = [];

  playbackOrder.forEach((sectionId) => {
    const range = ranges.get(sectionId);

    if (!range) return;

    ordered.push(...flat.slice(range.start, range.end));
  });

  return ordered.length > 0 ? ordered : flat;
}

export function buildScorePlaybackTimeline(
  document: Partial<ScoreDocument> | null | undefined
): ScorePlaybackTimeline {
  const measures = Array.isArray(document?.measures)
    ? (document.measures as ScoreDocument['measures'])
    : [];
  const tonalityByElement = buildElementTonalityMap(document);
  const initialTonality = getInitialTonality(document?.settings);
  const tempo = normalizeTempo(document?.settings?.tempo);
  const flat: FlatElement[] = [];

  measures.forEach((measure, measureIndex) => {
    const elements = Array.isArray(measure?.elements) ? measure.elements : [];

    elements.forEach((element, elementIndex) => {
      if (element) {
        flat.push({ measureIndex, elementIndex, element });
      }
    });
  });

  const sections = Array.isArray(document?.sections)
    ? (document.sections as ScoreSection[])
    : [];
  const playbackOrder = Array.isArray(document?.playbackOrder)
    ? document.playbackOrder.filter((id): id is string => typeof id === 'string')
    : [];
  const orderedElements = getOrderedElements(measures, flat, sections, playbackOrder);

  const steps: PlaybackStep[] = [];
  const cursorSteps: PlaybackCursorStep[] = [];
  let beat = 0;
  let previousFlat: FlatElement | null = null;
  // 例如“6 - 6 6”：延长线后的第一个 6 并入前一个音继续延长，再下一个 6 才重新起音。
  // 小节线不占时值，不打断这次续接；休止符或不同音高会结束续接。
  let awaitingSameNoteContinuation = false;

  orderedElements.forEach((item) => {
    const element = item.element;

    if (!element || element.type === 'barline') {
      previousFlat = item;
      return;
    }

    const durationBeat = getDurationBeats(
      element.duration,
      Boolean((element as { hasAugmentationDot?: boolean }).hasAugmentationDot),
      getTupletMultiplierAtPosition(document?.tupletGroups, item.measureIndex, item.elementIndex)
    );

    if (element.type === 'extension') {
      const previousStep = steps[steps.length - 1];
      const previousCursorStep = cursorSteps[cursorSteps.length - 1];
      const isContiguous =
        previousFlat !== null &&
        previousFlat.measureIndex === item.measureIndex &&
        previousFlat.elementIndex === item.elementIndex - 1;

      if (previousStep?.type === 'note' && isContiguous) {
        previousStep.durationBeat += durationBeat;
        if (previousCursorStep?.type === 'note') {
          previousCursorStep.durationBeat += durationBeat;
        }
        awaitingSameNoteContinuation = true;
      } else {
        awaitingSameNoteContinuation = false;
      }

      beat += durationBeat;
      previousFlat = item;
      return;
    }

    if (element.type === 'rest') {
      awaitingSameNoteContinuation = false;
      steps.push({
        measureIndex: item.measureIndex,
        elementIndex: item.elementIndex,
        type: 'rest',
        startBeat: beat,
        durationBeat,
      });
      cursorSteps.push({
        measureIndex: item.measureIndex,
        elementIndex: item.elementIndex,
        type: 'rest',
        startBeat: beat,
        durationBeat,
      });
      beat += durationBeat;
      previousFlat = item;
      return;
    }

    if (element.type === 'note') {
      const hasHighDot = Boolean(element.hasHighDot);
      const hasLowDot = Boolean(element.hasLowDot);
      const value = typeof element.value === 'string' ? element.value : '1';
      const tone = tonalityByElement.get(element.id) ?? initialTonality;
      const midi = getNoteMidi(value, hasHighDot, hasLowDot, tone.keySignature);
      const previousStep = steps[steps.length - 1];
      const continuesPreviousNote =
        awaitingSameNoteContinuation &&
        previousStep?.type === 'note' &&
        previousStep.midi === midi;

      cursorSteps.push({
        measureIndex: item.measureIndex,
        elementIndex: item.elementIndex,
        type: 'note',
        value,
        startBeat: beat,
        durationBeat,
      });

      if (continuesPreviousNote) {
        previousStep.durationBeat += durationBeat;
      } else {
        steps.push({
          measureIndex: item.measureIndex,
          elementIndex: item.elementIndex,
          type: 'note',
          value,
          hasHighDot,
          hasLowDot,
          midi,
          frequency: getMidiFrequency(midi),
          startBeat: beat,
          durationBeat,
        });
      }

      awaitingSameNoteContinuation = false;
      beat += durationBeat;
      previousFlat = item;
    }
  });

  return { steps, cursorSteps, totalBeats: beat, tempo };
}
