import type { Measure, ScoreElement, TupletGroup } from './types.ts';
import { getDurationBeats } from './rhythm.ts';

/** Only the two core ratios are enabled for Sprint 2. */
export const TUPLET_RATIOS = [
  { actualNotes: 3, normalNotes: 2 },
  { actualNotes: 2, normalNotes: 3 },
] as const;

function isTupletElement(element: ScoreElement | undefined): boolean {
  return element?.type === 'note' || element?.type === 'rest';
}

export function getTupletMultiplier(group: Pick<TupletGroup, 'actualNotes' | 'normalNotes'>): number {
  return group.normalNotes / group.actualNotes;
}

export function findTupletGroupAtPosition(
  groups: TupletGroup[] | undefined,
  measureIndex: number,
  elementIndex: number
): TupletGroup | null {
  return (groups ?? []).find(
    (group) =>
      group.startMeasureIndex <= measureIndex &&
      measureIndex <= group.endMeasureIndex &&
      (measureIndex !== group.startMeasureIndex || group.startNoteIndex <= elementIndex) &&
      (measureIndex !== group.endMeasureIndex || elementIndex <= group.endNoteIndex)
  ) ?? null;
}

export function getTupletMultiplierAtPosition(
  groups: TupletGroup[] | undefined,
  measureIndex: number,
  elementIndex: number
): number {
  const group = findTupletGroupAtPosition(groups, measureIndex, elementIndex);
  return group ? getTupletMultiplier(group) : 1;
}

/**
 * Canonical order and structural cleanup for draft/cloud data. Invalid or
 * overlapping groups are dropped instead of being allowed to distort playback.
 */
export function normalizeTupletGroups(
  input: unknown,
  measures: Measure[]
): TupletGroup[] {
  if (!Array.isArray(input)) return [];
  const validGroups: TupletGroup[] = [];
  const seenIds = new Set<string>();
  const usedPositions = new Set<string>();

  input.forEach((candidate) => {
    if (!candidate || typeof candidate !== 'object') return;
    const group = candidate as Partial<TupletGroup>;
    const id = typeof group.id === 'string' ? group.id.trim() : '';
    const startMeasureIndex = group.startMeasureIndex;
    const startNoteIndex = group.startNoteIndex;
    const endMeasureIndex = group.endMeasureIndex;
    const endNoteIndex = group.endNoteIndex;
    const actualNotes = group.actualNotes;
    const normalNotes = group.normalNotes;

    if (!id || seenIds.has(id)) return;
    if (
      !Number.isInteger(startMeasureIndex) ||
      !Number.isInteger(startNoteIndex) ||
      !Number.isInteger(endMeasureIndex) ||
      !Number.isInteger(endNoteIndex) ||
      !Number.isInteger(actualNotes) ||
      !Number.isInteger(normalNotes)
    ) return;
    const startMi = startMeasureIndex as number;
    const startNi = startNoteIndex as number;
    const endMi = endMeasureIndex as number;
    const endNi = endNoteIndex as number;
    const actual = actualNotes as number;
    const normal = normalNotes as number;
    if (startMi !== endMi) return;
    if (startMi < 0 || startMi >= measures.length) return;
    if (!(actual === 3 && normal === 2) && !(actual === 2 && normal === 3)) return;
    if (startNi < 0 || endNi < startNi) return;

    const measure = measures[startMi];
    if (endNi >= measure.elements.length) return;
    if (endNi - startNi + 1 !== actual) return;
    if (!measure.elements.slice(startNi, endNi + 1).every(isTupletElement)) return;

    let overlaps = false;
    for (let index = startNi; index <= endNi; index += 1) {
      if (usedPositions.has(`${startMi}:${index}`)) overlaps = true;
    }
    if (overlaps) return;

    for (let index = startNi; index <= endNi; index += 1) {
      usedPositions.add(`${startMi}:${index}`);
    }
    seenIds.add(id);
    validGroups.push({
      id,
      startMeasureIndex: startMi,
      startNoteIndex: startNi,
      endMeasureIndex: endMi,
      endNoteIndex: endNi,
      actualNotes: actual,
      normalNotes: normal,
    });
  });

  return validGroups.sort(
    (a, b) =>
      a.startMeasureIndex - b.startMeasureIndex ||
      a.startNoteIndex - b.startNoteIndex
  );
}

export function getTupletMeasureBeats(
  measure: Measure,
  groups: TupletGroup[] | undefined,
  measureIndex: number
): number {
  return measure.elements.reduce((sum, element, elementIndex) => {
    if (element.type === 'barline') return sum;
    const hasDot = 'hasAugmentationDot' in element && Boolean(element.hasAugmentationDot);
    const multiplier = getTupletMultiplierAtPosition(groups, measureIndex, elementIndex);
    return sum + getDurationBeats(element.duration, hasDot, multiplier);
  }, 0);
}

export function getTupletGroupsForMeasure(
  groups: TupletGroup[] | undefined,
  measureIndex: number
): TupletGroup[] {
  return (groups ?? []).filter(
    (group) => group.startMeasureIndex === measureIndex && group.endMeasureIndex === measureIndex
  );
}

export function reindexTupletGroupsAfterElementInsert(
  groups: TupletGroup[] | undefined,
  measureIndex: number,
  insertIndex: number,
  insertCount: number
): TupletGroup[] {
  return (groups ?? []).flatMap((group) => {
    if (group.startMeasureIndex !== measureIndex) return [group];
    if (insertIndex > group.startNoteIndex && insertIndex <= group.endNoteIndex) return [];
    if (insertIndex > group.startNoteIndex) return [group];
    return [{
      ...group,
      startNoteIndex: group.startNoteIndex + insertCount,
      endNoteIndex: group.endNoteIndex + insertCount,
    }];
  });
}

export function reindexTupletGroupsAfterElementDelete(
  groups: TupletGroup[] | undefined,
  measureIndex: number,
  deleteStartIndex: number,
  deleteCount: number
): TupletGroup[] {
  const deleteEndIndex = deleteStartIndex + deleteCount - 1;
  return (groups ?? []).flatMap((group) => {
    if (group.startMeasureIndex !== measureIndex) return [group];
    if (deleteStartIndex <= group.endNoteIndex && deleteEndIndex >= group.startNoteIndex) return [];
    if (deleteStartIndex <= group.startNoteIndex) {
      return [{
        ...group,
        startNoteIndex: group.startNoteIndex - deleteCount,
        endNoteIndex: group.endNoteIndex - deleteCount,
      }];
    }
    return [group];
  });
}

export function reindexTupletGroupsAfterMeasureDelete(
  groups: TupletGroup[] | undefined,
  deletedMeasureIndex: number
): TupletGroup[] {
  return (groups ?? []).flatMap((group) => {
    if (group.startMeasureIndex === deletedMeasureIndex) return [];
    if (group.startMeasureIndex > deletedMeasureIndex) {
      return [{
        ...group,
        startMeasureIndex: group.startMeasureIndex - 1,
        endMeasureIndex: group.endMeasureIndex - 1,
      }];
    }
    return [group];
  });
}
