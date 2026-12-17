"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Minus, Play, Plus, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { trackEvent } from "@/lib/analytics/track";
import {
  calculateTapTempo,
  clampMetronomeBpm,
  getBeatAccentMap,
  getBeatIntervalSeconds,
  getMetronomeMeter,
  MAX_METRONOME_BPM,
  METRONOME_METERS,
  MIN_METRONOME_BPM,
  type MetronomeMeterValue,
} from "@/lib/tools/metronome";

const SCHEDULE_AHEAD_SECONDS = 0.12;
const SCHEDULER_INTERVAL_MS = 25;

function scheduleClick(
  context: AudioContext,
  time: number,
  accent: boolean
) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();

  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(accent ? 1320 : 880, time);

  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(accent ? 0.24 : 0.14, time + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.06);

  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(time);
  oscillator.stop(time + 0.08);
}

export function Metronome() {
  const [bpm, setBpm] = useState(100);
  const [bpmInput, setBpmInput] = useState("100");
  const [meterValue, setMeterValue] = useState<MetronomeMeterValue>("4/4");
  const [isRunning, setIsRunning] = useState(false);
  const [activeBeat, setActiveBeat] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tapCount, setTapCount] = useState(0);
  const [tapBpm, setTapBpm] = useState<number | null>(null);

  const audioContextRef = useRef<AudioContext | null>(null);
  const schedulerRef = useRef<number | null>(null);
  const visualTimersRef = useRef<Set<number>>(new Set());
  const nextNoteTimeRef = useRef(0);
  const nextBeatRef = useRef(0);
  const isRunningRef = useRef(false);
  const bpmRef = useRef(bpm);
  const meterRef = useRef(getMetronomeMeter(meterValue));
  const tapTimesRef = useRef<number[]>([]);

  const meter = getMetronomeMeter(meterValue);
  const accents = useMemo(() => getBeatAccentMap(meter), [meter]);

  useEffect(() => {
    bpmRef.current = bpm;
  }, [bpm]);

  useEffect(() => {
    meterRef.current = getMetronomeMeter(meterValue);

    if (isRunningRef.current) {
      nextBeatRef.current = 0;
      setActiveBeat(null);
    }
  }, [meterValue]);

  const scheduler = useCallback(() => {
    const context = audioContextRef.current;

    if (!context) return;

    while (
      nextNoteTimeRef.current <
      context.currentTime + SCHEDULE_AHEAD_SECONDS
    ) {
      const currentMeter = meterRef.current;
      const beat =
        nextBeatRef.current % currentMeter.beatsPerMeasure;
      const accent = currentMeter.accentBeats.includes(beat);
      const beatTime = nextNoteTimeRef.current;

      scheduleClick(context, beatTime, accent);

      const delay = Math.max(
        0,
        (beatTime - context.currentTime) * 1000
      );
      const beatSnapshot = beat;
      const timer = window.setTimeout(() => {
        visualTimersRef.current.delete(timer);
        setActiveBeat(beatSnapshot);
      }, delay);
      visualTimersRef.current.add(timer);

      nextNoteTimeRef.current += getBeatIntervalSeconds(bpmRef.current);
      nextBeatRef.current += 1;
    }
  }, []);

  const stop = useCallback(() => {
    isRunningRef.current = false;
    setIsRunning(false);
    setActiveBeat(null);

    if (schedulerRef.current !== null) {
      window.clearInterval(schedulerRef.current);
      schedulerRef.current = null;
    }

    visualTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    visualTimersRef.current.clear();
    nextBeatRef.current = 0;

    const context = audioContextRef.current;
    audioContextRef.current = null;

    if (context && context.state !== "closed") {
      void context.close();
    }
  }, []);

  useEffect(() => {
    const visualTimers = visualTimersRef.current;

    return () => {
      isRunningRef.current = false;

      if (schedulerRef.current !== null) {
        window.clearInterval(schedulerRef.current);
      }

      visualTimers.forEach((timer) => window.clearTimeout(timer));

      const context = audioContextRef.current;

      if (context && context.state !== "closed") {
        void context.close();
      }
    };
  }, []);

  const start = useCallback(async () => {
    if (isRunningRef.current) return;

    setError(null);

    const audioWindow = window as typeof window & {
      webkitAudioContext?: typeof AudioContext;
    };
    const AudioContextClass =
      window.AudioContext ?? audioWindow.webkitAudioContext;

    if (!AudioContextClass) {
      setError("当前浏览器不支持 Web Audio，请换用 Chrome、Edge 或 Safari。");
      return;
    }

    try {
      const context = new AudioContextClass();
      await context.resume();

      audioContextRef.current = context;
      nextNoteTimeRef.current = context.currentTime + 0.08;
      nextBeatRef.current = 0;
      isRunningRef.current = true;
      setIsRunning(true);

      scheduler();
      schedulerRef.current = window.setInterval(
        scheduler,
        SCHEDULER_INTERVAL_MS
      );

      trackEvent("metronome_start", {
        label: `${bpmRef.current} BPM ${meterRef.current.value}`,
      });
    } catch {
      isRunningRef.current = false;
      setIsRunning(false);
      setError("节拍器启动失败，请检查浏览器是否允许播放声音。");
    }
  }, [scheduler]);

  const applyBpm = useCallback((nextBpm: number) => {
    const clamped = clampMetronomeBpm(nextBpm, bpmRef.current);
    setBpm(clamped);
    setBpmInput(String(clamped));
  }, []);

  const resetTapTempo = useCallback(() => {
    tapTimesRef.current = [];
    setTapCount(0);
    setTapBpm(null);
  }, []);

  const applyManualBpm = useCallback(
    (nextBpm: number) => {
      applyBpm(nextBpm);
      resetTapTempo();
    },
    [applyBpm, resetTapTempo]
  );

  const commitBpmInput = useCallback(() => {
    applyManualBpm(clampMetronomeBpm(bpmInput, bpmRef.current));
  }, [applyManualBpm, bpmInput]);

  const handleTap = useCallback(() => {
    const now = performance.now();
    const previous = tapTimesRef.current[tapTimesRef.current.length - 1];
    const nextTaps =
      previous !== undefined && now - previous > 2000
        ? [now]
        : [...tapTimesRef.current, now].slice(-8);

    tapTimesRef.current = nextTaps;
    setTapCount(nextTaps.length);

    const nextBpm = calculateTapTempo(nextTaps);

    if (nextBpm !== null) {
      applyBpm(nextBpm);
      setTapBpm(nextBpm);
    } else {
      setTapBpm(null);
    }
  }, [applyBpm]);

  const tapFeedback =
    tapCount === 0
      ? "点第一下开始计时。"
      : tapCount === 1
        ? "已记录第 1 下，再点 3 下。"
        : tapBpm === null
          ? "继续点几下，工具正在收集点击间隔。"
          : tapCount >= 8
            ? `已记录最近 8 下，测得约 ${tapBpm} BPM。继续点会按最近 8 下更新；停 2 秒后重新开始。`
            : tapCount < 4
              ? `已点 ${tapCount} 下，测得约 ${tapBpm} BPM。再点 1–2 下会更稳；停 2 秒后重新开始。`
              : `已点 ${tapCount} 下，测得约 ${tapBpm} BPM。继续点会继续修正；停 2 秒后重新开始。`;

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/[0.045] md:p-6">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-5 dark:border-white/10 dark:bg-white/[0.03]">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-zinc-950 dark:text-white">
              速度
            </p>
            <span className="text-xs text-zinc-400 dark:text-slate-500">
              {MIN_METRONOME_BPM}–{MAX_METRONOME_BPM} BPM
            </span>
          </div>

          <div className="mt-5 flex items-baseline justify-center gap-2">
            <span className="text-6xl font-extrabold tabular-nums tracking-tight text-zinc-950 dark:text-white">
              {bpm}
            </span>
            <span className="text-sm font-semibold text-zinc-500 dark:text-zinc-400">
              BPM
            </span>
          </div>

          <input
            type="range"
            min={MIN_METRONOME_BPM}
            max={MAX_METRONOME_BPM}
            step={1}
            value={bpm}
            aria-label="速度（BPM）"
            onChange={(event) => applyManualBpm(Number(event.target.value))}
            className="mt-5 w-full accent-emerald-700 dark:accent-emerald-400"
          />

          <div className="mt-4 flex items-center justify-center gap-2">
            <button
              type="button"
              aria-label="速度减 1"
              onClick={() => applyManualBpm(bpm - 1)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-600 transition-colors hover:border-emerald-600 hover:text-emerald-800 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:border-emerald-300/60 dark:hover:text-emerald-200"
            >
              <Minus className="h-4 w-4" />
            </button>
            <input
              type="number"
              min={MIN_METRONOME_BPM}
              max={MAX_METRONOME_BPM}
              inputMode="numeric"
              aria-label="速度数值"
              value={bpmInput}
              onChange={(event) => {
                const nextInput = event.target.value;
                setBpmInput(nextInput);

                const parsed = Number.parseInt(nextInput, 10);
                if (
                  Number.isFinite(parsed) &&
                  parsed >= MIN_METRONOME_BPM &&
                  parsed <= MAX_METRONOME_BPM
                ) {
                  applyManualBpm(parsed);
                }
              }}
              onBlur={commitBpmInput}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  commitBpmInput();
                  event.currentTarget.blur();
                }
              }}
              className="h-9 w-20 rounded-md border border-zinc-200 bg-white px-2 text-center text-sm font-semibold tabular-nums text-zinc-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 dark:border-white/10 dark:bg-white/[0.04] dark:text-white"
            />
            <button
              type="button"
              aria-label="速度加 1"
              onClick={() => applyManualBpm(bpm + 1)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-600 transition-colors hover:border-emerald-600 hover:text-emerald-800 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:border-emerald-300/60 dark:hover:text-emerald-200"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {[60, 80, 100, 120, 140].map((preset) => (
              <button
                key={preset}
                type="button"
                aria-label={`设为 ${preset} BPM`}
                onClick={() => applyManualBpm(preset)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  bpm === preset
                    ? "border-emerald-700 bg-emerald-700 text-white"
                    : "border-zinc-200 bg-white text-zinc-600 hover:border-emerald-600 hover:text-emerald-800 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:border-emerald-300/60 dark:hover:text-emerald-200"
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="mt-5 rounded-lg border border-emerald-900/10 bg-emerald-50/40 p-3.5 dark:border-emerald-300/15 dark:bg-emerald-400/[0.04]">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-zinc-900 dark:text-white">
                  不知道速度设多少？点几下就能测
                </p>
                <p
                  id="tap-tempo-help"
                  className="mt-1 text-[11px] leading-5 text-zinc-600 dark:text-zinc-300"
                >
                  按你想练的节奏，连续点下面按钮 4
                  下。工具会按你点击的间隔自动算出速度（BPM =
                  每分钟拍数，120 BPM 约每秒 2 拍）；停 2 秒后再点会重新开始。
                </p>
              </div>
              <button
                type="button"
                onClick={handleTap}
                aria-describedby="tap-tempo-help tap-tempo-feedback"
                title="按自己的节奏连续点几下，工具会自动算出 BPM"
                className="inline-flex flex-none items-center justify-center rounded-md border border-emerald-700/20 bg-white px-4 py-2.5 text-sm font-semibold text-emerald-800 shadow-sm transition-colors hover:border-emerald-700 hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-emerald-300/30 dark:bg-white/[0.06] dark:text-emerald-200 dark:hover:border-emerald-300 dark:hover:bg-emerald-400/10"
              >
                点这里测速度
              </button>
            </div>
            <p
              id="tap-tempo-feedback"
              aria-live="polite"
              className="mt-2 text-[11px] leading-5 text-zinc-500 dark:text-zinc-400"
            >
              {tapFeedback}
            </p>
          </div>
        </section>

        <section className="flex flex-col rounded-xl border border-zinc-200 bg-zinc-50/70 p-5 dark:border-white/10 dark:bg-white/[0.03]">
          <p className="text-sm font-semibold text-zinc-950 dark:text-white">
            拍号
          </p>
          <div
            className="mt-3 inline-flex w-fit rounded-full border border-zinc-200 bg-white p-1 dark:border-white/10 dark:bg-white/[0.04]"
            role="group"
            aria-label="选择拍号"
          >
            {METRONOME_METERS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={meterValue === option.value}
                onClick={() => setMeterValue(option.value)}
                className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  meterValue === option.value
                    ? "bg-emerald-700 text-white shadow-sm"
                    : "text-zinc-600 hover:text-zinc-950 dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs leading-6 text-zinc-500 dark:text-zinc-400">
            {meter.description}
          </p>

          <div className="mt-6 flex flex-1 flex-col items-center justify-center">
            <div
              className="flex min-h-20 flex-wrap items-center justify-center gap-3"
              aria-hidden="true"
            >
              {accents.map((isAccent, index) => {
                const isActive = isRunning && activeBeat === index;

                return (
                  <span
                    key={index}
                    className={`flex h-12 w-12 items-center justify-center rounded-full border text-sm font-semibold transition-all duration-75 ${
                      isActive
                        ? isAccent
                          ? "scale-110 border-emerald-700 bg-emerald-700 text-white shadow-lg"
                          : "scale-105 border-emerald-500 bg-emerald-100 text-emerald-900 dark:border-emerald-300/50 dark:bg-emerald-400/15 dark:text-emerald-100"
                        : "border-zinc-200 bg-white text-zinc-400 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-500"
                    }`}
                  >
                    {index + 1}
                  </span>
                );
              })}
            </div>
            <p className="mt-4 text-xs font-medium tabular-nums text-zinc-500 dark:text-zinc-400">
              {isRunning && activeBeat !== null
                ? `第 ${activeBeat + 1} 拍 / 共 ${meter.beatsPerMeasure} 拍`
                : "点击开始后，圆圈会跟着节拍走动"}
            </p>
          </div>

          <div className="mt-6">
            <Button
              type="button"
              className="h-12 w-full bg-emerald-700 px-5 text-white hover:bg-emerald-800"
              onClick={isRunning ? stop : start}
            >
              {isRunning ? (
                <>
                  <Square className="h-4 w-4" />
                  停止
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  开始
                </>
              )}
            </Button>
            {error ? (
              <p className="mt-3 text-xs leading-6 text-red-600 dark:text-red-300">
                {error}
              </p>
            ) : null}
            <p className="mt-3 text-center text-[11px] leading-5 text-zinc-400 dark:text-slate-500">
              节拍声只在本机播放，不会上传录音。
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
