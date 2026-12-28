'use client';

import { AudioLines, Pause, Play, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { PlaybackVoiceMode } from '@/lib/audio/solfege';
import type { PlaybackStatus } from '@/lib/audio/useScorePlayback';
import { useEditorT } from '../i18n/editor-locale';
import {
  getTempoToApplyFromPlayback,
  MAX_EDITOR_TEMPO,
  MIN_EDITOR_TEMPO,
} from '../lib/tempoInput';

const PLAYBACK_SPEED_OPTIONS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];

interface EditorPlaybackBarProps {
  status: PlaybackStatus;
  canPlay: boolean;
  speed: number;
  tempo: number;
  voiceMode: PlaybackVoiceMode;
  metronomeEnabled: boolean;
  onToggle: () => void;
  onStop: () => void;
  onSpeedChange: (speed: number) => void;
  onVoiceModeChange: (mode: PlaybackVoiceMode) => void;
  onMetronomeChange: (enabled: boolean) => void;
  onApplyTempo: (tempo: number) => void;
}

export function EditorPlaybackBar({
  status,
  canPlay,
  speed,
  tempo,
  voiceMode,
  metronomeEnabled,
  onToggle,
  onStop,
  onSpeedChange,
  onVoiceModeChange,
  onMetronomeChange,
  onApplyTempo,
}: EditorPlaybackBarProps) {
  const t = useEditorT();
  const isPlaying = status === 'playing';
  const effectiveTempo = Math.round(tempo * speed);
  const tempoToApply = getTempoToApplyFromPlayback(tempo, speed);
  const hasTempoChange = effectiveTempo !== tempo;
  const tempoApplyOutOfRangeMessage =
    hasTempoChange && tempoToApply === null
      ? effectiveTempo < MIN_EDITOR_TEMPO
        ? t(
            `无法填入：当前试听折算为 ${effectiveTempo} BPM，低于谱面速度下限 ${MIN_EDITOR_TEMPO} BPM。`,
            `Can't apply: playback equals ${effectiveTempo} BPM, below the score minimum of ${MIN_EDITOR_TEMPO} BPM.`
          )
        : t(
            `无法填入：当前试听折算为 ${effectiveTempo} BPM，高于谱面速度上限 ${MAX_EDITOR_TEMPO} BPM。`,
            `Can't apply: playback equals ${effectiveTempo} BPM, above the score maximum of ${MAX_EDITOR_TEMPO} BPM.`
          )
      : null;
  const applyTempoLabel =
    tempoToApply !== null
      ? t(
          `把 ${tempoToApply} BPM 填入谱面速度`,
          `Use ${tempoToApply} BPM as the score tempo`
        )
      : tempoApplyOutOfRangeMessage ?? '';
  const applyTempoTitle =
    tempoToApply !== null
      ? t(
          `把 ${tempoToApply} BPM 填为谱面速度，并把试听倍速恢复为 1×`,
          `Set the score tempo to ${tempoToApply} BPM and reset playback speed to 1×`
        )
      : tempoApplyOutOfRangeMessage ?? '';
  const playLabel = isPlaying
    ? t('暂停', 'Pause')
    : status === 'paused'
      ? t('继续', 'Resume')
      : t('播放', 'Play');
  const metronomeTitle = metronomeEnabled
    ? t('节拍器已开启，点击关闭', 'Metronome is on — click to turn it off')
    : t(
        '开启节拍器：跟随当前拍号打拍，2/4、3/4、4/4 每拍一下；6/8 每小节六下，第 1、4 下重音',
        'Turn on the metronome: one click per beat in 2/4, 3/4 and 4/4; six eighth-note clicks in 6/8 with accents on 1 and 4'
      );

  return (
    <div
      className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-slate-200 bg-slate-50/80 px-2.5 py-2"
      role="region"
      aria-label={t('乐谱试听', 'Score playback')}
    >
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          size="sm"
          onClick={onToggle}
          disabled={!canPlay}
          title={
            canPlay
              ? undefined
              : t('添加音符后即可播放', 'Add notes to play the score')
          }
          className="h-8 gap-1.5 rounded-full bg-emerald-700 px-3 text-white shadow-sm hover:bg-emerald-800 disabled:bg-slate-300 disabled:text-slate-500 disabled:opacity-100 disabled:shadow-none"
        >
          {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          {playLabel}
        </Button>
        {status !== 'idle' && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onStop}
            aria-label={t('停止播放并回到开头', 'Stop playback and return to the start')}
            title={t('停止播放并回到开头', 'Stop playback and return to the start')}
            className="h-8 gap-1.5 rounded-full bg-white px-3 text-xs"
          >
            <Square className="h-3.5 w-3.5" />
            {t('停止', 'Stop')}
          </Button>
        )}
      </div>

      <span
        className={cn(
          'min-w-0 flex-1 truncate text-[11px] text-slate-500',
          canPlay && 'hidden md:block'
        )}
      >
        {canPlay
          ? isPlaying
            ? t('正在播放，当前音符会高亮', 'Playing — the current note is highlighted')
            : t('试听整首乐谱，点击音符也可以单独试听', 'Play the whole score, or click a note to preview it')
          : t('添加音符后即可播放试听', 'Add notes to play back your score')}
      </span>

      {canPlay && (
        <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
          <label className="flex items-center gap-1 text-[11px] text-slate-500">
            <span className="hidden sm:inline">{t('速度', 'Speed')}</span>
            <select
              aria-label={t('播放速度', 'Playback speed')}
              title={t(
                '1× 表示谱面速度；可在这里调快或调慢',
                '1× follows the score tempo; adjust here to slow down or speed up'
              )}
              value={speed}
              onChange={(event) => onSpeedChange(Number(event.target.value))}
              className="h-8 rounded-full border border-slate-200 bg-white px-2 text-xs font-medium text-slate-600 outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              {PLAYBACK_SPEED_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}× · {Math.round(tempo * option)} BPM
                </option>
              ))}
            </select>
          </label>
          {hasTempoChange && (
            <div className="relative z-10">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={tempoToApply === null}
                onClick={() => {
                  if (tempoToApply !== null) onApplyTempo(tempoToApply);
                }}
                aria-label={applyTempoLabel}
                title={applyTempoTitle}
                className="h-8 rounded-full border-emerald-200 bg-emerald-50 px-2.5 text-xs text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
              >
                {t('填入速度', 'Use tempo')}
              </Button>
              {tempoApplyOutOfRangeMessage && (
                <p
                  role="status"
                  className="absolute right-0 top-full z-30 mt-1.5 w-max max-w-[250px] rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] leading-4 text-amber-800 shadow-md"
                >
                  {tempoApplyOutOfRangeMessage}
                </p>
              )}
            </div>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label={t('节拍器', 'Metronome')}
            aria-pressed={metronomeEnabled}
            onClick={() => onMetronomeChange(!metronomeEnabled)}
            title={metronomeTitle}
            className={cn(
              'h-8 gap-1.5 rounded-full px-2.5 text-xs',
              metronomeEnabled
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800'
                : 'bg-white text-slate-500'
            )}
          >
            <AudioLines className="h-3.5 w-3.5" aria-hidden="true" />
            {t('节拍', 'Metronome')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-pressed={voiceMode === 'solfege'}
            onClick={() =>
              onVoiceModeChange(voiceMode === 'solfege' ? 'tone' : 'solfege')
            }
            title={t(
              '切换陶笛音色 / AI 唱名',
              'Switch between ocarina tone and AI solfege'
            )}
            className={cn(
              'h-8 rounded-full px-2.5 text-xs',
              voiceMode === 'solfege'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800'
                : 'bg-white text-slate-500'
            )}
          >
            {t('唱名', 'Solfege')}
          </Button>
        </div>
      )}

    </div>
  );
}
