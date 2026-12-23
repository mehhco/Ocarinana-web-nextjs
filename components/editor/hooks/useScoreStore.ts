/**
 * 乐谱编辑器状态管理
 * 使用 Zustand + Immer 实现
 * 
 * 功能：
 * - 文档状态管理
 * - 历史记录（撤销/重做）
 * - 选中状态管理
 * - 连音线工具状态
 */

'use client';

import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { nanoid } from 'nanoid';
import type { 
  ScoreDocument, 
  ScoreSettings, 
  Note, 
  Rest, 
  Measure,
  Tie,
  Beam,
  TupletGroup,
  Lyric,
  LyricLine,
  BarlineType,
  DynamicMark,
  OrnamentMark,
  Duration,
  NoteValue,
  ScoreTonalityChange,
  History,
  HistoryState,
  ScoreElement
} from '@/lib/editor/types';
import { DEFAULT_PRODUCER, DEFAULT_SETTINGS, DEFAULT_TITLE, HISTORY_CONFIG } from '../lib/constants';
import {
  getNextSectionLabel,
  normalizeSectionData,
  normalizeSectionLabel,
  preserveAnchoredElementId,
  relocateSectionsBeforeElementDelete,
} from '@/lib/editor/sections';
import {
  getEffectiveFingeringKey,
  getTonalityChangePosition,
  getTonalityInsertAnchorAfterSelection,
  isFingeringSystem,
  normalizeTonalityChanges,
  relocateTonalityChangesBeforeElementDelete,
  resolveTonalityAtPosition,
} from '@/lib/editor/tonality';
import {
  findTupletGroupAtPosition,
  normalizeTupletGroups,
  reindexTupletGroupsAfterElementDelete,
  reindexTupletGroupsAfterElementInsert,
  reindexTupletGroupsAfterMeasureDelete,
} from '@/lib/editor/tuplets';

// ============ 状态接口 ============
interface ScoreStoreState {
  // 文档状态
  document: ScoreDocument;
  
  // 选中状态
  selectedMeasureIndex: number | null;
  selectedNoteIndex: number | null;
  
  // UI 状态
  isDirty: boolean;
  isExporting: boolean;
  isSaving: boolean;
  isInsertMode: boolean;
  activeLyricLine: LyricLine;
  
  // 连音线工具状态
  isTieMode: boolean;
  tieStartPosition: { measureIndex: number; noteIndex: number } | null;
  
  // 时值线连接工具状态
  isBeamMode: boolean;
  beamStartPosition: { measureIndex: number; noteIndex: number } | null;
  
  // 历史记录
  history: History;
  canUndo: boolean;
  canRedo: boolean;
}

interface ScoreStoreActions {
  // 初始化
  initialize: (doc?: Partial<ScoreDocument>) => void;
  setDocument: (doc: ScoreDocument) => void;
  setCloudScoreId: (scoreId: string) => void;
  
  // 文档元数据
  updateTitle: (title: string) => void;
  updateScoreInfo: (info: Partial<Pick<ScoreDocument, 'producer' | 'lyricist' | 'composer' | 'additionalInfo'>>) => void;
  updateSettings: (settings: Partial<ScoreSettings>) => void;

  // 段落结构与演奏顺序
  addSectionAtSelection: () => void;
  renameSection: (sectionId: string, label: string) => void;
  deleteSection: (sectionId: string) => void;
  appendPlaybackSection: (sectionId: string) => void;
  movePlaybackOrderItem: (index: number, direction: -1 | 1) => void;
  duplicatePlaybackOrderItem: (index: number) => void;
  removePlaybackOrderItem: (index: number) => void;
  clearPlaybackOrder: () => void;

  // 分段调号与指法
  addTonalityChangeAfterCursor: () => string | null;
  updateTonalityChange: (
    changeId: string,
    patch: Partial<Pick<ScoreTonalityChange, 'keySignature' | 'fingeringKey'>>
  ) => void;
  deleteTonalityChange: (changeId: string) => void;
  
  // 音符操作
  addNote: (noteValue: NoteValue, duration?: Duration, options?: { hasHighDot?: boolean; hasLowDot?: boolean }) => void;
  addRest: (duration: Duration) => void;
  replaceSelectedNote: (noteValue: NoteValue) => void;
  updateNoteDuration: (duration: Duration) => void;
  toggleHighDot: () => void;
  toggleLowDot: () => void;
  toggleAugmentationDot: () => void;
  addExtension: () => void;
  addBarline: (type?: BarlineType) => void;
  deleteSelectedElement: () => void;
  
  // 小节操作
  addMeasure: () => void;
  deleteMeasure: (index: number) => void;
  
  // 选择操作
  toggleInsertMode: () => void;
  selectElement: (measureIndex: number, noteIndex: number) => void;
  selectNextElement: () => void;
  selectPrevElement: () => void;
  clearSelection: () => void;
  
  // 连音线操作
  toggleTieMode: () => void;
  startTie: (measureIndex: number, noteIndex: number) => void;
  endTie: (measureIndex: number, noteIndex: number) => void;
  deleteTie: (tieId: string) => void;
  cancelTieMode: () => void;
  
  // 时值线连接操作
  toggleBeamMode: () => void;
  startBeam: (measureIndex: number, noteIndex: number) => void;
  endBeam: (measureIndex: number, noteIndex: number) => void;
  deleteBeam: (beamId: string) => void;
  cancelBeamMode: () => void;

  // 三连音 / 连音组
  toggleTupletAtSelection: (actualNotes?: 2 | 3) => 'added' | 'removed' | 'invalid';
  removeTupletGroup: (groupId: string) => void;
  
  // 歌词操作
  updateLyrics: (measureIndex: number, noteIndex: number, text: string, line?: LyricLine) => void;
  updateLyricsBatch: (entries: Lyric[]) => void;
  clearAllLyrics: () => void;
  setActiveLyricLine: (line: LyricLine) => void;

  toggleExpression: (value: DynamicMark) => void;
  toggleBreathMark: () => void;
  toggleOrnamentMark: (value: OrnamentMark) => void;
  deleteExpression: (expressionId: string) => void;
  
  // 历史记录
  undo: () => void;
  redo: () => void;
  
  // 导出
  setExporting: (exporting: boolean) => void;
  setSaving: (saving: boolean) => void;
  markAsSaved: () => void;
  
  // 获取当前状态快照
  getDocumentSnapshot: () => ScoreDocument;
}

type ScoreStore = ScoreStoreState & ScoreStoreActions;

// ============ 辅助函数 ============

function doTieRangesConflict(left: Tie, right: Tie): boolean {
  if (
    left.startMeasureIndex !== right.startMeasureIndex ||
    left.endMeasureIndex !== right.endMeasureIndex ||
    left.startMeasureIndex !== left.endMeasureIndex ||
    right.startMeasureIndex !== right.endMeasureIndex
  ) {
    return false;
  }

  return (
    left.startNoteIndex < right.endNoteIndex &&
    right.startNoteIndex < left.endNoteIndex
  );
}

/**
 * 生成稳定ID（用于SSR和客户端一致性）
 */
let idCounter = 0;
function generateStableId(): string {
  idCounter += 1;
  return `id-${idCounter}`;
}

function normalizeLyricLine(line?: LyricLine): LyricLine {
  return line === 2 ? 2 : 1;
}

function createLyricPositionKey(measureIndex: number, noteIndex: number, line?: LyricLine): string {
  return `${measureIndex}:${noteIndex}:${normalizeLyricLine(line)}`;
}

function normalizeLyrics(lyrics: Lyric[] | undefined): Lyric[] {
  return (lyrics || []).map((lyric) => ({
    measureIndex: lyric.measureIndex,
    noteIndex: lyric.noteIndex,
    line: normalizeLyricLine(lyric.line),
    text: lyric.text,
  }));
}

/**
 * 创建初始文档（使用稳定ID避免hydration错误）
 */
function createInitialDocument(override?: Partial<ScoreDocument>): ScoreDocument {
  const measures = override?.measures?.map(m => ({
    id: m.id || generateStableId(),
    elements: (m.elements || []).map(e => ({
      ...e,
      id: e.id || generateStableId()
    }))
  })) || [{ id: 'measure-1', elements: [] }];
  const sectionData = normalizeSectionData(override?.sections, override?.playbackOrder, measures);
  const settings = {
    ...DEFAULT_SETTINGS,
    ...override?.settings,
  };
  if (settings.fingeringKey === settings.keySignature) {
    delete settings.fingeringKey;
  }

  return {
    version: override?.version || '2.0',
    scoreId: override?.scoreId || 'draft-new',
    ownerUserId: override?.ownerUserId,
    title: override?.title || DEFAULT_TITLE,
    producer: override?.producer || DEFAULT_PRODUCER,
    lyricist: override?.lyricist || '',
    composer: override?.composer || '',
    additionalInfo: override?.additionalInfo || '',
    measures,
    ties: override?.ties || [],
    beams: override?.beams || [],
    tupletGroups: normalizeTupletGroups(override?.tupletGroups, measures),
    expressions: override?.expressions || [],
    lyrics: normalizeLyrics(override?.lyrics),
    sections: sectionData.sections,
    playbackOrder: sectionData.playbackOrder,
    keyChanges: normalizeTonalityChanges(override?.keyChanges, measures),
    settings,
    createdAt: override?.createdAt || '2024-01-01T00:00:00.000Z',
    updatedAt: override?.updatedAt || '2024-01-01T00:00:00.000Z',
  };
}

/**
 * 创建历史记录快照
 */
function createHistoryState(state: ScoreStoreState): HistoryState {
  return {
    document: JSON.parse(JSON.stringify(state.document)),
    selectedMeasureIndex: state.selectedMeasureIndex,
    selectedNoteIndex: state.selectedNoteIndex,
  };
}

/**
 * 保存到历史记录
 */
function saveToHistory(state: ScoreStoreState) {
  const historyState = createHistoryState(state);
  
  // 如果当前不在历史记录末尾，删除后面的记录
  if (state.history.currentIndex < state.history.states.length - 1) {
    state.history.states = state.history.states.slice(0, state.history.currentIndex + 1);
  }
  
  // 添加新状态
  state.history.states.push(historyState);
  state.history.currentIndex++;
  
  // 限制历史记录大小
  if (state.history.states.length > state.history.maxSize) {
    state.history.states.shift();
    state.history.currentIndex--;
  }
  
  // 更新 canUndo/canRedo
  state.canUndo = state.history.currentIndex > 0;
  state.canRedo = state.history.currentIndex < state.history.states.length - 1;
}

/**
 * 从历史记录恢复
 */
function restoreFromHistory(state: ScoreStoreState, historyState: HistoryState) {
  state.document = JSON.parse(JSON.stringify(historyState.document));
  state.selectedMeasureIndex = historyState.selectedMeasureIndex;
  state.selectedNoteIndex = historyState.selectedNoteIndex;
  state.isDirty = true;
}

function getDurationLevel(duration: Duration): number {
  switch (duration) {
    case '1/8': return 1;
    case '1/16': return 2;
    case '1/32': return 3;
    default: return 0;
  }
}

function isBeamableElement(element: ScoreElement | undefined): element is ScoreElement & { duration: Duration } {
  return !!element && (element.type === 'note' || element.type === 'rest') && getDurationLevel(element.duration) > 0;
}

function beamTouchesPosition(beam: Beam, measureIndex: number, noteIndex: number): boolean {
  if (beam.startMeasureIndex !== measureIndex || beam.endMeasureIndex !== measureIndex) {
    return false;
  }

  return beam.startNoteIndex <= noteIndex && noteIndex <= beam.endNoteIndex;
}

function shiftNoteIndexAfterDelete(noteIndex: number, deleteStartIndex: number, deleteCount: number): number | null {
  const deleteEndIndex = deleteStartIndex + deleteCount - 1;

  if (deleteStartIndex <= noteIndex && noteIndex <= deleteEndIndex) {
    return null;
  }

  if (noteIndex > deleteEndIndex) {
    return noteIndex - deleteCount;
  }

  return noteIndex;
}

function reindexPositionMarksAfterElementDelete<T extends { measureIndex: number; noteIndex: number }>(
  marks: T[] | undefined,
  measureIndex: number,
  deleteStartIndex: number,
  deleteCount: number
): T[] {
  return (marks || []).flatMap((mark) => {
    if (mark.measureIndex !== measureIndex) {
      return [mark];
    }

    const nextNoteIndex = shiftNoteIndexAfterDelete(mark.noteIndex, deleteStartIndex, deleteCount);

    if (nextNoteIndex === null) {
      return [];
    }

    return [{ ...mark, noteIndex: nextNoteIndex }];
  });
}

function reindexTiesAfterElementDelete(
  ties: Tie[] | undefined,
  measureIndex: number,
  deleteStartIndex: number,
  deleteCount: number
): Tie[] {
  const deleteEndIndex = deleteStartIndex + deleteCount - 1;

  return (ties || []).flatMap((tie) => {
    if (
      tie.startMeasureIndex === measureIndex &&
      tie.endMeasureIndex === measureIndex &&
      tie.startNoteIndex <= deleteEndIndex &&
      tie.endNoteIndex >= deleteStartIndex
    ) {
      return [];
    }

    const startNoteIndex =
      tie.startMeasureIndex === measureIndex
        ? shiftNoteIndexAfterDelete(tie.startNoteIndex, deleteStartIndex, deleteCount)
        : tie.startNoteIndex;
    const endNoteIndex =
      tie.endMeasureIndex === measureIndex
        ? shiftNoteIndexAfterDelete(tie.endNoteIndex, deleteStartIndex, deleteCount)
        : tie.endNoteIndex;

    if (startNoteIndex === null || endNoteIndex === null) {
      return [];
    }

    return [{ ...tie, startNoteIndex, endNoteIndex }];
  });
}

function reindexBeamsAfterElementDelete(
  beams: Beam[] | undefined,
  measureIndex: number,
  deleteStartIndex: number,
  deleteCount: number
): Beam[] {
  const deleteEndIndex = deleteStartIndex + deleteCount - 1;

  return (beams || []).flatMap((beam) => {
    if (
      beam.startMeasureIndex === measureIndex &&
      beam.endMeasureIndex === measureIndex &&
      beam.startNoteIndex <= deleteEndIndex &&
      beam.endNoteIndex >= deleteStartIndex
    ) {
      return [];
    }

    const startNoteIndex =
      beam.startMeasureIndex === measureIndex
        ? shiftNoteIndexAfterDelete(beam.startNoteIndex, deleteStartIndex, deleteCount)
        : beam.startNoteIndex;
    const endNoteIndex =
      beam.endMeasureIndex === measureIndex
        ? shiftNoteIndexAfterDelete(beam.endNoteIndex, deleteStartIndex, deleteCount)
        : beam.endNoteIndex;

    if (startNoteIndex === null || endNoteIndex === null) {
      return [];
    }

    return [{ ...beam, startNoteIndex, endNoteIndex }];
  });
}

function shiftNoteIndexAfterInsert(noteIndex: number, insertIndex: number, insertCount: number): number {
  return noteIndex >= insertIndex ? noteIndex + insertCount : noteIndex;
}

function reindexPositionMarksAfterElementInsert<T extends { measureIndex: number; noteIndex: number }>(
  marks: T[] | undefined,
  measureIndex: number,
  insertIndex: number,
  insertCount: number
): T[] {
  return (marks || []).map((mark) => {
    if (mark.measureIndex !== measureIndex) {
      return mark;
    }

    return {
      ...mark,
      noteIndex: shiftNoteIndexAfterInsert(mark.noteIndex, insertIndex, insertCount),
    };
  });
}

function reindexTiesAfterElementInsert(
  ties: Tie[] | undefined,
  measureIndex: number,
  insertIndex: number,
  insertCount: number
): Tie[] {
  return (ties || []).flatMap((tie) => {
    const insertionSplitsTie =
      tie.startMeasureIndex === measureIndex &&
      tie.endMeasureIndex === measureIndex &&
      tie.startNoteIndex < insertIndex &&
      insertIndex <= tie.endNoteIndex;

    if (insertionSplitsTie) {
      return [];
    }

    return [{
      ...tie,
      startNoteIndex:
        tie.startMeasureIndex === measureIndex
          ? shiftNoteIndexAfterInsert(tie.startNoteIndex, insertIndex, insertCount)
          : tie.startNoteIndex,
      endNoteIndex:
        tie.endMeasureIndex === measureIndex
          ? shiftNoteIndexAfterInsert(tie.endNoteIndex, insertIndex, insertCount)
          : tie.endNoteIndex,
    }];
  });
}

function reindexBeamsAfterElementInsert(
  beams: Beam[] | undefined,
  measureIndex: number,
  insertIndex: number,
  insertCount: number
): Beam[] {
  return (beams || []).flatMap((beam) => {
    const insertionSplitsBeam =
      beam.startMeasureIndex === measureIndex &&
      beam.endMeasureIndex === measureIndex &&
      beam.startNoteIndex < insertIndex &&
      insertIndex <= beam.endNoteIndex;

    if (insertionSplitsBeam) {
      return [];
    }

    return [{
      ...beam,
      startNoteIndex:
        beam.startMeasureIndex === measureIndex
          ? shiftNoteIndexAfterInsert(beam.startNoteIndex, insertIndex, insertCount)
          : beam.startNoteIndex,
      endNoteIndex:
        beam.endMeasureIndex === measureIndex
          ? shiftNoteIndexAfterInsert(beam.endNoteIndex, insertIndex, insertCount)
          : beam.endNoteIndex,
    }];
  });
}

function shiftMeasureIndexAfterDelete(measureIndex: number, deletedMeasureIndex: number): number | null {
  if (measureIndex === deletedMeasureIndex) {
    return null;
  }

  if (measureIndex > deletedMeasureIndex) {
    return measureIndex - 1;
  }

  return measureIndex;
}

function reindexPositionMarksAfterMeasureDelete<T extends { measureIndex: number }>(
  marks: T[] | undefined,
  deletedMeasureIndex: number
): T[] {
  return (marks || []).flatMap((mark) => {
    const nextMeasureIndex = shiftMeasureIndexAfterDelete(mark.measureIndex, deletedMeasureIndex);

    if (nextMeasureIndex === null) {
      return [];
    }

    return [{ ...mark, measureIndex: nextMeasureIndex }];
  });
}

function reindexTiesAfterMeasureDelete(ties: Tie[] | undefined, deletedMeasureIndex: number): Tie[] {
  return (ties || []).flatMap((tie) => {
    const startMeasureIndex = shiftMeasureIndexAfterDelete(tie.startMeasureIndex, deletedMeasureIndex);
    const endMeasureIndex = shiftMeasureIndexAfterDelete(tie.endMeasureIndex, deletedMeasureIndex);

    if (startMeasureIndex === null || endMeasureIndex === null) {
      return [];
    }

    return [{ ...tie, startMeasureIndex, endMeasureIndex }];
  });
}

function reindexBeamsAfterMeasureDelete(beams: Beam[] | undefined, deletedMeasureIndex: number): Beam[] {
  return (beams || []).flatMap((beam) => {
    const startMeasureIndex = shiftMeasureIndexAfterDelete(beam.startMeasureIndex, deletedMeasureIndex);
    const endMeasureIndex = shiftMeasureIndexAfterDelete(beam.endMeasureIndex, deletedMeasureIndex);

    if (startMeasureIndex === null || endMeasureIndex === null) {
      return [];
    }

    return [{ ...beam, startMeasureIndex, endMeasureIndex }];
  });
}

function createNoteElement(
  noteValue: NoteValue,
  duration: Duration,
  options: { hasHighDot?: boolean; hasLowDot?: boolean } = {}
): Note {
  return {
    id: nanoid(),
    type: 'note',
    value: noteValue,
    duration,
    hasHighDot: options.hasHighDot || false,
    hasLowDot: options.hasLowDot || false,
    hasAugmentationDot: false,
  };
}

function createRestElement(duration: Duration, restGroup?: Rest['restGroup']): Rest {
  return {
    id: nanoid(),
    type: 'rest',
    value: '0',
    duration,
    hasAugmentationDot: false,
    ...(restGroup ? { restGroup } : {}),
  };
}

function createRestElements(duration: Duration): Rest[] {
  if (duration === '1') {
    return Array.from({ length: 4 }, () => createRestElement('1/4', 'full'));
  }

  if (duration === '1/2') {
    return Array.from({ length: 2 }, () => createRestElement('1/4', 'half'));
  }

  return [createRestElement(duration)];
}

function getInsertTarget(
  document: ScoreDocument,
  selectedMeasureIndex: number | null,
  selectedNoteIndex: number | null
): { measureIndex: number; noteIndex: number } {
  if (selectedMeasureIndex !== null && selectedNoteIndex !== null) {
    const selectedMeasure = document.measures[selectedMeasureIndex];

    if (selectedMeasure) {
      return {
        measureIndex: selectedMeasureIndex,
        noteIndex: Math.min(selectedNoteIndex + 1, selectedMeasure.elements.length),
      };
    }
  }

  const lastMeasureIndex = Math.max(0, document.measures.length - 1);
  return {
    measureIndex: lastMeasureIndex,
    noteIndex: document.measures[lastMeasureIndex]?.elements.length ?? 0,
  };
}

function reindexDocumentAfterElementInsert(
  document: ScoreDocument,
  measureIndex: number,
  insertIndex: number,
  insertCount: number
) {
  document.lyrics = reindexPositionMarksAfterElementInsert(
    document.lyrics,
    measureIndex,
    insertIndex,
    insertCount
  );
  document.expressions = reindexPositionMarksAfterElementInsert(
    document.expressions,
    measureIndex,
    insertIndex,
    insertCount
  );
  document.ties = reindexTiesAfterElementInsert(
    document.ties,
    measureIndex,
    insertIndex,
    insertCount
  );
  document.beams = reindexBeamsAfterElementInsert(
    document.beams,
    measureIndex,
    insertIndex,
    insertCount
  );
  document.tupletGroups = reindexTupletGroupsAfterElementInsert(
    document.tupletGroups,
    measureIndex,
    insertIndex,
    insertCount
  );
}

// ============ Store 创建 ============

export const useScoreStore = create<ScoreStore>()(
  immer((set, get) => ({
  // ============ 初始状态 ============
  document: createInitialDocument(),
  selectedMeasureIndex: null,
  selectedNoteIndex: null,
  isDirty: false,
  isExporting: false,
  isSaving: false,
  isInsertMode: false,
  activeLyricLine: 1,
  isTieMode: false,
  tieStartPosition: null,
  isBeamMode: false,
  beamStartPosition: null,
  history: {
    states: [],
    currentIndex: -1,
    maxSize: HISTORY_CONFIG.MAX_SIZE,
  },
  canUndo: false,
  canRedo: false,
  // ============ 初始化 ============
  initialize: (doc) => {
    set((state) => {
      const initialDoc = createInitialDocument(doc);
      
      // 如果是新文档，生成真实的随机ID
      if (!doc?.scoreId) {
        initialDoc.scoreId = `draft-${Date.now()}-${nanoid(8)}`;
        initialDoc.createdAt = new Date().toISOString();
        initialDoc.updatedAt = new Date().toISOString();
      }
      
      state.document = initialDoc;
      state.selectedMeasureIndex = null;
      state.selectedNoteIndex = null;
      state.isDirty = false;
      state.isInsertMode = false;
      state.isTieMode = false;
      state.tieStartPosition = null;
      state.isBeamMode = false;
      state.beamStartPosition = null;
      state.history = {
        states: [],
        currentIndex: -1,
        maxSize: HISTORY_CONFIG.MAX_SIZE,
      };
      state.canUndo = false;
      state.canRedo = false;
      state.activeLyricLine = 1;
      
      // 初始化时保存第一个状态
      saveToHistory(state);
    });
  },

  setDocument: (doc) => {
    set((state) => {
      state.document = doc;
      state.isDirty = true;
    });
  },

  setCloudScoreId: (scoreId) => {
    set((state) => {
      state.document.scoreId = scoreId;
      state.document.updatedAt = new Date().toISOString();
      state.isDirty = false;
    });
  },

  // ============ 文档元数据 ============
  updateTitle: (title) => {
    set((state) => {
      state.document.title = title;
      state.document.updatedAt = new Date().toISOString();
      state.isDirty = true;
    });
  },

  updateScoreInfo: (info) => {
    set((state) => {
      Object.assign(state.document, info);
      state.document.updatedAt = new Date().toISOString();
      state.isDirty = true;
    });
  },

  updateSettings: (settings) => {
    set((state) => {
      const previous = state.document.settings;
      const next = { ...previous, ...settings };

      // Until the user chooses a different fingering explicitly, changing the
      // initial key keeps the legacy convenience: fingering follows the key.
      if (
        settings.keySignature !== undefined &&
        settings.fingeringKey === undefined &&
        getEffectiveFingeringKey(previous) === previous.keySignature
      ) {
        next.fingeringKey = getEffectiveFingeringKey({
          ...next,
          fingeringKey: undefined,
        });
      }

      if (next.fingeringKey === undefined || next.fingeringKey === next.keySignature) {
        delete next.fingeringKey;
      }

      state.document.settings = next;
      state.document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  // ============ 段落结构与演奏顺序 ============
  addSectionAtSelection: () => {
    set((state) => {
      const { selectedMeasureIndex, selectedNoteIndex } = state;
      if (selectedMeasureIndex === null || selectedNoteIndex === null) return;

      const measure = state.document.measures[selectedMeasureIndex];
      const element = measure?.elements[selectedNoteIndex];
      if (!measure || !element) return;

      const anchorExists = state.document.sections.some(
        (section) =>
          section.anchor.measureId === measure.id &&
          section.anchor.beforeElementId === element.id
      );
      if (anchorExists) return;

      state.document.sections.push({
        id: nanoid(),
        label: getNextSectionLabel(state.document.sections.map((section) => section.label)),
        anchor: {
          measureId: measure.id,
          beforeElementId: element.id,
        },
      });
      state.document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  renameSection: (sectionId, label) => {
    set((state) => {
      const normalizedLabel = normalizeSectionLabel(label);
      if (!normalizedLabel || normalizedLabel.length > 12) return;

      const duplicateLabel = state.document.sections.some(
        (section) =>
          section.id !== sectionId &&
          section.label.toLocaleLowerCase() === normalizedLabel.toLocaleLowerCase()
      );
      if (duplicateLabel) return;

      const section = state.document.sections.find((item) => item.id === sectionId);
      if (!section || section.label === normalizedLabel) return;

      section.label = normalizedLabel;
      state.document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  deleteSection: (sectionId) => {
    set((state) => {
      if (!state.document.sections.some((section) => section.id === sectionId)) return;

      state.document.sections = state.document.sections.filter((section) => section.id !== sectionId);
      state.document.playbackOrder = state.document.playbackOrder.filter((id) => id !== sectionId);
      state.document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  appendPlaybackSection: (sectionId) => {
    set((state) => {
      if (!state.document.sections.some((section) => section.id === sectionId)) return;

      state.document.playbackOrder.push(sectionId);
      state.document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  movePlaybackOrderItem: (index, direction) => {
    set((state) => {
      const targetIndex = index + direction;
      if (
        index < 0 ||
        index >= state.document.playbackOrder.length ||
        targetIndex < 0 ||
        targetIndex >= state.document.playbackOrder.length
      ) return;

      const currentId = state.document.playbackOrder[index];
      state.document.playbackOrder[index] = state.document.playbackOrder[targetIndex];
      state.document.playbackOrder[targetIndex] = currentId;
      state.document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  duplicatePlaybackOrderItem: (index) => {
    set((state) => {
      const sectionId = state.document.playbackOrder[index];
      if (!sectionId) return;

      state.document.playbackOrder.splice(index + 1, 0, sectionId);
      state.document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  removePlaybackOrderItem: (index) => {
    set((state) => {
      if (index < 0 || index >= state.document.playbackOrder.length) return;

      state.document.playbackOrder.splice(index, 1);
      state.document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  clearPlaybackOrder: () => {
    set((state) => {
      if (state.document.playbackOrder.length === 0) return;

      state.document.playbackOrder = [];
      state.document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  // ============ 分段调号与指法 ============
  addTonalityChangeAfterCursor: () => {
    let resultId: string | null = null;

    set((state) => {
      const anchor = getTonalityInsertAnchorAfterSelection(
        state.document,
        state.selectedMeasureIndex,
        state.selectedNoteIndex
      );
      if (!anchor) return;

      const changes = state.document.keyChanges || [];
      const existing = changes.find(
        (change) => {
          const position = getTonalityChangePosition(change, state.document.measures);
          return position?.measureIndex === anchor.measureIndex
            && position.elementIndex === anchor.elementIndex;
        }
      );
      if (existing) {
        resultId = existing.id;
        return;
      }

      const active = resolveTonalityAtPosition(
        state.document,
        anchor.measureIndex,
        anchor.elementIndex
      );
      const nextChangeId = nanoid();
      const nextChange: ScoreTonalityChange = {
        id: nextChangeId,
        anchor: {
          measureId: anchor.measureId,
          beforeElementId: null,
          afterElementId: anchor.afterElementId,
        },
        keySignature: active.keySignature,
        ...(active.fingeringKey !== active.keySignature
          ? { fingeringKey: active.fingeringKey }
          : {}),
      };

      state.document.keyChanges = normalizeTonalityChanges(
        [...changes, nextChange],
        state.document.measures
      );
      state.document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
      resultId = state.document.keyChanges.some((change) => change.id === nextChangeId)
        ? nextChangeId
        : null;
    });

    return resultId;
  },

  updateTonalityChange: (changeId, patch) => {
    set((state) => {
      const change = (state.document.keyChanges || []).find((item) => item.id === changeId);
      if (!change) return;

      const previousFingering = getEffectiveFingeringKey(change, state.document.settings.instrumentType);
      if (patch.keySignature !== undefined) {
        change.keySignature = patch.keySignature;
      }
      const hasFingeringPatch = Object.prototype.hasOwnProperty.call(patch, 'fingeringKey');
      if (hasFingeringPatch) {
        if (patch.fingeringKey === undefined || patch.fingeringKey === change.keySignature) {
          delete change.fingeringKey;
        } else {
          change.fingeringKey = patch.fingeringKey;
        }
      } else if (isFingeringSystem(change.keySignature)) {
        if (change.fingeringKey === change.keySignature) {
          delete change.fingeringKey;
        }
      } else if (change.fingeringKey === undefined) {
        // A non-C/F/G notation key has no fingering that can "follow" it.
        // Preserve the previous fingering explicitly instead of silently
        // dropping back to C when the key is changed through the panel.
        change.fingeringKey = previousFingering;
      }

      state.document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  deleteTonalityChange: (changeId) => {
    set((state) => {
      const before = state.document.keyChanges || [];
      const after = before.filter((change) => change.id !== changeId);
      if (after.length === before.length) return;

      state.document.keyChanges = after;
      state.document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  // ============ 音符操作 ============
  addNote: (noteValue, duration = '1/4', options = {}) => {
    set((state) => {
      const { document, selectedMeasureIndex, selectedNoteIndex, isInsertMode } = state;
      const newNote = createNoteElement(noteValue, duration, options);

      if (isInsertMode) {
        const target = getInsertTarget(document, selectedMeasureIndex, selectedNoteIndex);
        const measure = document.measures[target.measureIndex];

        if (!measure) return;

        measure.elements.splice(target.noteIndex, 0, newNote);
        reindexDocumentAfterElementInsert(document, target.measureIndex, target.noteIndex, 1);

        state.selectedMeasureIndex = target.measureIndex;
        state.selectedNoteIndex = target.noteIndex;
        document.updatedAt = new Date().toISOString();
        state.isDirty = true;
        saveToHistory(state);
        return;
      }

      // 如果有选中的元素，替换它
      if (selectedMeasureIndex !== null && selectedNoteIndex !== null) {
        const measure = document.measures[selectedMeasureIndex];
        const element = measure?.elements[selectedNoteIndex];
        
        if (element) {
          if (element.type === 'note') {
            // 保留其他属性，只替换音符值和音高点设置
            measure.elements[selectedNoteIndex] = {
              ...element,
              value: noteValue,
              hasHighDot: options.hasHighDot || false,
              hasLowDot: options.hasLowDot || false,
            };
          } else {
            // 替换为新的音符
            measure.elements[selectedNoteIndex] = preserveAnchoredElementId(element, newNote);
          }
        }
      } else {
        // 添加到当前最后一个小节
        // 注意：不再限制小节内音符数量，依靠 flex-wrap 自动换行显示
        const lastMeasure = document.measures[document.measures.length - 1];
        lastMeasure.elements.push(newNote);
        
        // 不再自动选中新添加的音符，避免影响下一次添加
        // 用户需要手动点击音符才能选中
      }
      
      document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  addRest: (duration) => {
    set((state) => {
      const { document, selectedMeasureIndex, selectedNoteIndex, isInsertMode } = state;
      const restElements = createRestElements(duration);

      if (isInsertMode) {
        const target = getInsertTarget(document, selectedMeasureIndex, selectedNoteIndex);
        const measure = document.measures[target.measureIndex];

        if (!measure) return;

        measure.elements.splice(target.noteIndex, 0, ...restElements);
        reindexDocumentAfterElementInsert(document, target.measureIndex, target.noteIndex, restElements.length);

        state.selectedMeasureIndex = target.measureIndex;
        state.selectedNoteIndex = target.noteIndex + restElements.length - 1;
        document.updatedAt = new Date().toISOString();
        state.isDirty = true;
        saveToHistory(state);
        return;
      }

      // 处理全休止符和二分休止符的特殊情况
      if (duration === '1' || duration === '1/2') {
        const lastMeasure = document.measures[document.measures.length - 1];
        lastMeasure.elements.push(...restElements);
      } else {
        // 普通休止符
        const newRest = restElements[0];

        if (selectedMeasureIndex !== null && selectedNoteIndex !== null) {
          const measure = document.measures[selectedMeasureIndex];
          const existingElement = measure.elements[selectedNoteIndex];
          if (existingElement) {
            measure.elements[selectedNoteIndex] = preserveAnchoredElementId(existingElement, newRest);
          }
        } else {
          // 不再限制小节内音符数量，依靠 flex-wrap 自动换行显示
          const lastMeasure = document.measures[document.measures.length - 1];
          lastMeasure.elements.push(newRest);
        }
      }
      
      document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  replaceSelectedNote: (noteValue) => {
    set((state) => {
      const { document, selectedMeasureIndex, selectedNoteIndex } = state;
      
      if (selectedMeasureIndex === null || selectedNoteIndex === null) return;
      
      const measure = document.measures[selectedMeasureIndex];
      const element = measure.elements[selectedNoteIndex];
      
      if (!element) return;
      
      if (element.type === 'note') {
        element.value = noteValue;
      } else {
        // 替换为新的音符
        measure.elements[selectedNoteIndex] = preserveAnchoredElementId(element, {
          id: nanoid(),
          type: 'note',
          value: noteValue,
          duration: element.type === 'rest' 
            ? element.duration 
            : '1/4',
        });
      }
      
      document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  updateNoteDuration: (duration) => {
    set((state) => {
      const { document, selectedMeasureIndex, selectedNoteIndex } = state;
      
      if (selectedMeasureIndex === null || selectedNoteIndex === null) return;
      
      const measure = document.measures[selectedMeasureIndex];
      const element = measure.elements[selectedNoteIndex];
      
      if (!element || (element.type !== 'note' && element.type !== 'rest')) return;
      
      // 只更新时值，减时线通过渲染逻辑自动显示
      element.duration = duration;

      if (document.beams) {
        document.beams = document.beams.filter(
          beam => !beamTouchesPosition(beam, selectedMeasureIndex, selectedNoteIndex)
        );
      }
      
      document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },


  toggleHighDot: () => {
    set((state) => {
      const { document, selectedMeasureIndex, selectedNoteIndex } = state;
      
      if (selectedMeasureIndex === null || selectedNoteIndex === null) return;
      
      const measure = document.measures[selectedMeasureIndex];
      const element = measure.elements[selectedNoteIndex];
      
      if (!element || element.type !== 'note') return;
      
      element.hasHighDot = !element.hasHighDot;
      if (element.hasHighDot) {
        element.hasLowDot = false;
      }
      
      document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  toggleLowDot: () => {
    set((state) => {
      const { document, selectedMeasureIndex, selectedNoteIndex } = state;
      
      if (selectedMeasureIndex === null || selectedNoteIndex === null) return;
      
      const measure = document.measures[selectedMeasureIndex];
      const element = measure.elements[selectedNoteIndex];
      
      if (!element || element.type !== 'note') return;
      
      element.hasLowDot = !element.hasLowDot;
      if (element.hasLowDot) {
        element.hasHighDot = false;
      }
      
      document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  toggleAugmentationDot: () => {
    set((state) => {
      const { document, selectedMeasureIndex, selectedNoteIndex } = state;

      if (selectedMeasureIndex === null || selectedNoteIndex === null) return;

      const measure = document.measures[selectedMeasureIndex];
      const element = measure.elements[selectedNoteIndex];

      if (!element || (element.type !== 'note' && element.type !== 'rest')) return;

      element.hasAugmentationDot = !element.hasAugmentationDot;

      document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  addExtension: () => {
    set((state) => {
      const { document, selectedMeasureIndex, selectedNoteIndex } = state;
      
      let targetMeasureIndex: number;
      let insertIndex: number;
      
      if (selectedMeasureIndex !== null && selectedNoteIndex !== null) {
        // 如果有选中元素，在选中元素后添加
        targetMeasureIndex = selectedMeasureIndex;
        insertIndex = selectedNoteIndex + 1;
      } else {
        // 如果没有选中，添加到最后一个小节的末尾
        targetMeasureIndex = document.measures.length - 1;
        insertIndex = document.measures[targetMeasureIndex].elements.length;
      }
      
      const measure = document.measures[targetMeasureIndex];
      
      // 在指定位置添加延长线
      const extension: ScoreElement = {
        id: nanoid(),
        type: 'extension',
        value: '-',
        duration: '1/4',
      };
      
      measure.elements.splice(insertIndex, 0, extension);
      reindexDocumentAfterElementInsert(document, targetMeasureIndex, insertIndex, 1);
      
      // 插入后清空选择，避免下一次添加音符时替换掉延长线
      state.selectedMeasureIndex = null;
      state.selectedNoteIndex = null;
      
      document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  addBarline: (type = 'single') => {
    set((state) => {
      const { document, selectedMeasureIndex, selectedNoteIndex } = state;
      
      let targetMeasureIndex: number;
      let insertIndex: number;
      
      if (selectedMeasureIndex !== null && selectedNoteIndex !== null) {
        // 如果有选中元素，在选中元素后添加
        targetMeasureIndex = selectedMeasureIndex;
        insertIndex = selectedNoteIndex + 1;
      } else {
        // 如果没有选中，添加到最后一个小节的末尾
        targetMeasureIndex = document.measures.length - 1;
        insertIndex = document.measures[targetMeasureIndex].elements.length;
      }
      
      const measure = document.measures[targetMeasureIndex];
      
      // 在指定位置添加小节线
      const barline: ScoreElement = {
        id: nanoid(),
        type: 'barline',
        value: '|',
        barlineType: type,
      };
      
      measure.elements.splice(insertIndex, 0, barline);
      reindexDocumentAfterElementInsert(document, targetMeasureIndex, insertIndex, 1);
      
      // 插入后清空选择，避免下一次添加音符时替换掉小节/反复线
      state.selectedMeasureIndex = null;
      state.selectedNoteIndex = null;
      
      document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  deleteSelectedElement: () => {
    set((state) => {
      const { document, selectedMeasureIndex, selectedNoteIndex } = state;
      
      if (selectedMeasureIndex === null || selectedNoteIndex === null) return;
      
      const measure = document.measures[selectedMeasureIndex];
      const element = measure.elements[selectedNoteIndex];
      
      if (!element) return;

      const deleteCount = 1;
      document.sections = relocateSectionsBeforeElementDelete(
        document.sections,
        measure,
        selectedNoteIndex,
        deleteCount
      );
      document.keyChanges = relocateTonalityChangesBeforeElementDelete(
        document.keyChanges,
        measure,
        selectedNoteIndex,
        deleteCount
      );
      measure.elements.splice(selectedNoteIndex, deleteCount);
      
      // 删除相关的连音线
      document.ties = document.ties?.filter(
        tie => !(tie.startMeasureIndex === selectedMeasureIndex && tie.startNoteIndex === selectedNoteIndex) &&
               !(tie.endMeasureIndex === selectedMeasureIndex && tie.endNoteIndex === selectedNoteIndex)
      );
      
      // 删除相关的时值线连接
      if (document.beams) {
        document.beams = document.beams.filter(
          beam => !beamTouchesPosition(beam, selectedMeasureIndex, selectedNoteIndex)
        );
      }
      // 更新选中的索引
      if (document.expressions) {
        document.expressions = document.expressions.filter(
          expression => !(expression.measureIndex === selectedMeasureIndex && expression.noteIndex === selectedNoteIndex)
        );
      }

      document.lyrics = reindexPositionMarksAfterElementDelete(
        document.lyrics,
        selectedMeasureIndex,
        selectedNoteIndex,
        deleteCount
      );
      document.expressions = reindexPositionMarksAfterElementDelete(
        document.expressions,
        selectedMeasureIndex,
        selectedNoteIndex,
        deleteCount
      );
      document.ties = reindexTiesAfterElementDelete(
        document.ties,
        selectedMeasureIndex,
        selectedNoteIndex,
        deleteCount
      );
      document.beams = reindexBeamsAfterElementDelete(
        document.beams,
        selectedMeasureIndex,
        selectedNoteIndex,
        deleteCount
      );
      document.tupletGroups = reindexTupletGroupsAfterElementDelete(
        document.tupletGroups,
        selectedMeasureIndex,
        selectedNoteIndex,
        deleteCount
      );
      document.keyChanges = normalizeTonalityChanges(document.keyChanges, document.measures);

      if (selectedNoteIndex >= measure.elements.length) {
        state.selectedNoteIndex = measure.elements.length > 0 ? measure.elements.length - 1 : null;
      }
      
      document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  // ============ 小节操作 ============
  addMeasure: () => {
    set((state) => {
      const newMeasure: Measure = {
        id: nanoid(),
        elements: [],
      };
      
      state.document.measures.push(newMeasure);
      state.document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  deleteMeasure: (index) => {
    set((state) => {
      if (state.document.measures.length <= 1) return; // 至少保留一个小节

      const deletedMeasureId = state.document.measures[index]?.id;
      state.document.measures.splice(index, 1);

      if (deletedMeasureId) {
        const deletedSectionIds = new Set(
          state.document.sections
            .filter((section) => section.anchor.measureId === deletedMeasureId)
            .map((section) => section.id)
        );
        state.document.sections = state.document.sections.filter(
          (section) => section.anchor.measureId !== deletedMeasureId
        );
        state.document.playbackOrder = state.document.playbackOrder.filter(
          (sectionId) => !deletedSectionIds.has(sectionId)
        );
      }
      
      // 删除相关的连音线
      state.document.ties = state.document.ties?.filter(
        tie => tie.startMeasureIndex !== index && tie.endMeasureIndex !== index
      );
      
      // 删除相关的时值线连接
      if (state.document.beams) {
        state.document.beams = state.document.beams.filter(
          beam => beam.startMeasureIndex !== index && beam.endMeasureIndex !== index
        );
      }
      // 更新选中状态
      if (state.document.expressions) {
        state.document.expressions = state.document.expressions.filter(
          expression => expression.measureIndex !== index
        );
      }

      state.document.lyrics = reindexPositionMarksAfterMeasureDelete(state.document.lyrics, index);
      state.document.expressions = reindexPositionMarksAfterMeasureDelete(state.document.expressions, index);
      state.document.ties = reindexTiesAfterMeasureDelete(state.document.ties, index);
      state.document.beams = reindexBeamsAfterMeasureDelete(state.document.beams, index);
      state.document.tupletGroups = reindexTupletGroupsAfterMeasureDelete(
        state.document.tupletGroups,
        index
      );
      state.document.keyChanges = normalizeTonalityChanges(state.document.keyChanges, state.document.measures);

      if (state.selectedMeasureIndex === index) {
        state.selectedMeasureIndex = null;
        state.selectedNoteIndex = null;
      } else if (state.selectedMeasureIndex !== null && state.selectedMeasureIndex > index) {
        state.selectedMeasureIndex -= 1;
      }
      
      state.document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  // ============ 选择操作 ============
  toggleInsertMode: () => {
    set((state) => {
      state.isInsertMode = !state.isInsertMode;
      if (state.isInsertMode) {
        state.isTieMode = false;
        state.tieStartPosition = null;
        state.isBeamMode = false;
        state.beamStartPosition = null;
      }
    });
  },

  selectElement: (measureIndex, noteIndex) => {
    set((state) => {
      state.selectedMeasureIndex = measureIndex;
      state.selectedNoteIndex = noteIndex;
    });
  },

  selectNextElement: () => {
    set((state) => {
      const { selectedMeasureIndex, selectedNoteIndex, document } = state;
      
      if (selectedMeasureIndex === null || selectedNoteIndex === null) {
        // 如果没有选中，选中第一个
        if (document.measures[0]?.elements.length > 0) {
          state.selectedMeasureIndex = 0;
          state.selectedNoteIndex = 0;
        }
        return;
      }
      
      const measure = document.measures[selectedMeasureIndex];
      
      if (selectedNoteIndex < measure.elements.length - 1) {
        // 移动到下一个音符
        state.selectedNoteIndex = selectedNoteIndex + 1;
      } else if (selectedMeasureIndex < document.measures.length - 1) {
        // 移动到下一小节的第一个音符
        state.selectedMeasureIndex = selectedMeasureIndex + 1;
        state.selectedNoteIndex = 0;
      }
    });
  },

  selectPrevElement: () => {
    set((state) => {
      const { selectedMeasureIndex, selectedNoteIndex } = state;
      
      if (selectedMeasureIndex === null || selectedNoteIndex === null) return;
      
      if (selectedNoteIndex > 0) {
        // 移动到上一个音符
        state.selectedNoteIndex = selectedNoteIndex - 1;
      } else if (selectedMeasureIndex > 0) {
        // 移动到上一小节的最后一个音符
        const prevMeasure = state.document.measures[selectedMeasureIndex - 1];
        state.selectedMeasureIndex = selectedMeasureIndex - 1;
        state.selectedNoteIndex = Math.max(0, prevMeasure.elements.length - 1);
      }
    });
  },

  clearSelection: () => {
    set((state) => {
      state.selectedMeasureIndex = null;
      state.selectedNoteIndex = null;
    });
  },

  // ============ 连音线操作 ============
  toggleTieMode: () => {
    set((state) => {
      state.isTieMode = !state.isTieMode;
      if (state.isTieMode) {
        state.isInsertMode = false;
      }
      if (!state.isTieMode) {
        state.tieStartPosition = null;
      }
    });
  },

  startTie: (measureIndex, noteIndex) => {
    set((state) => {
      state.tieStartPosition = { measureIndex, noteIndex };
    });
  },

  endTie: (measureIndex, noteIndex) => {
    set((state) => {
      const { tieStartPosition, document } = state;
      
      if (!tieStartPosition) return;
      
      // 不能连接同一个音符
      if (tieStartPosition.measureIndex !== measureIndex || tieStartPosition.noteIndex >= noteIndex) {
        state.tieStartPosition = null;
        state.isTieMode = false;
        return;
      }

      const measure = document.measures[measureIndex];
      const startElement = measure?.elements[tieStartPosition.noteIndex];
      const endElement = measure?.elements[noteIndex];

      if (!measure || startElement?.type !== 'note' || endElement?.type !== 'note') {
        state.tieStartPosition = null;
        state.isTieMode = false;
        return;
      }
      
      // 创建连音线
      const newTie: Tie = {
        id: nanoid(),
        startMeasureIndex: tieStartPosition.measureIndex,
        startNoteIndex: tieStartPosition.noteIndex,
        endMeasureIndex: measureIndex,
        endNoteIndex: noteIndex,
      };
      
      document.ties = [...(document.ties || []).filter((tie) => !doTieRangesConflict(tie, newTie)), newTie];
      state.tieStartPosition = null;
      state.isTieMode = false;
      document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  deleteTie: (tieId) => {
    set((state) => {
      state.document.ties = state.document.ties?.filter(tie => tie.id !== tieId);
      state.document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  cancelTieMode: () => {
    set((state) => {
      state.isTieMode = false;
      state.tieStartPosition = null;
    });
  },
  
  // ============ 时值线连接操作 ============
  toggleBeamMode: () => {
    set((state) => {
      state.isBeamMode = !state.isBeamMode;
      if (state.isBeamMode) {
        state.isInsertMode = false;
      }
      if (!state.isBeamMode) {
        state.beamStartPosition = null;
      }
    });
  },
  
  startBeam: (measureIndex, noteIndex) => {
    set((state) => {
      state.beamStartPosition = { measureIndex, noteIndex };
    });
  },
  
  endBeam: (measureIndex, noteIndex) => {
    set((state) => {
      const { beamStartPosition, document } = state;
      
      if (!beamStartPosition) return;

      const resetBeamMode = () => {
        state.beamStartPosition = null;
        state.isBeamMode = false;
      };
      
      // 不能连接同一个音符
      if (beamStartPosition.measureIndex === measureIndex && 
          beamStartPosition.noteIndex === noteIndex) {
        resetBeamMode();
        return;
      }

      // 只支持同一小节内从左到右选择连续音符
      if (beamStartPosition.measureIndex !== measureIndex || beamStartPosition.noteIndex >= noteIndex) {
        resetBeamMode();
        return;
      }
      
      // 获取起始和结束位置的音符
      const startMeasure = document.measures[beamStartPosition.measureIndex];
      const endMeasure = document.measures[measureIndex];
      
      if (!startMeasure || !endMeasure) {
        resetBeamMode();
        return;
      }

      const rangeStart = beamStartPosition.noteIndex;
      const rangeEnd = noteIndex;
      const rangeElements = startMeasure.elements.slice(rangeStart, rangeEnd + 1);

      if (rangeElements.length < 2) {
        resetBeamMode();
        return;
      }

      const durationLevels = rangeElements.map(element => {
        if (!isBeamableElement(element)) return 0;
        return getDurationLevel(element.duration);
      });

      if (durationLevels.some(level => level === 0)) {
        resetBeamMode();
        return;
      }
      
      // 计算 level：取所有参与音符的最小时值层级
      // 1/8 = 1, 1/16 = 2, 1/32 = 3
      const level = Math.min(...durationLevels);
      
      // 创建 Beam 对象
      const newBeam: Beam = {
        id: nanoid(),
        startMeasureIndex: beamStartPosition.measureIndex,
        startNoteIndex: rangeStart,
        endMeasureIndex: measureIndex,
        endNoteIndex: rangeEnd,
        level,
      };
      
      // 确保 document.beams 数组存在
      if (!document.beams) {
        document.beams = [];
      }

      document.beams = document.beams.filter(
        beam => beam.startMeasureIndex !== measureIndex ||
          beam.endMeasureIndex !== measureIndex ||
          beam.endNoteIndex < rangeStart ||
          beam.startNoteIndex > rangeEnd
      );
      
      document.beams.push(newBeam);
      resetBeamMode();
      document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },
  
  deleteBeam: (beamId) => {
    set((state) => {
      if (state.document.beams) {
        state.document.beams = state.document.beams.filter(beam => beam.id !== beamId);
      }
      state.document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  toggleTupletAtSelection: (requestedActualNotes = 3) => {
    let outcome: 'added' | 'removed' | 'invalid' = 'invalid';

    set((state) => {
      const {
        document,
        selectedMeasureIndex: measureIndex,
        selectedNoteIndex: elementIndex,
      } = state;
      if (measureIndex === null || elementIndex === null) return;

      const measure = document.measures[measureIndex];
      const element = measure?.elements[elementIndex];
      if (!measure || !element || (element.type !== 'note' && element.type !== 'rest')) return;

      const groups = document.tupletGroups || [];
      const existingGroup = findTupletGroupAtPosition(groups, measureIndex, elementIndex);
      if (existingGroup) {
        document.tupletGroups = groups.filter((group) => group.id !== existingGroup.id);
        outcome = 'removed';
      } else {
        const actualNotes = requestedActualNotes;
        const normalNotes = actualNotes === 3 ? 2 : 3;
        const groupElements = measure.elements.slice(elementIndex, elementIndex + actualNotes);
        if (groupElements.length !== actualNotes) return;
        if (!groupElements.every((item) => item.type === 'note' || item.type === 'rest')) return;
        if (
          Array.from({ length: actualNotes }, (_, offset) => offset).some((offset) =>
            findTupletGroupAtPosition(groups, measureIndex, elementIndex + offset)
          )
        ) {
          return;
        }

        const group: TupletGroup = {
          id: nanoid(),
          startMeasureIndex: measureIndex,
          startNoteIndex: elementIndex,
          endMeasureIndex: measureIndex,
          endNoteIndex: elementIndex + actualNotes - 1,
          actualNotes,
          normalNotes,
        };
        document.tupletGroups = [...groups, group];
        outcome = 'added';
      }

      document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });

    return outcome;
  },

  removeTupletGroup: (groupId) => {
    set((state) => {
      const groups = state.document.tupletGroups || [];
      const nextGroups = groups.filter((group) => group.id !== groupId);
      if (nextGroups.length === groups.length) return;

      state.document.tupletGroups = nextGroups;
      state.document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },
  
  cancelBeamMode: () => {
    set((state) => {
      state.isBeamMode = false;
      state.beamStartPosition = null;
    });
  },
  
  // ============ 歌词操作 ============
  updateLyrics: (measureIndex, noteIndex, text, line = 1) => {
    set((state) => {
      const { lyrics } = state.document;
      const trimmedText = text.trim();
      const targetLine = normalizeLyricLine(line);
      
      // 移除该位置的现有歌词
      const filteredLyrics = lyrics.filter(
        l => !(
          l.measureIndex === measureIndex &&
          l.noteIndex === noteIndex &&
          normalizeLyricLine(l.line) === targetLine
        )
      );
      
      // 如果有新歌词，添加它
      if (trimmedText) {
        filteredLyrics.push({
          measureIndex,
          noteIndex,
          line: targetLine,
          text: trimmedText,
        });
      }
      
      state.document.lyrics = filteredLyrics;
      state.document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      // 歌词更新不保存历史记录（太频繁）
    });
  },

  updateLyricsBatch: (entries) => {
    set((state) => {
      if (entries.length === 0) return;

      const touchedKeys = new Set(
        entries.map((entry) => createLyricPositionKey(entry.measureIndex, entry.noteIndex, entry.line))
      );
      const filteredLyrics = state.document.lyrics.filter(
        (lyric) => !touchedKeys.has(createLyricPositionKey(lyric.measureIndex, lyric.noteIndex, lyric.line))
      );
      const nextEntries = entries
        .map((entry) => ({
          measureIndex: entry.measureIndex,
          noteIndex: entry.noteIndex,
          line: normalizeLyricLine(entry.line),
          text: entry.text.trim(),
        }))
        .filter((entry) => entry.text);

      state.document.lyrics = [...filteredLyrics, ...nextEntries];
      state.document.updatedAt = new Date().toISOString();
      state.isDirty = true;
    });
  },

  clearAllLyrics: () => {
    set((state) => {
      state.document.lyrics = [];
      state.activeLyricLine = 1;
      state.document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  setActiveLyricLine: (line) => {
    set((state) => {
      state.activeLyricLine = normalizeLyricLine(line);
    });
  },

  // ============ 历史记录 ============
  toggleExpression: (value) => {
    set((state) => {
      const { document, selectedMeasureIndex, selectedNoteIndex } = state;

      if (selectedMeasureIndex === null || selectedNoteIndex === null) return;

      const element = document.measures[selectedMeasureIndex]?.elements[selectedNoteIndex];

      if (!element || element.type !== 'note') return;

      const expressions = document.expressions || [];
      const existing = expressions.find(
        expression =>
          expression.measureIndex === selectedMeasureIndex &&
          expression.noteIndex === selectedNoteIndex &&
          expression.type === 'dynamic'
      );

      if (existing?.value === value) {
        document.expressions = expressions.filter(expression => expression.id !== existing.id);
      } else {
        document.expressions = [
          ...expressions.filter(
            expression =>
              !(
                expression.measureIndex === selectedMeasureIndex &&
                expression.noteIndex === selectedNoteIndex &&
                expression.type === 'dynamic'
              )
          ),
          {
            id: nanoid(),
            measureIndex: selectedMeasureIndex,
            noteIndex: selectedNoteIndex,
            type: 'dynamic',
            value,
          },
        ];
      }

      document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  toggleBreathMark: () => {
    set((state) => {
      const { document, selectedMeasureIndex, selectedNoteIndex } = state;

      if (selectedMeasureIndex === null || selectedNoteIndex === null) return;

      const element = document.measures[selectedMeasureIndex]?.elements[selectedNoteIndex];

      if (!element || (element.type !== 'note' && element.type !== 'rest' && element.type !== 'extension')) return;

      const expressions = document.expressions || [];
      const existing = expressions.find(
        expression =>
          expression.measureIndex === selectedMeasureIndex &&
          expression.noteIndex === selectedNoteIndex &&
          expression.type === 'breath'
      );

      if (existing) {
        document.expressions = expressions.filter(expression => expression.id !== existing.id);
      } else {
        document.expressions = [
          ...expressions,
          {
            id: nanoid(),
            measureIndex: selectedMeasureIndex,
            noteIndex: selectedNoteIndex,
            type: 'breath',
            value: 'breath',
          },
        ];
      }

      document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  toggleOrnamentMark: (value) => {
    set((state) => {
      const { document, selectedMeasureIndex, selectedNoteIndex } = state;

      if (selectedMeasureIndex === null || selectedNoteIndex === null) return;

      const element = document.measures[selectedMeasureIndex]?.elements[selectedNoteIndex];

      if (!element || element.type !== 'note') return;

      const expressions = document.expressions || [];
      const existing = expressions.find(
        expression =>
          expression.measureIndex === selectedMeasureIndex &&
          expression.noteIndex === selectedNoteIndex &&
          expression.type === 'ornament'
      );

      if (existing?.value === value) {
        document.expressions = expressions.filter(expression => expression.id !== existing.id);
      } else {
        document.expressions = [
          ...expressions.filter(
            expression =>
              !(
                expression.measureIndex === selectedMeasureIndex &&
                expression.noteIndex === selectedNoteIndex &&
                expression.type === 'ornament'
              )
          ),
          {
            id: nanoid(),
            measureIndex: selectedMeasureIndex,
            noteIndex: selectedNoteIndex,
            type: 'ornament',
            value,
          },
        ];
      }

      document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  deleteExpression: (expressionId) => {
    set((state) => {
      state.document.expressions = state.document.expressions?.filter(
        expression => expression.id !== expressionId
      );
      state.document.updatedAt = new Date().toISOString();
      state.isDirty = true;
      saveToHistory(state);
    });
  },

  undo: () => {
    set((state) => {
      if (state.history.currentIndex <= 0) return;
      
      state.history.currentIndex--;
      const historyState = state.history.states[state.history.currentIndex];
      restoreFromHistory(state, historyState);
      
      state.canUndo = state.history.currentIndex > 0;
      state.canRedo = state.history.currentIndex < state.history.states.length - 1;
    });
  },

  redo: () => {
    set((state) => {
      if (state.history.currentIndex >= state.history.states.length - 1) return;
      
      state.history.currentIndex++;
      const historyState = state.history.states[state.history.currentIndex];
      restoreFromHistory(state, historyState);
      
      state.canUndo = state.history.currentIndex > 0;
      state.canRedo = state.history.currentIndex < state.history.states.length - 1;
    });
  },

  // ============ 导出与保存 ============
  setExporting: (exporting) => {
    set((state) => {
      state.isExporting = exporting;
    });
  },

  setSaving: (saving) => {
    set((state) => {
      state.isSaving = saving;
    });
  },

  markAsSaved: () => {
    set((state) => {
      state.isDirty = false;
    });
  },

  getDocumentSnapshot: () => {
    return JSON.parse(JSON.stringify(get().document));
  },
}))
);
