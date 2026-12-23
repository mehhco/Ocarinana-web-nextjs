'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Music2, Plus, Trash2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { FingeringSystem, KeySignature, ScoreTonalityChange } from '@/lib/editor/types';
import {
  buildElementTonalityMap,
  formatKeySignatureLabel,
  getEffectiveFingeringKey,
  getInitialTonality,
  getTonalityChangePosition,
  sortTonalityChangesByPosition,
} from '@/lib/editor/tonality';
import { useScoreStore } from '../hooks/useScoreStore';
import { FINGERING_SYSTEM_OPTIONS, KEY_SIGNATURE_OPTIONS, formatFingeringSystemLabel } from '../lib/constants';
import { getAvailableKeySignatures, hasFingering } from '../lib/fingeringMap';
import { useEditorT } from '../i18n/editor-locale';

const KEY_BUTTON_CLASS =
  'flex h-8 items-center justify-center rounded-lg border px-1.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300';
const KEY_BUTTON_ACTIVE = 'border-sky-600 bg-sky-600 text-white shadow-sm';
const KEY_BUTTON_IDLE = 'border-slate-200 bg-white text-slate-600 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800';

type EditingTarget = 'initial' | string | null;

interface TonalityDialogProps {
  open: boolean;
  initialTarget?: 'initial' | string;
  onClose: () => void;
}

export function TonalityDialog({ open, initialTarget, onClose }: TonalityDialogProps) {
  const document = useScoreStore((state) => state.document);
  const availableFingeringValues = getAvailableKeySignatures(document.settings.instrumentType);
  const availableFingeringOptions = FINGERING_SYSTEM_OPTIONS.filter((option) =>
    availableFingeringValues.includes(option.value)
  );
  const selectedMeasureIndex = useScoreStore((state) => state.selectedMeasureIndex);
  const selectedNoteIndex = useScoreStore((state) => state.selectedNoteIndex);
  const updateSettings = useScoreStore((state) => state.updateSettings);
  const addTonalityChangeAfterCursor = useScoreStore((state) => state.addTonalityChangeAfterCursor);
  const updateTonalityChange = useScoreStore((state) => state.updateTonalityChange);
  const deleteTonalityChange = useScoreStore((state) => state.deleteTonalityChange);
  const selectElement = useScoreStore((state) => state.selectElement);
  const [editingId, setEditingId] = useState<EditingTarget>(null);
  const t = useEditorT();

  useEffect(() => {
    if (open) setEditingId(initialTarget ?? 'initial');
  }, [initialTarget, open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, open]);

  const initial = useMemo(() => getInitialTonality(document.settings), [document.settings]);
  const changes = useMemo(() => document.keyChanges ?? [], [document.keyChanges]);
  const sortedChanges = useMemo(
    () => sortTonalityChangesByPosition(changes, document.measures),
    [changes, document.measures]
  );
  const selectedMeasure =
    selectedMeasureIndex !== null ? document.measures[selectedMeasureIndex] : null;
  const selectedElement =
    selectedMeasure && selectedNoteIndex !== null
      ? selectedMeasure.elements[selectedNoteIndex]
      : null;
  const canAddChange = document.measures.length > 0;
  const selectedLabel = selectedMeasure && selectedMeasureIndex !== null && selectedNoteIndex !== null
    ? t(`第 ${selectedMeasureIndex + 1} 小节 · 第 ${selectedNoteIndex + 1} 个元素`, `M${selectedMeasureIndex + 1} · item ${selectedNoteIndex + 1}`)
    : null;

  const missingFingeringCount = useMemo(() => {
    const tones = buildElementTonalityMap(document);
    let missing = 0;
    document.measures.forEach((measure) => {
      measure.elements.forEach((element) => {
        if (element.type !== 'note') return;
        const tone = tones.get(element.id) ?? initial;
        if (!hasFingering(
          tone.fingeringKey,
          element.value,
          Boolean(element.hasHighDot),
          Boolean(element.hasLowDot),
          document.settings.instrumentType
        )) {
          missing += 1;
        }
      });
    });
    return missing;
  }, [document, initial]);

  const editingChange = editingId && editingId !== 'initial'
    ? changes.find((change) => change.id === editingId) ?? null
    : null;
  const editingKey = editingId === 'initial'
    ? document.settings.keySignature
    : editingChange?.keySignature ?? null;
  const editingFingering = editingId === 'initial'
    ? initial.fingeringKey
    : editingChange
      ? getEffectiveFingeringKey(editingChange, document.settings.instrumentType)
      : null;
  const editingFollowsKey = editingId === 'initial'
    ? document.settings.fingeringKey === undefined
    : editingChange
      ? editingChange.fingeringKey === undefined
      : false;
  const editingPosition = editingChange
    ? getTonalityChangePosition(editingChange, document.measures)
    : null;
  const formatChangePosition = (position: { measureIndex: number; elementIndex: number } | null) => {
    if (!position) return t('位置已失效', 'Missing anchor');
    const measure = document.measures[position.measureIndex];
    if (position.elementIndex >= (measure?.elements.length ?? 0)) {
      return t(`第${position.measureIndex + 1}小节末`, `end of M${position.measureIndex + 1}`);
    }
    return t(
      `第${position.measureIndex + 1}小节第${position.elementIndex + 1}音`,
      `M${position.measureIndex + 1} item ${position.elementIndex + 1}`
    );
  };

  const locateChange = (change: ScoreTonalityChange) => {
    const position = getTonalityChangePosition(change, document.measures);
    const measure = position ? document.measures[position.measureIndex] : null;
    if (position && measure && position.elementIndex < measure.elements.length) {
      selectElement(position.measureIndex, position.elementIndex);
    }
  };

  const handleAddChange = () => {
    const created = addTonalityChangeAfterCursor();
    if (created) setEditingId(created);
  };

  const changeEditingKey = (key: KeySignature) => {
    if (editingId === 'initial') {
      updateSettings({ keySignature: key });
      return;
    }
    if (editingChange) updateTonalityChange(editingChange.id, { keySignature: key });
  };

  const changeEditingFingering = (fingeringKey: FingeringSystem | undefined) => {
    if (editingId === 'initial') {
      updateSettings({ fingeringKey });
      return;
    }
    if (editingChange) updateTonalityChange(editingChange.id, { fingeringKey });
  };

  const removeEditingChange = () => {
    if (!editingChange) return;
    deleteTonalityChange(editingChange.id);
    setEditingId('initial');
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/20 px-3 py-6 sm:py-[8vh]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('调性提示编辑', 'Tonality hint editor')}
        className="relative w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 px-4 pb-3 pt-4">
          <div className="flex items-start gap-2">
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-sky-100 text-sky-700">
              <Music2 className="h-3.5 w-3.5" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-800">{t('调性提示', 'Tonality hints')}</h2>
              <p className="mt-0.5 text-[11px] leading-5 text-slate-500">
                {t(
                  '在谱面用带圈数字做小注，只有换调或换指法时才出现。这里可以添加、修改和移除这些提示。',
                  'Small circled-number hints appear only where the key or fingering changes. Add or edit them here.'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label={t('关闭调性提示编辑', 'Close tonality hint editor')}
            title={t('关闭', 'Close')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-t border-slate-100 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
              <TonalityNode
                active={editingId === 'initial'}
                caption={t('起始', 'Start')}
                tone={initial}
                onClick={() => setEditingId('initial')}
                ariaLabel={t('编辑起始调性', 'Edit starting tonality')}
              />
              {sortedChanges.map((change) => {
                const position = getTonalityChangePosition(change, document.measures);
                const tone = {
                  keySignature: change.keySignature,
                  fingeringKey: getEffectiveFingeringKey(change, document.settings.instrumentType),
                };
                return (
                  <div key={change.id} className="flex items-center gap-1.5">
                    <ArrowRight className="h-3.5 w-3.5 flex-shrink-0 text-slate-300" aria-hidden="true" />
                    <TonalityNode
                      active={editingId === change.id}
                      caption={position
                        ? `${t('切换', 'Change')} · ${formatChangePosition(position)}`
                        : t('切换', 'Change')}
                      tone={tone}
                      onClick={() => {
                        setEditingId(change.id);
                        locateChange(change);
                      }}
                      ariaLabel={t(
                        `编辑 ${formatKeySignatureLabel(change.keySignature)} ${formatFingeringSystemLabel(tone.fingeringKey)} 指法切换`,
                        `Edit ${formatKeySignatureLabel(change.keySignature)} ${tone.fingeringKey} fingering change`
                      )}
                    />
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              onClick={handleAddChange}
              disabled={!canAddChange}
              title={selectedLabel ? t(`在${selectedLabel}之后开始切换`, `Start a change after ${selectedLabel}`) : t('未选中音符：从谱尾开始切换', 'No note selected: append a change at the end')}
              className={cn(
                'flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors',
                canAddChange
                  ? 'border-sky-300 bg-sky-50 text-sky-800 hover:border-sky-400 hover:bg-sky-100'
                  : 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400'
              )}
            >
              <Plus className="h-3.5 w-3.5" />
              {selectedElement
                ? t('在所选音后添加切换', 'Add after selected note')
                : t('在谱尾添加切换', 'Add at end of score')}
            </button>
          </div>
          <p className="mt-1.5 text-[10px] leading-4 text-slate-400">
            {selectedElement
              ? t(
                  '新增切换会从所选音之后开始，不会改动所选音本身。',
                  'A new switch starts after the selected note, leaving that note unchanged.'
                )
              : t(
                  '未选中音符时，新增切换会接在谱尾；也可以在谱面标题区直接点“＋ 切换调号”。',
                  'With no selection, a new switch is appended to the end. You can also use “＋ Switch key” in the score header.'
                )}
          </p>
        </div>

        {missingFingeringCount > 0 && (
          <div className="border-t border-red-100 bg-red-50 px-4 py-2 text-[11px] leading-5 text-red-700">
            {t(
              `有 ${missingFingeringCount} 个音在当前调号/指法下没有指法图。请调整调号或指法，或修改这些音。`,
              `${missingFingeringCount} note(s) have no fingering in the current setup. Adjust the key/fingering or those notes.`
            )}
          </div>
        )}

        {editingId && editingKey && editingFingering && (
          <div className="border-t border-slate-100 px-4 pb-4 pt-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-slate-800">
                  {editingId === 'initial'
                    ? t('起始调性', 'Starting tonality')
                    : `${t('切换', 'Change')} · ${formatChangePosition(editingPosition)}`}
                </div>
                <p className="mt-0.5 text-[10px] leading-4 text-slate-500">
                  {editingId === 'initial'
                    ? t('从曲首开始生效；后面的切换会覆盖它。', 'Applies from the beginning; later changes override it.')
                    : t('从这一音开始生效，直到下一处提示（没有则到结尾）。', 'Applies from this element until the next hint (or the end).')}
                </p>
              </div>
            </div>

            <div className="mt-2.5 grid gap-x-4 gap-y-3 xl:grid-cols-[minmax(0,2.1fr)_minmax(235px,1fr)]">
              <div>
                <div className="mb-1.5 text-[10px] font-semibold text-slate-500">
                  {t('谱面调号（点击即生效）', 'Printed key (click to apply)')}
                </div>
                <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6" role="group" aria-label={t('谱面调号', 'Printed key')}>
                  {KEY_SIGNATURE_OPTIONS.map((option) => {
                    const selected = editingKey === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => changeEditingKey(option.value)}
                        className={cn(KEY_BUTTON_CLASS, selected ? KEY_BUTTON_ACTIVE : KEY_BUTTON_IDLE)}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-1.5 text-[10px] font-semibold text-slate-500">
                  {t('陶笛指法', 'Ocarina fingering')}
                </div>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('陶笛指法', 'Ocarina fingering')}>
                  <button
                    type="button"
                    aria-pressed={editingFollowsKey}
                    onClick={() => changeEditingFingering(undefined)}
                    className={cn(
                      'h-8 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300',
                      editingFollowsKey ? KEY_BUTTON_ACTIVE : KEY_BUTTON_IDLE
                    )}
                    title={t('1=C/F/G 时使用同名指法；其他调号使用 C 调指法', 'Use the matching fingering for C/F/G; otherwise use C fingering')}
                  >
                    {t('自动', 'Auto')}
                  </button>
                  {availableFingeringOptions.map((option) => {
                    const selected = editingFingering === option.value && !editingFollowsKey;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => changeEditingFingering(option.value)}
                        className={cn(
                          'h-8 rounded-lg border px-2 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300',
                          selected ? KEY_BUTTON_ACTIVE : KEY_BUTTON_IDLE
                        )}
                      >
                        {formatFingeringSystemLabel(option.value)}指法
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-[10px] leading-4 text-slate-500">
                  {editingFollowsKey
                    ? t(`自动生效：${formatFingeringSystemLabel(editingFingering)} 调指法`, `Auto uses ${formatFingeringSystemLabel(editingFingering)} fingering`)
                    : t(`手动指定：${formatFingeringSystemLabel(editingFingering)} 调指法`, `Manual: ${formatFingeringSystemLabel(editingFingering)} fingering`)}
                </p>
              </div>
            </div>

            {editingChange && (
              <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                <span className="text-[10px] leading-4 text-slate-400">
                  {t('修改即时保存到草稿；可用顶部“撤销”还原。', 'Changes apply immediately; use Undo in the toolbar to revert.')}
                </span>
                <button
                  type="button"
                  onClick={removeEditingChange}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[10px] font-medium text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-3 w-3" />
                  {t('移除这一处提示', 'Remove this hint')}
                </button>
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 rounded-b-2xl border-t border-slate-100 bg-slate-50/70 px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
          >
            {t('完成', 'Done')}
          </button>
        </div>
      </div>
    </div>
  );
}

function TonalityNode({
  caption,
  tone,
  active,
  onClick,
  ariaLabel,
}: {
  caption: string;
  tone: { keySignature: KeySignature; fingeringKey: FingeringSystem };
  active: boolean;
  onClick: () => void;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      aria-pressed={active}
      className={cn(
        'group flex shrink-0 items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300',
        active
          ? 'border-sky-400 bg-sky-50 shadow-[0_0_0_3px_rgba(14,165,233,0.12)]'
          : 'border-slate-200 bg-white hover:border-sky-300 hover:bg-sky-50/50'
      )}
    >
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="max-w-36 truncate text-[9px] font-medium leading-none text-slate-400 group-hover:text-sky-600">
          {caption}
        </span>
        <span className="flex items-baseline gap-1.5 leading-none">
          <span className="font-serif text-[14px] font-bold text-slate-800">
            {formatKeySignatureLabel(tone.keySignature)}
          </span>
          <span className="rounded bg-sky-100/80 px-1.5 py-0.5 text-[9px] font-semibold leading-none text-sky-700">
            {formatFingeringSystemLabel(tone.fingeringKey)}指法
          </span>
        </span>
      </span>
    </button>
  );
}
