import type {
  DynamicMark,
  KeySignature,
  OrnamentMark,
  ScoreDocument,
  ScoreElement,
  ScoreSection,
} from '../editor/types';
import {
  buildElementTonalityMap,
  getInitialTonality,
  type EffectiveTonality,
} from '../editor/tonality.ts';
import { getNoteSemitones, parseNoteValue } from '../editor/note-values.ts';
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
  /** 当前生效的力度记号 */
  dynamic?: DynamicMark;
  /** 本音结束后需要留出短暂换气 */
  breathAfter?: boolean;
  /** 波音方向及装饰邻音，供音频调度使用 */
  ornament?: OrnamentMark;
  ornamentNeighborMidi?: number;
  ornamentNeighborValue?: string;
  /** 圆滑线内的相邻音之间保持连奏，不重新起音、不留音间空隙 */
  legatoFromPrevious?: boolean;
  legatoToNext?: boolean;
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

function expandRepeatBarlines(flat: FlatElement[]): FlatElement[] {
  const repeatEndByStart = new Map<number, number>();
  const repeatStarts: number[] = [];

  flat.forEach((item, index) => {
    const element = item.element;
    if (element.type !== 'barline') return;

    if (element.barlineType === 'repeat-start') {
      repeatStarts.push(index);
    } else if (element.barlineType === 'repeat-end') {
      const start = repeatStarts.pop() ?? 0;
      if (!repeatEndByStart.has(start)) {
        repeatEndByStart.set(start, index);
      }
    }
  });

  if (repeatEndByStart.size === 0) return flat;

  const expanded: FlatElement[] = [];
  let index = 0;

  while (index < flat.length) {
    const repeatEnd = repeatEndByStart.get(index);

    if (repeatEnd !== undefined && repeatEnd > index) {
      const range = flat.slice(index, repeatEnd + 1);
      expanded.push(...range, ...range);
      index = repeatEnd + 1;
      continue;
    }

    expanded.push(flat[index]);
    index += 1;
  }

  return expanded;
}

function getOrderedElements(
  measures: ScoreDocument['measures'],
  flat: FlatElement[],
  sections: ScoreSection[],
  playbackOrder: string[]
): FlatElement[] {
  if (flat.length === 0) return [];

  const hasPlayableSections = sections.length > 0 && playbackOrder.length > 0;

  if (!hasPlayableSections) return expandRepeatBarlines(flat);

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

  if (positionedSections.length === 0) return expandRepeatBarlines(flat);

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

  return ordered.length > 0 ? ordered : expandRepeatBarlines(flat);
}

function getFlatElementKey(measureIndex: number, elementIndex: number): string {
  return `${measureIndex}:${elementIndex}`;
}

interface PlaybackExpressionInfo {
  dynamic?: DynamicMark;
  breath?: boolean;
  ornament?: OrnamentMark;
}

function addPlaybackConnection(
  connections: Map<string, Set<string>>,
  fromKey: string,
  toKey: string
) {
  const ends = connections.get(fromKey) ?? new Set<string>();
  ends.add(toKey);
  connections.set(fromKey, ends);
}

function getExpressionsByPosition(
  document: Partial<ScoreDocument> | null | undefined
): Map<string, PlaybackExpressionInfo> {
  const expressionsByPosition = new Map<string, PlaybackExpressionInfo>();
  const expressions = Array.isArray(document?.expressions) ? document.expressions : [];

  expressions.forEach((expression) => {
    if (!expression) return;

    const key = getFlatElementKey(expression.measureIndex, expression.noteIndex);
    const current = expressionsByPosition.get(key) ?? {};

    if (expression.type === 'dynamic') {
      current.dynamic = expression.value;
    } else if (expression.type === 'breath') {
      current.breath = true;
    } else if (expression.type === 'ornament') {
      current.ornament = expression.value;
    }

    expressionsByPosition.set(key, current);
  });

  return expressionsByPosition;
}

function getEffectiveDynamics(
  flat: FlatElement[],
  expressionsByPosition: Map<string, PlaybackExpressionInfo>
): Map<string, DynamicMark> {
  const dynamicsByPosition = new Map<string, DynamicMark>();
  let currentDynamic: DynamicMark | undefined;

  flat.forEach((item) => {
    const key = getFlatElementKey(item.measureIndex, item.elementIndex);
    const dynamic = expressionsByPosition.get(key)?.dynamic;

    if (dynamic) currentDynamic = dynamic;
    if (currentDynamic) dynamicsByPosition.set(key, currentDynamic);
  });

  return dynamicsByPosition;
}

function getOrnamentNeighbor(
  value: string,
  ornament: OrnamentMark
): { value: string; midiOffset: number } | null {
  const parsed = parseNoteValue(value);
  if (!parsed) return null;

  const degree = Number(parsed.degree);
  const isUpper = ornament === 'upper-mordent';
  const neighborDegree = isUpper
    ? degree === 7 ? 1 : degree + 1
    : degree === 1 ? 7 : degree - 1;
  const neighborValue = String(neighborDegree);
  const octaveJump = isUpper ? (degree === 7 ? 12 : 0) : degree === 1 ? -12 : 0;

  return {
    value: neighborValue,
    midiOffset: getNoteSemitones(neighborValue) - getNoteSemitones(value) + octaveJump,
  };
}

interface PlaybackTieAnalysis {
  tieContinuations: Map<string, Set<string>>;
  slurConnections: Map<string, Set<string>>;
}

/**
 * 同音延音线（Tie）只适用于弧线内恰好两个音高相同的音符，且中间只有延长线/小节线。
 * 不同音高或多个音组成的弧线属于圆滑线，不合并时值，只记录相邻音之间的连奏关系。
 */
function getTieAndSlurMaps(
  document: Partial<ScoreDocument> | null | undefined,
  flat: FlatElement[],
  tonalityByElement: Map<string, EffectiveTonality>,
  initialTonality: EffectiveTonality
): PlaybackTieAnalysis {
  const tieContinuations = new Map<string, Set<string>>();
  const slurConnections = new Map<string, Set<string>>();
  const ties = Array.isArray(document?.ties) ? document.ties : [];

  if (ties.length === 0) return { tieContinuations, slurConnections };

  const flatIndexByKey = new Map<string, number>();
  flat.forEach((item, index) => {
    flatIndexByKey.set(getFlatElementKey(item.measureIndex, item.elementIndex), index);
  });

  const midiByFlatIndex = new Map<number, number>();
  const getFlatNoteMidi = (index: number): number | undefined => {
    const cached = midiByFlatIndex.get(index);
    if (cached !== undefined) return cached;

    const item = flat[index];
    if (item?.element.type !== 'note') return undefined;

    const tone = tonalityByElement.get(item.element.id) ?? initialTonality;
    const midi = getNoteMidi(
      typeof item.element.value === 'string' ? item.element.value : '1',
      Boolean(item.element.hasHighDot),
      Boolean(item.element.hasLowDot),
      tone.keySignature
    );

    midiByFlatIndex.set(index, midi);
    return midi;
  };

  ties.forEach((tie) => {
    if (!tie) return;

    const startIndex = flatIndexByKey.get(
      getFlatElementKey(tie.startMeasureIndex, tie.startNoteIndex)
    );
    const endIndex = flatIndexByKey.get(
      getFlatElementKey(tie.endMeasureIndex, tie.endNoteIndex)
    );

    if (startIndex === undefined || endIndex === undefined || startIndex >= endIndex) {
      return;
    }

    const startMidi = getFlatNoteMidi(startIndex);
    const endMidi = getFlatNoteMidi(endIndex);
    if (startMidi === undefined || endMidi === undefined) return;

    const innerNoteIndexes: number[] = [];
    let hasOnlyExtensionsOrBarlines = true;
    for (let index = startIndex + 1; index < endIndex; index += 1) {
      const type = flat[index]?.element.type;
      if (type === 'note') {
        innerNoteIndexes.push(index);
        hasOnlyExtensionsOrBarlines = false;
      } else if (type === 'rest') {
        hasOnlyExtensionsOrBarlines = false;
      }
    }

    const startKey = getFlatElementKey(tie.startMeasureIndex, tie.startNoteIndex);
    const endKey = getFlatElementKey(tie.endMeasureIndex, tie.endNoteIndex);

    if (startMidi === endMidi && hasOnlyExtensionsOrBarlines) {
      addPlaybackConnection(tieContinuations, startKey, endKey);
      return;
    }

    const noteIndexes = [startIndex, ...innerNoteIndexes, endIndex];

    for (let index = 0; index < noteIndexes.length - 1; index += 1) {
      const fromIndex = noteIndexes[index];
      const toIndex = noteIndexes[index + 1];
      const fromMidi = getFlatNoteMidi(fromIndex);
      const toMidi = getFlatNoteMidi(toIndex);

      // 同音之间不套用连奏：同音双音连线已按延音线处理，多音同音弧线仍逐个起音。
      if (fromMidi === undefined || toMidi === undefined || fromMidi === toMidi) continue;

      let crossesRest = false;
      for (let inner = fromIndex + 1; inner < toIndex; inner += 1) {
        if (flat[inner]?.element.type === 'rest') {
          crossesRest = true;
          break;
        }
      }
      if (crossesRest) continue;

      addPlaybackConnection(
        slurConnections,
        getFlatElementKey(flat[fromIndex].measureIndex, flat[fromIndex].elementIndex),
        getFlatElementKey(flat[toIndex].measureIndex, flat[toIndex].elementIndex)
      );
    }
  });

  return { tieContinuations, slurConnections };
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
  const expressionsByPosition = getExpressionsByPosition(document);
  const dynamicsByPosition = getEffectiveDynamics(flat, expressionsByPosition);
  const { tieContinuations, slurConnections } = getTieAndSlurMaps(
    document,
    flat,
    tonalityByElement,
    initialTonality
  );

  const steps: PlaybackStep[] = [];
  const cursorSteps: PlaybackCursorStep[] = [];
  let beat = 0;
  let previousFlat: FlatElement | null = null;
  // 例如“6 - 6 6”：延长线后的第一个 6 并入前一个音继续延长，再下一个 6 才重新起音。
  // 小节线不占时值，不打断这次续接；休止符或不同音高会结束续接。
  let awaitingSameNoteContinuation = false;
  let previousSoundingKey: string | null = null;

  orderedElements.forEach((item) => {
    const element = item.element;

    if (!element || element.type === 'barline') {
      previousFlat = item;
      return;
    }

    const currentElementKey = getFlatElementKey(item.measureIndex, item.elementIndex);
    const expression = expressionsByPosition.get(currentElementKey);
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
        if (expression?.breath) previousStep.breathAfter = true;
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
      previousSoundingKey = null;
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
      const currentSoundingKey = getFlatElementKey(item.measureIndex, item.elementIndex);
      const continuesByTie =
        previousSoundingKey !== null &&
        tieContinuations.get(previousSoundingKey)?.has(currentSoundingKey) === true;
      const continuesPreviousNote =
        previousStep?.type === 'note' &&
        previousStep.midi === midi &&
        (awaitingSameNoteContinuation || continuesByTie);

      cursorSteps.push({
        measureIndex: item.measureIndex,
        elementIndex: item.elementIndex,
        type: 'note',
        value,
        startBeat: beat,
        durationBeat,
      });

      const dynamic = dynamicsByPosition.get(currentSoundingKey);
      const canLegatoFromPrevious =
        !continuesPreviousNote &&
        previousStep?.type === 'note' &&
        previousSoundingKey !== null &&
        slurConnections.get(previousSoundingKey)?.has(currentSoundingKey) === true &&
        !previousStep.breathAfter;

      if (continuesPreviousNote) {
        previousStep.durationBeat += durationBeat;
        if (expression?.breath) previousStep.breathAfter = true;
      } else {
        const ornamentNeighbor = expression?.ornament
          ? getOrnamentNeighbor(value, expression.ornament)
          : null;

        if (canLegatoFromPrevious && previousStep?.type === 'note') {
          previousStep.legatoToNext = true;
        }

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
          ...(dynamic ? { dynamic } : {}),
          ...(expression?.breath ? { breathAfter: true } : {}),
          ...(expression?.ornament && ornamentNeighbor
            ? {
                ornament: expression.ornament,
                ornamentNeighborMidi: midi + ornamentNeighbor.midiOffset,
                ornamentNeighborValue: ornamentNeighbor.value,
              }
            : {}),
          ...(canLegatoFromPrevious ? { legatoFromPrevious: true } : {}),
        });
      }

      awaitingSameNoteContinuation = false;
      previousSoundingKey = currentSoundingKey;
      beat += durationBeat;
      previousFlat = item;
    }
  });

  return { steps, cursorSteps, totalBeats: beat, tempo };
}
