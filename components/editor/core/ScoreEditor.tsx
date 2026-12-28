'use client';

import { useCallback, useEffect, memo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useScoreStore } from '../hooks/useScoreStore';
import { Toolbar } from './Toolbar';
import { ElementPanel } from './ElementPanel';
import { ScoreCanvas } from './ScoreCanvas';
import { EditorPlaybackBar } from './EditorPlaybackBar';
import { TonalityDialog } from './TonalityDialog';
import { MobileEditorHeader } from '../mobile/MobileEditorHeader';
import { MobileNoteBar } from '../mobile/MobileNoteBar';
import { MobileToolSheet } from '../mobile/MobileToolSheet';
import { ScoreSettingsSheet } from '../mobile/ScoreSettingsSheet';
import { createScoreInCloud, exportAsImage } from '../lib/exportUtils';
import { useAutoSave } from '../hooks/useAutoSave';
import { useGuestDraft } from '../hooks/useGuestDraft';
import { GuestSaveDialog } from '../overlay/GuestSaveDialog';
import { EDITOR_SCORE_DISPLAY_SCALE_STORAGE_KEY, useScoreDisplayScale } from '../hooks/useScoreDisplayScale';
import { shouldCreateNewScoreInCloud } from '@/lib/editor/cloud-save-policy';
import { clearGuestDraft, hasScoreContent, markGuestDraftPendingCloudSave } from '@/lib/editor/guest-draft';
import { resolveTonalityAtPosition } from '@/lib/editor/tonality';
import {
  BARLINE_SHORTCUTS,
  DURATION_SHORTCUTS,
  EDITOR_SHORTCUT_LABELS,
  isEditableShortcutTarget,
  matchesEditorShortcut,
} from '../lib/keyboardShortcuts';
import { showError, showSuccess, showToast } from '@/lib/toast';
import { useScorePlayback } from '@/lib/audio/useScorePlayback';
import { EditorLocaleProvider, useEditorT, type EditorLocale } from '../i18n/editor-locale';
import type { BarlineType, Duration, ScoreDocument } from '@/lib/editor/types';

interface ScoreEditorProps {
  initialDocument?: Partial<ScoreDocument>;
  scoreId?: string;
  allowCloudCreate?: boolean;
  backHref?: string;
  locale?: EditorLocale;
  /** 未登录试用模式：内容只落地到本机草稿，保存时引导登录而不是直接跳走 */
  guestMode?: boolean;
  /** 进入编辑器时恢复本机草稿（登录回跳后也要恢复，才能真正把草稿接回账号） */
  restoreGuestDraft?: boolean;
  /** 从登录页回跳后，自动把登录前的草稿保存到账号 */
  autoSaveGuestDraftOnLoad?: boolean;
}

const DURATION_SHORTCUT_ENTRIES = Object.entries(DURATION_SHORTCUTS) as Array<
  [Extract<Duration, '1/4' | '1/8' | '1/16' | '1/32'>, string]
>;
const BARLINE_SHORTCUT_ENTRIES = Object.entries(BARLINE_SHORTCUTS) as Array<[BarlineType, string]>;

function buildEditorReturnPath(): string {
  if (typeof window === 'undefined') {
    return '/editor';
  }

  const url = new URL(window.location.href);
  url.searchParams.set('save', '1');

  return `${url.pathname}${url.search}`;
}

export const ScoreEditor = memo(function ScoreEditor({
  locale = 'zh',
  ...props
}: ScoreEditorProps) {
  return (
    <EditorLocaleProvider locale={locale}>
      <ScoreEditorInner {...props} />
    </EditorLocaleProvider>
  );
});

const ScoreEditorInner = memo(function ScoreEditorInner({
  initialDocument,
  scoreId,
  allowCloudCreate = false,
  backHref,
  guestMode = false,
  restoreGuestDraft = guestMode,
  autoSaveGuestDraftOnLoad = false,
}: ScoreEditorProps) {
  const t = useEditorT();
  const router = useRouter();
  const [currentScoreId, setCurrentScoreId] = useState(scoreId);
  const document = useScoreStore((state) => state.document);
  const documentTitle = useScoreStore((state) => state.document.title);
  const setExporting = useScoreStore((state) => state.setExporting);
  const setSaving = useScoreStore((state) => state.setSaving);
  const setCloudScoreId = useScoreStore((state) => state.setCloudScoreId);
  const markAsSaved = useScoreStore((state) => state.markAsSaved);
  const getDocumentSnapshot = useScoreStore((state) => state.getDocumentSnapshot);
  const isExporting = useScoreStore((state) => state.isExporting);
  const playback = useScorePlayback(document);
  const { previewNote, setSpeed: setPlaybackSpeed, stop: stopPlayback } = playback;
  const updateSettings = useScoreStore((state) => state.updateSettings);
  const deleteSelectedElement = useScoreStore((state) => state.deleteSelectedElement);
  const updateNoteDuration = useScoreStore((state) => state.updateNoteDuration);
  const addBarline = useScoreStore((state) => state.addBarline);
  const addExtension = useScoreStore((state) => state.addExtension);
  const toggleAugmentationDot = useScoreStore((state) => state.toggleAugmentationDot);
  const toggleTieMode = useScoreStore((state) => state.toggleTieMode);
  const toggleBeamMode = useScoreStore((state) => state.toggleBeamMode);
  const scoreExportRef = useRef<HTMLDivElement>(null);
  const { isDirty, isSaving, saveNow } = useAutoSave(currentScoreId);
  const { status: guestDraftStatus, lastSavedAt: guestDraftSavedAt, persistNow } = useGuestDraft({
    restore: restoreGuestDraft,
    persist: guestMode,
    initialDocument,
    onRestore: () => {
      showToast(
        t('已恢复这台设备上未保存的草稿', 'Restored your unsaved draft from this device'),
        { duration: 5000 }
      );
    },
  });
  const [displayScale, setDisplayScale] = useScoreDisplayScale(EDITOR_SCORE_DISPLAY_SCALE_STORAGE_KEY);
  const [isMobileToolSheetOpen, setMobileToolSheetOpen] = useState(false);
  const [isScoreSettingsOpen, setScoreSettingsOpen] = useState(false);
  const [isTonalityEditorOpen, setTonalityEditorOpen] = useState(false);
  const [tonalityEditingTarget, setTonalityEditingTarget] = useState<'initial' | string | undefined>();
  const [isGuestSaveDialogOpen, setGuestSaveDialogOpen] = useState(false);
  const guestAutoSaveStartedRef = useRef(false);

  const handleRequestTonalityEditor = useCallback((target?: 'initial' | string) => {
    setTonalityEditingTarget(target);
    setTonalityEditorOpen(true);
  }, []);

  const handleAddTonalitySwitch = useCallback(() => {
    const store = useScoreStore.getState();
    const beforeCount = store.document.keyChanges?.length ?? 0;
    const changeId = store.addTonalityChangeAfterCursor();
    if (!changeId) {
      showToast(t('请先写一个音符，再点击“切换调号”', 'Add a note first, then click “Switch key”.'));
      return;
    }

    const afterCount = useScoreStore.getState().document.keyChanges?.length ?? 0;
    setTonalityEditingTarget(changeId);
    setTonalityEditorOpen(true);
    showToast(
      afterCount > beforeCount
        ? t('已插入新的调号切换，点新的调号即刻生效', 'New key switch inserted. Pick its new key to apply it.')
        : t('这里已有调号切换，已为你打开', 'A key switch already starts here; opened it.')
    );
  }, [t]);

  const handleNotePreview = useCallback(
    (measureIndex: number, noteIndex: number) => {
      const element = document.measures[measureIndex]?.elements[noteIndex];

      if (!element || element.type !== 'note') return;

      const tone = resolveTonalityAtPosition(document, measureIndex, noteIndex);
      previewNote(
        element.value,
        Boolean(element.hasHighDot),
        Boolean(element.hasLowDot),
        undefined,
        tone.keySignature
      );
    },
    [document, previewNote]
  );

  const handleApplyPlaybackTempo = useCallback(
    (nextTempo: number) => {
      stopPlayback();
      setPlaybackSpeed(1);
      updateSettings({ tempo: nextTempo });
      showToast(
        t(
          `已将谱面速度设为 ${nextTempo} BPM`,
          `Score tempo set to ${nextTempo} BPM`
        )
      );
    },
    [setPlaybackSpeed, stopPlayback, t, updateSettings]
  );

  useEffect(() => {
    setCurrentScoreId(scoreId);
  }, [scoreId]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || isEditableShortcutTarget(event.target)) {
        return;
      }

      let handled = true;

      const durationShortcut = DURATION_SHORTCUT_ENTRIES.find(([, shortcut]) => matchesEditorShortcut(event, shortcut));
      const barlineShortcut = BARLINE_SHORTCUT_ENTRIES.find(([, shortcut]) => matchesEditorShortcut(event, shortcut));

      if (matchesEditorShortcut(event, EDITOR_SHORTCUT_LABELS.deleteSelected)) {
        deleteSelectedElement();
      } else if (durationShortcut) {
        updateNoteDuration(durationShortcut[0]);
      } else if (barlineShortcut) {
        addBarline(barlineShortcut[0]);
      } else if (matchesEditorShortcut(event, EDITOR_SHORTCUT_LABELS.extension)) {
        addExtension();
      } else if (matchesEditorShortcut(event, EDITOR_SHORTCUT_LABELS.augmentationDot)) {
        toggleAugmentationDot();
      } else if (matchesEditorShortcut(event, EDITOR_SHORTCUT_LABELS.tieMode)) {
        toggleTieMode();
      } else if (matchesEditorShortcut(event, EDITOR_SHORTCUT_LABELS.beamMode)) {
        toggleBeamMode();
      } else {
        handled = false;
      }

      if (!handled) {
        return;
      }

      event.preventDefault();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    addBarline,
    addExtension,
    deleteSelectedElement,
    toggleAugmentationDot,
    toggleBeamMode,
    toggleTieMode,
    updateNoteDuration,
  ]);

  const reserveExport = useCallback(async () => {
    const response = await fetch('/api/guest-export-limit', {
      method: 'POST',
    });
    const payload = await response.json().catch(() => null);

    if (!response.ok || !payload?.allowed) {
      showError(
        t(
          payload?.error || '今日导出次数已用完，请稍后再试。',
          'Daily export limit reached. Please try again tomorrow.'
        )
      );
      return null;
    }

    if (typeof payload.remaining === 'number') {
      showToast(t(`今日还可导出 ${payload.remaining} 次`, `${payload.remaining} exports left today`));
    }

    return {
      canExportWithoutWatermark: Boolean(payload.canExportWithoutWatermark),
    };
  }, [t]);

  const handleExportImage = useCallback(async () => {
    if (isExporting) return;

    setExporting(true);

    try {
      const reservation = await reserveExport();
      if (!reservation) return;

      await new Promise<void>((resolve) => {
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => resolve());
        });
      });

      await exportAsImage(scoreExportRef, documentTitle, {
        watermark: !reservation.canExportWithoutWatermark,
      });
      showSuccess(
        reservation.canExportWithoutWatermark
          ? t('图片已导出', 'Image exported')
          : t(
              '图片已导出（含二维码页脚，Plus 可去除）',
              'Image exported (includes a QR footer — remove it with Plus)'
            )
      );
    } catch (error) {
      console.error('Failed to export score image', error);
      showError(error instanceof Error ? error.message : t('图片导出失败', 'Export failed'));
    } finally {
      setExporting(false);
    }
  }, [documentTitle, isExporting, reserveExport, setExporting, t]);

  const createCurrentDraftInCloud = useCallback(async () => {
    const document = getDocumentSnapshot();

    if (!shouldCreateNewScoreInCloud(document)) {
      return { success: true, skipped: true };
    }

    setSaving(true);

    try {
      const result = await createScoreInCloud(document);

      if (result.success && result.scoreId) {
        setCloudScoreId(result.scoreId);
        setCurrentScoreId(result.scoreId);
        router.replace(`/protected/editor/v2?scoreId=${encodeURIComponent(result.scoreId)}`, { scroll: false });
      }

      return result;
    } finally {
      setSaving(false);
    }
  }, [getDocumentSnapshot, router, setCloudScoreId, setSaving]);

  const goToAuth = useCallback(
    (target: 'login' | 'sign-up') => {
      persistNow();
      markGuestDraftPendingCloudSave();

      const next = encodeURIComponent(buildEditorReturnPath());
      const path = target === 'login' ? '/auth/login' : '/auth/sign-up';

      router.push(`${path}?next=${next}`);
    },
    [persistNow, router]
  );

  const openGuestSaveDialog = useCallback(() => {
    persistNow();
    setGuestSaveDialogOpen(true);
  }, [persistNow]);

  const handleManualSave = useCallback(async () => {
    if (guestMode || (!currentScoreId && !allowCloudCreate)) {
      openGuestSaveDialog();
      return;
    }

    const result = currentScoreId ? await saveNow() : await createCurrentDraftInCloud();

    if (result.success) {
      showSuccess(
        result.skipped
          ? t(
              '请先添加音符，或填写作词/作曲后再保存到云端',
              'Add some notes, or fill in the lyricist/composer before saving to the cloud'
            )
          : t('乐谱已保存', 'Score saved')
      );
      return;
    }

    showError(result.error || t('保存失败', 'Save failed'));
  }, [allowCloudCreate, createCurrentDraftInCloud, currentScoreId, guestMode, openGuestSaveDialog, saveNow, t]);

  const handleBack = useCallback(async () => {
    if (!backHref) return;

    if (!currentScoreId) {
      if (!guestMode && allowCloudCreate && shouldCreateNewScoreInCloud(getDocumentSnapshot())) {
        const result = await createCurrentDraftInCloud();

        if (!result.success || !result.scoreId) {
          showError(result.error || t('保存失败，请稍后重试', 'Save failed, please try again'));
          return;
        }
      } else {
        markAsSaved();
      }

      router.push(backHref);
      return;
    }

    if (isDirty) {
      const result = await saveNow();

      if (!result.success) {
        showError(result.error || t('保存失败，请稍后重试', 'Save failed, please try again'));
        return;
      }
    }

    router.push(backHref);
  }, [
    allowCloudCreate,
    backHref,
    createCurrentDraftInCloud,
    currentScoreId,
    getDocumentSnapshot,
    guestMode,
    isDirty,
    markAsSaved,
    router,
    saveNow,
    t,
  ]);

  useEffect(() => {
    if (!autoSaveGuestDraftOnLoad || guestMode || guestDraftStatus === 'pending' || guestAutoSaveStartedRef.current) {
      return;
    }

    guestAutoSaveStartedRef.current = true;

    if (!hasScoreContent(getDocumentSnapshot())) {
      return;
    }

    void (async () => {
      const result = await createCurrentDraftInCloud();

      if (result.success && result.scoreId) {
        clearGuestDraft();
        showSuccess(t('登录前的草稿已保存到你的账号', 'Your pre-login draft is now saved to your account'));
        return;
      }

      if (result.success && result.skipped) {
        showToast(
          t(
            '请先添加音符，或填写作词/作曲后再保存到云端',
            'Add some notes, or fill in the lyricist/composer before saving to the cloud'
          )
        );
        return;
      }

      showError(
        t('保存失败，草稿仍保存在本机，可再次点击保存', 'Save failed — your draft stays on this device, try saving again')
      );
    })();
  }, [
    autoSaveGuestDraftOnLoad,
    createCurrentDraftInCloud,
    getDocumentSnapshot,
    guestDraftStatus,
    guestMode,
    t,
  ]);

  return (
    <div className="mobile-editor flex h-full min-h-0 w-full flex-col overflow-hidden bg-slate-50">
      <MobileEditorHeader
        isDirty={isDirty}
        isSaving={isSaving}
        isExporting={isExporting}
        backHref={backHref}
        guestMode={guestMode}
        guestDraftSavedAt={guestDraftSavedAt}
        onBack={handleBack}
        onSave={handleManualSave}
        onExport={handleExportImage}
        onOpenSettings={() => setScoreSettingsOpen(true)}
      />

      <div className="hidden lg:block">
        <Toolbar
          isDirty={isDirty}
          isSaving={isSaving}
          cloudSaveAvailable={Boolean(currentScoreId) || allowCloudCreate || guestMode}
          guestMode={guestMode}
          backHref={backHref}
          displayScale={displayScale}
          onBack={handleBack}
          onExportImage={handleExportImage}
          onSave={handleManualSave}
          onDisplayScaleChange={setDisplayScale}
          onAddTonalitySwitch={handleAddTonalitySwitch}
        />
      </div>

      <div className="flex min-h-0 flex-1 justify-center overflow-hidden lg:px-3 lg:pb-3 lg:pt-1.5">
        <div className="flex h-full min-h-0 w-full overflow-hidden bg-white lg:w-[80vw] lg:min-w-[1000px] lg:rounded-lg lg:border lg:border-slate-200 lg:shadow-md">
          <div className="hidden h-full min-h-0 w-1/3 overflow-hidden border-r border-slate-200 bg-slate-50/50 lg:block">
            <ElementPanel />
          </div>
          <div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-white lg:w-2/3">
            <EditorPlaybackBar
              status={playback.status}
              canPlay={playback.canPlay}
              speed={playback.speed}
              tempo={playback.tempo}
              voiceMode={playback.voiceMode}
              metronomeEnabled={playback.metronomeEnabled}
              onToggle={playback.toggle}
              onStop={playback.stop}
              onSpeedChange={playback.setSpeed}
              onVoiceModeChange={playback.setVoiceMode}
              onMetronomeChange={playback.setMetronomeEnabled}
              onApplyTempo={handleApplyPlaybackTempo}
            />
            <div className="min-h-0 flex-1">
              <ScoreCanvas
                exportRef={scoreExportRef}
                displayScale={displayScale}
                playingPosition={
                  !isExporting && playback.status === 'playing' ? playback.position : null
                }
                onNotePreview={handleNotePreview}
                onRequestTonalityEditor={handleRequestTonalityEditor}
                onAddTonalitySwitch={handleAddTonalitySwitch}
              />
            </div>
          </div>
        </div>
      </div>

      <MobileNoteBar onOpenTools={() => setMobileToolSheetOpen(true)} />
      <MobileToolSheet open={isMobileToolSheetOpen} onClose={() => setMobileToolSheetOpen(false)} />
      <ScoreSettingsSheet open={isScoreSettingsOpen} onClose={() => setScoreSettingsOpen(false)} />
      <TonalityDialog
        open={isTonalityEditorOpen}
        initialTarget={tonalityEditingTarget}
        onClose={() => setTonalityEditorOpen(false)}
      />
      <GuestSaveDialog
        open={isGuestSaveDialogOpen}
        draftSavedToDevice={guestDraftStatus !== 'unavailable'}
        onClose={() => setGuestSaveDialogOpen(false)}
        onLogin={() => goToAuth('login')}
        onSignUp={() => goToAuth('sign-up')}
      />
    </div>
  );
});
