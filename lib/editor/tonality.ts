import type {
  FingeringSystem,
  InstrumentType,
  KeySignature,
  Measure,
  ScoreTonalityChange,
} from './types.ts';
import {
  FINGERING_SYSTEMS,
  KEY_SIGNATURE_VALUES,
} from './types.ts';

export interface EffectiveTonality {
  keySignature: KeySignature;
  fingeringKey: FingeringSystem;
}

export interface TonalityPosition {
  measureIndex: number;
  elementIndex: number;
}

export interface TonalityHint {
  id: string;
  index: number;
  kind: 'initial' | 'change';
  keySignature: KeySignature;
  fingeringKey: FingeringSystem;
  anchorElementId: string | null;
  measureIndex: number | null;
  elementIndex: number | null;
  changeId?: string;
}

interface TonalitySettingsLike {
  keySignature?: unknown;
  fingeringKey?: unknown;
  instrumentType?: unknown;
}

interface TonalityDocumentLike {
  settings?: TonalitySettingsLike | null;
  measures?: Measure[] | null;
  keyChanges?: ScoreTonalityChange[] | null;
}

export function isKeySignature(value: unknown): value is KeySignature {
  return typeof value === 'string' && (KEY_SIGNATURE_VALUES as readonly string[]).includes(value);
}

export function isFingeringSystem(value: unknown): value is FingeringSystem {
  return typeof value === 'string' && (FINGERING_SYSTEMS as readonly string[]).includes(value);
}

export function formatKeySignatureLabel(keySignature: KeySignature | string): string {
  return `1=${keySignature.replace('#', '♯').replace('b', '♭')}`;
}

/** Editor-side hint indices use plain circled numbers: ①, ②, … */
export function formatTonalityHintBadge(index: number): string {
  if (index >= 1 && index <= 20) return String.fromCodePoint(0x245f + index);
  return `(${index})`;
}

/**
 * Resolve the fingering for the initial (document-level) settings.
 * Older documents contain no fingeringKey and therefore keep following their
 * keySignature exactly as they did before this feature existed.
 */
export function getEffectiveFingeringKey(
  settings?: TonalitySettingsLike | null,
  _instrumentType?: InstrumentType
): FingeringSystem {
  if (isFingeringSystem(settings?.fingeringKey)) return settings.fingeringKey;
  if (isFingeringSystem(settings?.keySignature)) {
    return settings.keySignature;
  }
  return 'C';
}

export function getInitialTonality(
  settings?: TonalitySettingsLike | null
): EffectiveTonality {
  return {
    keySignature: isKeySignature(settings?.keySignature) ? settings.keySignature : 'C',
    fingeringKey: getEffectiveFingeringKey(settings),
  };
}

function getDocumentInitialTonality(document: TonalityDocumentLike | null | undefined): EffectiveTonality {
  return getInitialTonality(document?.settings);
}

export function getTonalityChangePosition(
  change: ScoreTonalityChange,
  measures: Measure[] | undefined | null
): TonalityPosition | null {
  if (!Array.isArray(measures)) return null;

  const measureIndex = measures.findIndex((measure) => measure.id === change.anchor.measureId);
  if (measureIndex < 0) return null;

  const measure = measures[measureIndex];
  if (change.anchor.afterElementId) {
    const afterIndex = measure.elements.findIndex(
      (element) => element.id === change.anchor.afterElementId
    );
    if (afterIndex < 0) return null;
    return { measureIndex, elementIndex: afterIndex + 1 };
  }
  if (change.anchor.beforeElementId === null) {
    return { measureIndex, elementIndex: measure.elements.length };
  }
  const elementIndex = measure.elements.findIndex((element) => element.id === change.anchor.beforeElementId);
  if (elementIndex < 0) return null;

  return { measureIndex, elementIndex };
}

export function sortTonalityChangesByPosition(
  changes: ScoreTonalityChange[],
  measures: Measure[]
): ScoreTonalityChange[] {
  return changes
    .map((change, originalIndex) => ({
      change,
      originalIndex,
      position: getTonalityChangePosition(change, measures),
    }))
    .sort((left, right) => {
      const leftPosition = left.position ?? { measureIndex: Number.MAX_SAFE_INTEGER, elementIndex: Number.MAX_SAFE_INTEGER };
      const rightPosition = right.position ?? { measureIndex: Number.MAX_SAFE_INTEGER, elementIndex: Number.MAX_SAFE_INTEGER };
      if (leftPosition.measureIndex !== rightPosition.measureIndex) {
        return leftPosition.measureIndex - rightPosition.measureIndex;
      }
      if (leftPosition.elementIndex !== rightPosition.elementIndex) {
        return leftPosition.elementIndex - rightPosition.elementIndex;
      }
      return left.originalIndex - right.originalIndex;
    })
    .map(({ change }) => change);
}

/**
 * Defensive normalization used by the editor when loading drafts/cloud docs.
 * Unknown incoming API values are rejected by the Zod schema instead; this
 * helper only drops stale anchors so old/broken local drafts stay editable.
 */
export function normalizeTonalityChanges(
  input: unknown,
  measures: Measure[]
): ScoreTonalityChange[] {
  if (!Array.isArray(input)) return [];

  const measureById = new Map(measures.map((measure) => [measure.id, measure]));
  const seenIds = new Set<string>();
  const seenAnchors = new Set<string>();
  const normalized: ScoreTonalityChange[] = [];

  input.forEach((candidate) => {
    if (!candidate || typeof candidate !== 'object') return;

    const change = candidate as Partial<ScoreTonalityChange>;
    const id = typeof change.id === 'string' ? change.id.trim() : '';
    const anchor = change.anchor;
    const measureId = anchor && typeof anchor.measureId === 'string' ? anchor.measureId : '';
    const rawBeforeElementId = anchor && 'beforeElementId' in anchor
      ? anchor.beforeElementId
      : undefined;
    const afterElementId = anchor && typeof anchor.afterElementId === 'string' && anchor.afterElementId
      ? anchor.afterElementId
      : undefined;
    const beforeElementId = rawBeforeElementId === null
      ? null
      : typeof rawBeforeElementId === 'string'
        ? rawBeforeElementId
        : '';

    if (!id || !measureId || beforeElementId === '' || !isKeySignature(change.keySignature)) return;
    if (change.fingeringKey !== undefined && !isFingeringSystem(change.fingeringKey)) return;

    const measure = measureById.get(measureId);
    if (!measure) return;
    if (
      afterElementId
        ? !measure.elements.some((element) => element.id === afterElementId)
        : beforeElementId !== null
          && !measure.elements.some((element) => element.id === beforeElementId)
    ) return;

    const anchorKey = afterElementId
      ? `${measureId}:after:${afterElementId}`
      : `${measureId}:${beforeElementId ?? '$end'}`;
    if (seenIds.has(id) || seenAnchors.has(anchorKey)) return;

    seenIds.add(id);
    seenAnchors.add(anchorKey);
    normalized.push({
      id,
      anchor: afterElementId
        ? { measureId, beforeElementId: null, afterElementId }
        : { measureId, beforeElementId },
      keySignature: change.keySignature,
      ...(change.fingeringKey ? { fingeringKey: change.fingeringKey } : {}),
    });
  });

  return sortTonalityChangesByPosition(normalized, measures);
}

function isChangeAtOrBeforePosition(
  changePosition: TonalityPosition | null,
  measureIndex: number,
  elementIndex: number
): boolean {
  if (!changePosition) return false;
  if (changePosition.measureIndex !== measureIndex) {
    return changePosition.measureIndex < measureIndex;
  }
  return changePosition.elementIndex <= elementIndex;
}

export function resolveTonalityAtPosition(
  document: TonalityDocumentLike | null | undefined,
  measureIndex: number,
  elementIndex: number
): EffectiveTonality {
  const measures = document?.measures ?? [];
  const instrumentType = document?.settings?.instrumentType === '6-hole' ? '6-hole' : '12-hole';
  const changes = sortTonalityChangesByPosition(document?.keyChanges ?? [], measures);
  let current = getDocumentInitialTonality(document);

  for (const change of changes) {
    const position = getTonalityChangePosition(change, measures);
    if (isChangeAtOrBeforePosition(position, measureIndex, elementIndex)) {
      current = {
        keySignature: change.keySignature,
        fingeringKey: getEffectiveFingeringKey(change, instrumentType),
      };
    } else if (position) {
      break;
    }
  }

  return current;
}

export function resolveTonalityAtSelection(
  document: TonalityDocumentLike | null | undefined,
  measureIndex: number | null | undefined,
  elementIndex: number | null | undefined
): EffectiveTonality {
  const measures = document?.measures ?? [];

  if (
    typeof measureIndex === 'number' &&
    typeof elementIndex === 'number' &&
    measureIndex >= 0 &&
    measureIndex < measures.length
  ) {
    return resolveTonalityAtPosition(document, measureIndex, elementIndex);
  }

  const lastMeasureIndex = Math.max(0, measures.length - 1);
  return resolveTonalityAtPosition(
    document,
    lastMeasureIndex,
    measures[lastMeasureIndex]?.elements.length ?? 0
  );
}

/**
 * One pass over the score: useful for rendering a full canvas without
 * repeatedly scanning all changes per note.
 */
export function buildElementTonalityMap(
  document: TonalityDocumentLike | null | undefined
): Map<string, EffectiveTonality> {
  const result = new Map<string, EffectiveTonality>();
  const measures = document?.measures ?? [];
  const changes = sortTonalityChangesByPosition(document?.keyChanges ?? [], measures);
  const instrumentType = document?.settings?.instrumentType === '6-hole' ? '6-hole' : '12-hole';

  let changeCursor = 0;
  let current = getDocumentInitialTonality(document);

  measures.forEach((measure, measureIndex) => {
    measure.elements.forEach((element, elementIndex) => {
      while (changeCursor < changes.length) {
        const position = getTonalityChangePosition(changes[changeCursor], measures);
        if (!isChangeAtOrBeforePosition(position, measureIndex, elementIndex)) break;

        const change = changes[changeCursor];
        current = {
          keySignature: change.keySignature,
          fingeringKey: getEffectiveFingeringKey(change, instrumentType),
        };
        changeCursor += 1;
      }

      result.set(element.id, current);
    });
  });

  return result;
}

export function relocateTonalityChangesBeforeElementDelete(
  changes: ScoreTonalityChange[] | undefined,
  measure: Measure,
  deleteStartIndex: number,
  deleteCount: number
): ScoreTonalityChange[] {
  const deletedElementIds = new Set(
    measure.elements
      .slice(deleteStartIndex, deleteStartIndex + deleteCount)
      .map((element) => element.id)
  );
  const nextElementId = measure.elements[deleteStartIndex + deleteCount]?.id;
  const previousElementId = measure.elements[deleteStartIndex - 1]?.id;

  return (changes ?? []).flatMap((change) => {
    if (change.anchor.measureId !== measure.id) {
      return [change];
    }

    const afterDeleted = Boolean(
      change.anchor.afterElementId && deletedElementIds.has(change.anchor.afterElementId)
    );
    if (afterDeleted) {
      if (nextElementId) {
        return [{ ...change, anchor: { measureId: measure.id, beforeElementId: nextElementId } }];
      }
      if (previousElementId) {
        return [{
          ...change,
          anchor: { measureId: measure.id, beforeElementId: null, afterElementId: previousElementId },
        }];
      }
      return [];
    }

    const beforeDeleted = change.anchor.beforeElementId !== null
      && deletedElementIds.has(change.anchor.beforeElementId);
    if (!beforeDeleted) return [change];

    if (nextElementId) {
      return [{ ...change, anchor: { measureId: measure.id, beforeElementId: nextElementId } }];
    }
    return [];
  });
}

export interface TonalityInsertAnchor extends TonalityPosition {
  measureId: string;
  afterElementId: string;
}

/**
 * Where a brand-new "switch key" hint should go.
 *
 * If an element is selected, the switch starts AFTER it, so the selected
 * element itself does not change tonality and future notes inserted after it
 * follow the new switch. With no selection it is appended after the last
 * existing element. Returns null only for an empty score.
 */
export function getTonalityInsertAnchorAfterSelection(
  document: TonalityDocumentLike | null | undefined,
  selectedMeasureIndex: number | null | undefined,
  selectedElementIndex: number | null | undefined
): TonalityInsertAnchor | null {
  const measures = document?.measures ?? [];
  if (measures.length === 0) return null;

  const hasSelection =
    typeof selectedMeasureIndex === 'number' &&
    typeof selectedElementIndex === 'number' &&
    selectedMeasureIndex >= 0 &&
    selectedMeasureIndex < measures.length &&
    selectedElementIndex >= 0 &&
    selectedElementIndex < measures[selectedMeasureIndex].elements.length;

  if (hasSelection) {
    const selectedMeasure = measures[selectedMeasureIndex];
    return {
      measureId: selectedMeasure.id,
      afterElementId: selectedMeasure.elements[selectedElementIndex].id,
      measureIndex: selectedMeasureIndex,
      elementIndex: selectedElementIndex + 1,
    };
  }

  for (let measureIndex = measures.length - 1; measureIndex >= 0; measureIndex -= 1) {
    const elements = measures[measureIndex].elements;
    if (elements.length > 0) {
      return {
        measureId: measures[measureIndex].id,
        afterElementId: elements[elements.length - 1].id,
        measureIndex,
        elementIndex: elements.length,
      };
    }
  }

  return null;
}

export function hasTonalityChanges(document: TonalityDocumentLike | null | undefined): boolean {
  return (document?.keyChanges?.length ?? 0) > 0;
}

/** True when single-key/single-fingering variant generation is not safe. */
export function hasAdvancedTonality(document: TonalityDocumentLike | null | undefined): boolean {
  if (hasTonalityChanges(document)) return true;
  const settings = document?.settings;
  if (isKeySignature(settings?.keySignature)) {
    return getEffectiveFingeringKey(settings) !== settings.keySignature;
  }
  return false;
}

export function toEffectiveTonality(
  change: Pick<ScoreTonalityChange, 'keySignature' | 'fingeringKey'>
): EffectiveTonality {
  return {
    keySignature: change.keySignature,
    fingeringKey: getEffectiveFingeringKey(change),
  };
}

/**
 * Lightweight, editor-side hints using circled numbers (①, ②, …).
 *
 * Advanced scores get a marker at the beginning and at every change. Simple
 * single-tonality scores return an empty list, so ordinary scores stay clean.
 */
export function getTonalityHints(document: TonalityDocumentLike | null | undefined): TonalityHint[] {
  if (!hasAdvancedTonality(document)) return [];

  const measures = document?.measures ?? [];
  const changes = sortTonalityChangesByPosition(document?.keyChanges ?? [], measures);
  const instrumentType = document?.settings?.instrumentType === '6-hole' ? '6-hole' : '12-hole';
  const hints: TonalityHint[] = [];
  let hintIndex = 1;

  outer: for (let measureIndex = 0; measureIndex < measures.length; measureIndex += 1) {
    const elements = measures[measureIndex]?.elements ?? [];
    for (let elementIndex = 0; elementIndex < elements.length; elementIndex += 1) {
      const initial = getDocumentInitialTonality(document);
      hints.push({
        id: 'initial',
        index: hintIndex,
        kind: 'initial',
        keySignature: initial.keySignature,
        fingeringKey: initial.fingeringKey,
        anchorElementId: elements[elementIndex].id,
        measureIndex,
        elementIndex,
      });
      hintIndex += 1;
      break outer;
    }
  }

  for (const change of changes) {
    const position = getTonalityChangePosition(change, measures);
    if (!position) continue;
    const firstAffectedElement = measures[position.measureIndex]?.elements[position.elementIndex];
    hints.push({
      id: change.id,
      index: hintIndex,
      kind: 'change',
      keySignature: change.keySignature,
      fingeringKey: getEffectiveFingeringKey(change, instrumentType),
      anchorElementId: firstAffectedElement?.id ?? null,
      measureIndex: position.measureIndex,
      elementIndex: position.elementIndex,
      changeId: change.id,
    });
    hintIndex += 1;
  }

  return hints;
}
