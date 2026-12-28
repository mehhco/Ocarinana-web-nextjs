"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AudioLines, Pause, Play, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EyeIcon, EyeOffIcon, ImageIcon } from "@/components/ui/icons";
import { ScoreCanvas } from "@/components/editor/core/ScoreCanvas";
import { ScoreScaleControl } from "@/components/editor/core/ScoreScaleControl";
import { useScoreStore } from "@/components/editor/hooks/useScoreStore";
import { useScoreDisplayScale } from "@/components/editor/hooks/useScoreDisplayScale";
import { exportAsImage } from "@/components/editor/lib/exportUtils";
import { sendGAEvent } from "@/components/analytics/google-analytics";
import { useScorePlayback } from "@/lib/audio/useScorePlayback";
import { showError, showSuccess, showToast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { resolveTonalityAtPosition } from "@/lib/editor/tonality";
import type { ScoreDocument } from "@/lib/editor/types";

const PUBLIC_SCORE_VIEWER_DISPLAY_STORAGE_KEY = "ocarinana.publicScore.viewerDisplay";
const PLAYBACK_SPEED_OPTIONS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];

export type ViewerDisplayPreset = "native" | "teaching" | "performance";

interface ViewerDisplayPreferences {
  showLyrics: boolean;
  showFingering: boolean;
}

interface PublicScoreViewerProps {
  document: Partial<ScoreDocument>;
  /** 教学版/演奏版预设；native 时沿用旧的本地偏好逻辑 */
  displayPreset?: ViewerDisplayPreset;
}

function getDefaultViewerDisplayPreferences(document: Partial<ScoreDocument>): ViewerDisplayPreferences {
  return {
    showLyrics: document.settings?.showLyrics ?? false,
    showFingering: document.settings?.showFingering ?? true,
  };
}

function getPresetViewerDisplayPreferences(
  document: Partial<ScoreDocument>,
  preset: ViewerDisplayPreset
): ViewerDisplayPreferences | null {
  if (preset === "teaching") {
    return {
      showLyrics: document.settings?.showLyrics ?? false,
      showFingering: true,
    };
  }

  if (preset === "performance") {
    return {
      showLyrics: false,
      showFingering: false,
    };
  }

  return null;
}

function parseStoredViewerDisplayPreferences(value: string | null): ViewerDisplayPreferences | null {
  if (!value) return null;

  try {
    const parsed = JSON.parse(value) as Partial<ViewerDisplayPreferences>;

    if (typeof parsed.showLyrics !== "boolean" || typeof parsed.showFingering !== "boolean") {
      return null;
    }

    return {
      showLyrics: parsed.showLyrics,
      showFingering: parsed.showFingering,
    };
  } catch {
    return null;
  }
}

function getStoredViewerDisplayPreferences(): ViewerDisplayPreferences | null {
  try {
    return parseStoredViewerDisplayPreferences(window.localStorage.getItem(PUBLIC_SCORE_VIEWER_DISPLAY_STORAGE_KEY));
  } catch {
    return null;
  }
}

function storeViewerDisplayPreferences(preferences: ViewerDisplayPreferences) {
  try {
    window.localStorage.setItem(PUBLIC_SCORE_VIEWER_DISPLAY_STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    // Ignore storage failures; the current in-memory view state should still work.
  }
}

export function PublicScoreViewer({ document, displayPreset = "native" }: PublicScoreViewerProps) {
  const initialize = useScoreStore((state) => state.initialize);
  const title = useScoreStore((state) => state.document.title);
  const setExporting = useScoreStore((state) => state.setExporting);
  const isExporting = useScoreStore((state) => state.isExporting);
  const exportRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [displayScale, setDisplayScale] = useScoreDisplayScale();
  const [previewPosition, setPreviewPosition] = useState<{
    measureIndex: number;
    noteIndex: number;
  } | null>(null);
  const previewTimerRef = useRef<number | null>(null);
  const playback = useScorePlayback(document);
  const { previewNote } = playback;
  const [viewerDisplay, setViewerDisplay] = useState<ViewerDisplayPreferences>(() =>
    getPresetViewerDisplayPreferences(document, displayPreset) ??
    getDefaultViewerDisplayPreferences(document)
  );

  useEffect(() => {
    initialize(document);
    setViewerDisplay(
      getPresetViewerDisplayPreferences(document, displayPreset) ??
        getStoredViewerDisplayPreferences() ??
        getDefaultViewerDisplayPreferences(document)
    );
    setReady(true);
  }, [document, initialize, displayPreset]);

  const updateViewerDisplay = useCallback(
    (nextPreferences: ViewerDisplayPreferences) => {
      setViewerDisplay(nextPreferences);
      if (displayPreset === "native") {
        storeViewerDisplayPreferences(nextPreferences);
      }
    },
    [displayPreset]
  );

  const toggleLyrics = useCallback(() => {
    updateViewerDisplay({
      ...viewerDisplay,
      showLyrics: !viewerDisplay.showLyrics,
    });
  }, [updateViewerDisplay, viewerDisplay]);

  const toggleFingering = useCallback(() => {
    updateViewerDisplay({
      ...viewerDisplay,
      showFingering: !viewerDisplay.showFingering,
    });
  }, [updateViewerDisplay, viewerDisplay]);

  useEffect(
    () => () => {
      if (previewTimerRef.current) {
        window.clearTimeout(previewTimerRef.current);
      }
    },
    []
  );

  const handleNotePreview = useCallback(
    (measureIndex: number, noteIndex: number) => {
      const element = document.measures?.[measureIndex]?.elements?.[noteIndex];

      if (!element || element.type !== "note") return;

      const tone = resolveTonalityAtPosition(document, measureIndex, noteIndex);
      previewNote(
        element.value,
        Boolean(element.hasHighDot),
        Boolean(element.hasLowDot),
        undefined,
        tone.keySignature
      );
      setPreviewPosition({ measureIndex, noteIndex });

      if (previewTimerRef.current) {
        window.clearTimeout(previewTimerRef.current);
      }

      previewTimerRef.current = window.setTimeout(() => {
        setPreviewPosition(null);
      }, 400);
    },
    [document, previewNote]
  );

  const activePlayingPosition =
    playback.status === "playing" ? playback.position : previewPosition;
  const playButtonLabel =
    playback.status === "playing"
      ? "暂停"
      : playback.status === "paused"
        ? "继续"
        : "播放";

  const handleExport = useCallback(async () => {
    if (isExporting) return;

    setExporting(true);
    try {
      const response = await fetch("/api/guest-export-limit", {
        method: "POST",
      });
      const payload = await response.json().catch(() => null);

      if (!response.ok || !payload?.allowed) {
        showError(payload?.error || "今日导出次数已用完，请稍后再试。");
        return;
      }

      if (typeof payload.remaining === "number") {
        showToast(`今日还可导出 ${payload.remaining} 次`);
      }

      await new Promise<void>((resolve) => {
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => resolve());
        });
      });

      await exportAsImage(exportRef, title, {
        watermark: !payload?.canExportWithoutWatermark,
        scoreId: typeof document.scoreId === "string" ? document.scoreId : null,
      });
      sendGAEvent("score_export", "public_score", title);
      showSuccess(
        payload?.canExportWithoutWatermark
          ? "图片已导出"
          : "图片已导出（含二维码页脚，Plus 可去除）"
      );
    } catch (error) {
      console.error("Failed to export public score", error);
      showError(error instanceof Error ? error.message : "图片导出失败");
    } finally {
      setExporting(false);
    }
  }, [document.scoreId, isExporting, setExporting, title]);

  if (!ready) {
    return (
      <div className="flex min-h-[320px] items-center justify-center rounded-lg border bg-white text-sm text-muted-foreground dark:border-white/10 dark:bg-white/[0.045]">
        正在加载乐谱...
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-white/10 dark:bg-slate-950">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 dark:border-white/10 dark:bg-white/[0.045]">
        <div className="flex flex-wrap items-center gap-2">
          {playback.canPlay && (
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                onClick={playback.toggle}
                aria-label={playButtonLabel}
                className="h-8 bg-emerald-700 px-2.5 text-white hover:bg-emerald-800"
              >
                {playback.status === "playing" ? (
                  <Pause className="h-4 w-4" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
                {playButtonLabel}
              </Button>
              {playback.status !== "idle" && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={playback.stop}
                  aria-label="停止播放并回到开头"
                  title="停止播放并回到开头"
                  className="h-8 px-2.5"
                >
                  <Square className="h-3.5 w-3.5" />
                  停止
                </Button>
              )}
              <label className="flex items-center gap-1">
                <span className="hidden text-[11px] text-slate-400 sm:inline dark:text-slate-500">
                  速度
                </span>
                <select
                  aria-label="播放速度"
                  title="1× 表示谱面速度；可在这里调快或调慢"
                  value={playback.speed}
                  onChange={(event) => playback.setSpeed(Number(event.target.value))}
                  className="h-8 rounded-md border border-slate-300 bg-white px-1.5 text-xs font-medium text-slate-600 outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-white/15 dark:bg-white/10 dark:text-slate-200"
                >
                  {PLAYBACK_SPEED_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {value}× · {Math.round(playback.tempo * value)} BPM
                    </option>
                  ))}
                </select>
              </label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label="节拍器"
                aria-pressed={playback.metronomeEnabled}
                onClick={() =>
                  playback.setMetronomeEnabled(!playback.metronomeEnabled)
                }
                title={
                  playback.metronomeEnabled
                    ? "节拍器已开启，点击关闭"
                    : "开启节拍器：跟随当前拍号打拍，2/4、3/4、4/4 每拍一下；6/8 每小节六下，第 1、4 下重音"
                }
                className={cn(
                  "h-8 gap-1.5 px-2.5",
                  playback.metronomeEnabled
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-200"
                    : "text-slate-500 dark:text-slate-300"
                )}
              >
                <AudioLines className="h-3.5 w-3.5" aria-hidden="true" />
                节拍
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-pressed={playback.voiceMode === "solfege"}
                onClick={() =>
                  playback.setVoiceMode(
                    playback.voiceMode === "solfege" ? "tone" : "solfege"
                  )
                }
                title="用 AI 唱名（Qixuan / 绮萱童声）唱出每个音（比陶笛低八度）"
                className={cn(
                  "h-8 px-2.5",
                  playback.voiceMode === "solfege"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-200"
                    : "text-slate-500 dark:text-slate-300"
                )}
              >
                唱名
              </Button>
              <span className="hidden text-[11px] text-slate-400 sm:inline dark:text-slate-500">
                {playback.voiceMode === "solfege" ? "点音符听 AI 唱名" : "点音符可试听"}
              </span>
            </div>
          )}
          {displayPreset !== "native" && (
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-200">
              {displayPreset === "teaching" ? "教学版" : "演奏版"}
            </span>
          )}
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">显示</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-pressed={viewerDisplay.showLyrics}
            onClick={toggleLyrics}
            className={cn(
              "h-8 px-2.5",
              viewerDisplay.showLyrics
                ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-200"
                : "text-slate-500 dark:text-slate-300"
            )}
          >
            {viewerDisplay.showLyrics ? <EyeIcon className="h-4 w-4" /> : <EyeOffIcon className="h-4 w-4" />}
            歌词
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-pressed={viewerDisplay.showFingering}
            onClick={toggleFingering}
            className={cn(
              "h-8 px-2.5",
              viewerDisplay.showFingering
                ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-200"
                : "text-slate-500 dark:text-slate-300"
            )}
          >
            {viewerDisplay.showFingering ? <EyeIcon className="h-4 w-4" /> : <EyeOffIcon className="h-4 w-4" />}
            指法图
          </Button>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <ScoreScaleControl value={displayScale} onChange={setDisplayScale} />
          <Button size="sm" variant="outline" onClick={handleExport} disabled={isExporting}>
            <ImageIcon className="h-4 w-4" />
            {isExporting ? "导出中" : "导出图片"}
          </Button>
        </div>
      </div>
      <div className="h-[70vh] min-h-[520px] overflow-x-auto bg-white">
        <div className="h-full w-full">
          <ScoreCanvas
            exportRef={exportRef}
            readOnly
            displayScale={displayScale}
            showLyricsOverride={viewerDisplay.showLyrics}
            showFingeringOverride={viewerDisplay.showFingering}
            playingPosition={activePlayingPosition}
            onNotePreview={handleNotePreview}
          />
        </div>
      </div>
    </div>
  );
}
