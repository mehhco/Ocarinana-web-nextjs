"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { trackEvent } from "@/lib/analytics/track";
import {
  detectPitchFromTimeDomain,
  frequencyToNoteReading,
  type NoteReading,
} from "@/lib/tools/pitch-detection";

const ANALYSER_FFT_SIZE = 2048;
const DETECTION_INTERVAL_MS = 120;
const MIN_CONFIDENCE = 0.78;
const IN_TUNE_CENTS = 5;
const SILENCE_RESET_MS = 800;

const REFERENCE_NOTES = [
  { label: "A4", frequency: 440, description: "标准音" },
  { label: "C5", frequency: 523.25, description: "中音 C" },
  { label: "C6", frequency: 1046.5, description: "高音 C" },
] as const;

type TunerStatus = "idle" | "starting" | "listening";

interface ReferenceNote {
  label: string;
  frequency: number;
  description: string;
}

function getMicrophoneErrorMessage(error: unknown): string {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    return "麦克风需要在 HTTPS 或 localhost 下使用，请换到安全连接后重试。";
  }

  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError" || error.name === "SecurityError") {
      return "没有麦克风权限。请点击地址栏左侧的站点图标，把麦克风设为允许后重试。";
    }
    if (error.name === "NotFoundError") {
      return "没有找到可用的麦克风，请检查设备连接。";
    }
    if (error.name === "NotReadableError") {
      return "麦克风被其它程序占用，请关闭占用麦克风的应用后重试。";
    }
    if (error.name === "OverconstrainedError") {
      return "当前麦克风不支持页面请求的音频参数，请换一个输入设备。";
    }
  }

  return "无法打开麦克风。请确认浏览器允许访问麦克风，并重试。";
}

function getAudioContextClass(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;

  const audioWindow = window as typeof window & {
    webkitAudioContext?: typeof AudioContext;
  };

  return window.AudioContext ?? audioWindow.webkitAudioContext ?? null;
}

function getCentsLabel(cents: number): string {
  if (Math.abs(cents) <= IN_TUNE_CENTS) return "音准很好";
  return cents > 0 ? "偏高" : "偏低";
}

export function OcarinaTuner() {
  const [status, setStatus] = useState<TunerStatus>("idle");
  const [reading, setReading] = useState<NoteReading | null>(null);
  const [error, setError] = useState<string | null>(null);

  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectionIntervalRef = useRef<number | null>(null);
  const isListeningRef = useRef(false);
  const isStartingRef = useRef(false);
  const isMountedRef = useRef(true);
  const referenceContextRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
      isListeningRef.current = false;
      isStartingRef.current = false;

      if (detectionIntervalRef.current !== null) {
        window.clearInterval(detectionIntervalRef.current);
        detectionIntervalRef.current = null;
      }

      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      sourceNodeRef.current?.disconnect();
      sourceNodeRef.current = null;
      analyserRef.current = null;

      const context = audioContextRef.current;
      audioContextRef.current = null;

      if (context && context.state !== "closed") {
        void context.close();
      }

      const referenceContext = referenceContextRef.current;
      referenceContextRef.current = null;

      if (referenceContext && referenceContext.state !== "closed") {
        void referenceContext.close();
      }
    };
  }, []);

  const releaseMicrophone = useCallback(() => {
    if (detectionIntervalRef.current !== null) {
      window.clearInterval(detectionIntervalRef.current);
      detectionIntervalRef.current = null;
    }

    isListeningRef.current = false;
    isStartingRef.current = false;

    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    sourceNodeRef.current?.disconnect();
    sourceNodeRef.current = null;
    analyserRef.current = null;

    const context = audioContextRef.current;
    audioContextRef.current = null;

    if (context && context.state !== "closed") {
      void context.close();
    }
  }, []);

  const stopListening = useCallback(() => {
    releaseMicrophone();
    setStatus("idle");
    setReading(null);
  }, [releaseMicrophone]);

  const startListening = useCallback(async () => {
    if (isListeningRef.current || isStartingRef.current) return;

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError(
        "当前浏览器不支持麦克风采集，请使用最新版 Chrome、Edge 或 Safari。"
      );
      return;
    }

    const AudioContextClass = getAudioContextClass();

    if (!AudioContextClass) {
      setError("当前浏览器不支持 Web Audio，请换一个浏览器后重试。");
      return;
    }

    if (referenceContextRef.current) {
      const previousReference = referenceContextRef.current;
      referenceContextRef.current = null;
      if (previousReference.state !== "closed") {
        void previousReference.close();
      }
    }

    isStartingRef.current = true;
    setStatus("starting");
    setError(null);
    setReading(null);

    let stream: MediaStream | null = null;
    let context: AudioContext | null = null;

    try {
      context = new AudioContextClass();
      void context.resume();

      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });

      if (!isMountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        if (context.state !== "closed") void context.close();
        return;
      }

      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = ANALYSER_FFT_SIZE;
      analyser.smoothingTimeConstant = 0;
      source.connect(analyser);

      audioContextRef.current = context;
      sourceNodeRef.current = source;
      analyserRef.current = analyser;
      streamRef.current = stream;
      isListeningRef.current = true;
      isStartingRef.current = false;
      setStatus("listening");

      const buffer = new Float32Array(analyser.fftSize);
      let lastPitchAt = 0;

      detectionIntervalRef.current = window.setInterval(() => {
        if (!isListeningRef.current) return;

        analyser.getFloatTimeDomainData(buffer);

        const detection = detectPitchFromTimeDomain(
          buffer,
          context?.sampleRate ?? 0
        );
        const now = performance.now();

        if (
          detection &&
          detection.confidence >= MIN_CONFIDENCE &&
          isMountedRef.current
        ) {
          const nextReading = frequencyToNoteReading(detection.frequency);

          if (nextReading) {
            setReading(nextReading);
            lastPitchAt = now;
          }
        } else if (
          lastPitchAt > 0 &&
          now - lastPitchAt > SILENCE_RESET_MS &&
          isMountedRef.current
        ) {
          setReading(null);
        }
      }, DETECTION_INTERVAL_MS);

      trackEvent("tuner_start", { label: "microphone" });
    } catch (caughtError) {
      stream?.getTracks().forEach((track) => track.stop());

      if (context && context.state !== "closed") {
        void context.close();
      }

      if (isMountedRef.current) {
        isStartingRef.current = false;
        isListeningRef.current = false;
        setStatus("idle");
        setError(getMicrophoneErrorMessage(caughtError));
      }
    }
  }, []);

  const playReferenceTone = useCallback((reference: ReferenceNote) => {
    const AudioContextClass = getAudioContextClass();

    if (!AudioContextClass) {
      setError("当前浏览器不支持 Web Audio，无法播放参考音。");
      return;
    }

    const previous = referenceContextRef.current;
    referenceContextRef.current = null;

    if (previous && previous.state !== "closed") {
      void previous.close();
    }

    try {
      const context = new AudioContextClass();
      referenceContextRef.current = context;
      void context.resume();

      const start = context.currentTime + 0.03;
      const oscillator = context.createOscillator();
      const gain = context.createGain();

      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(reference.frequency, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.22, start + 0.03);
      gain.gain.setValueAtTime(0.22, start + 1.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.45);

      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + 1.5);
      oscillator.onended = () => {
        if (referenceContextRef.current === context) {
          referenceContextRef.current = null;
          if (context.state !== "closed") {
            void context.close();
          }
        }
      };

      trackEvent("tuner_reference_play", {
        label: `${reference.label} ${reference.frequency}Hz`,
      });
    } catch {
      setError("参考音播放失败，请检查浏览器是否允许播放声音。");
    }
  }, []);

  const isListening = status === "listening";
  const isStarting = status === "starting";
  const inTune = reading ? Math.abs(reading.cents) <= IN_TUNE_CENTS : false;
  const clampedCents = reading
    ? Math.max(-50, Math.min(50, reading.cents))
    : 0;

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/[0.045] md:p-6">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <section className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-5 dark:border-white/10 dark:bg-white/[0.03]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">
              麦克风测音
            </h2>
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200">
              音频只在本机处理
            </span>
          </div>

          <div className="mt-6 flex flex-col items-center">
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-zinc-400 dark:text-slate-500">
              {reading ? "当前音高" : isListening ? "正在听…" : "准备就绪"}
            </p>
            <div className="mt-3 flex min-h-[8.5rem] items-center justify-center">
              {reading ? (
                <div className="text-center">
                  <p
                    className={`text-7xl font-extrabold leading-none tracking-tight ${
                      inTune
                        ? "text-emerald-700 dark:text-emerald-300"
                        : "text-zinc-950 dark:text-white"
                    }`}
                  >
                    {reading.noteName}
                    <span className="text-4xl font-bold">
                      {reading.octave}
                    </span>
                  </p>
                  <p className="mt-3 text-sm font-medium tabular-nums text-zinc-600 dark:text-zinc-300">
                    {reading.frequency.toFixed(1)} Hz ·{" "}
                    {reading.cents > 0 ? "+" : ""}
                    {reading.cents} 音分 · {getCentsLabel(reading.cents)}
                  </p>
                </div>
              ) : (
                <p className="max-w-sm text-center text-sm leading-7 text-zinc-500 dark:text-zinc-400">
                  {isStarting
                    ? "正在请求麦克风权限，请在浏览器弹窗中点击允许。"
                    : isListening
                      ? "把陶笛吹响，靠近麦克风并保持一个长音。"
                      : "点击下方按钮，允许麦克风后开始检测。吹奏时保持平稳、不要开太大回声。"}
                </p>
              )}
            </div>

            <div className="mt-5 w-full">
              <div
                role="meter"
                aria-label="音准偏差（音分）"
                aria-valuemin={-50}
                aria-valuemax={50}
                aria-valuenow={clampedCents}
                aria-valuetext={
                  reading
                    ? `${reading.cents} 音分，${getCentsLabel(reading.cents)}`
                    : "还没有检测到音高"
                }
                className="relative h-2.5 w-full overflow-hidden rounded-full bg-gradient-to-r from-amber-300 via-emerald-400 to-amber-300 dark:from-amber-500/70 dark:via-emerald-500 dark:to-amber-500/70"
              >
                <span className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-white/80 dark:bg-slate-950/50" />
                {reading ? (
                  <span
                    className="absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-zinc-950 shadow-md dark:border-slate-900 dark:bg-white"
                    style={{
                      left: `${50 + clampedCents}%`,
                    }}
                  />
                ) : null}
              </div>
              <div className="mt-2 flex justify-between text-[11px] tabular-nums text-zinc-400 dark:text-slate-500">
                <span>-50 音分</span>
                <span>0</span>
                <span>+50 音分</span>
              </div>
            </div>

            <Button
              type="button"
              onClick={isListening ? stopListening : startListening}
              disabled={isStarting}
              className={`mt-6 h-12 w-full max-w-sm px-5 ${
                isListening
                  ? "bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                  : "bg-emerald-700 text-white hover:bg-emerald-800"
              }`}
            >
              {isListening ? (
                <>
                  <MicOff className="h-4 w-4" />
                  停止监听
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" />
                  {isStarting ? "正在请求麦克风…" : "开始检测"}
                </>
              )}
            </Button>
            {error ? (
              <p
                role="alert"
                className="mt-3 w-full max-w-md rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs leading-6 text-red-700 dark:border-red-300/20 dark:bg-red-400/10 dark:text-red-200"
              >
                {error}
              </p>
            ) : null}
            <p className="mt-3 text-center text-[11px] leading-5 text-zinc-400 dark:text-slate-500">
              麦克风音频不会发送到服务器；停止监听后立即释放麦克风。
            </p>
          </div>
        </section>

        <section className="flex flex-col rounded-xl border border-zinc-200 bg-zinc-50/70 p-5 dark:border-white/10 dark:bg-white/[0.03]">
          <div>
            <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">
              参考音
            </h2>
            <p className="mt-2 text-xs leading-6 text-zinc-500 dark:text-zinc-400">
              用标准音高核对耳朵或乐器。参考音采用十二平均律，A4 = 440
              Hz，每次播放约 1.5 秒。
            </p>
          </div>

          <div className="mt-4 grid gap-2">
            {REFERENCE_NOTES.map((reference) => (
              <button
                key={reference.label}
                type="button"
                onClick={() => playReferenceTone(reference)}
                className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-white px-4 py-3 text-left transition-colors hover:border-emerald-600 dark:border-white/10 dark:bg-white/[0.04] dark:hover:border-emerald-300/50"
              >
                <span className="flex items-center gap-3">
                  <Volume2 className="h-4 w-4 flex-none text-emerald-700 dark:text-emerald-300" />
                  <span>
                    <span className="block text-sm font-semibold text-zinc-950 dark:text-white">
                      {reference.label}
                    </span>
                    <span className="mt-0.5 block text-xs text-zinc-500 dark:text-zinc-400">
                      {reference.description} · {reference.frequency} Hz
                    </span>
                  </span>
                </span>
                <span className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
                  播放
                </span>
              </button>
            ))}
          </div>

          <p className="mt-auto pt-5 text-xs leading-6 text-zinc-500 dark:text-zinc-400">
            如果在监听时播放参考音，麦克风也会听到它；更推荐戴耳机，或先停止监听再播放。
          </p>
        </section>
      </div>
    </div>
  );
}
