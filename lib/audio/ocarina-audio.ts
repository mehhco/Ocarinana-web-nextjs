"use client";

import {
  getFingeringNoteFrequency,
  getNoteFrequency,
  normalizeKeySignature,
  normalizeTempo,
  type FingeringRegister,
  type ScorePlaybackTimeline,
} from './score-playback';
import type { KeySignature } from '../editor/types';

/**
 * Web Audio 播放器：陶笛音色合成 + 整曲调度。
 *
 * - 试听/整曲播放共用一套音色
 * - 整曲播放按时间线一次性调度（短曲足够），用 AudioContext 时间戳驱动光标
 * - 暂停用 context.suspend()，恢复用 resume()，时间线天然保持同步
 */

export const MIN_PLAYBACK_SPEED = 0.5;
export const MAX_PLAYBACK_SPEED = 1.5;

export function clampPlaybackSpeed(speed: number): number {
  if (!Number.isFinite(speed)) return 1;
  return Math.min(MAX_PLAYBACK_SPEED, Math.max(MIN_PLAYBACK_SPEED, speed));
}

type AudioContextConstructor = new (contextOptions?: AudioContextOptions) => AudioContext;

function getAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') return null;

  const candidate =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext;

  return typeof candidate === 'function' ? candidate : null;
}

let sharedPreviewContext: AudioContext | null = null;

function getSharedPreviewContext(): AudioContext | null {
  const AudioContextCtor = getAudioContextConstructor();

  if (!AudioContextCtor) return null;

  if (!sharedPreviewContext || sharedPreviewContext.state === 'closed') {
    try {
      sharedPreviewContext = new AudioContextCtor();
    } catch {
      return null;
    }
  }

  if (sharedPreviewContext.state === 'suspended') {
    sharedPreviewContext.resume().catch(() => {});
  }

  return sharedPreviewContext;
}

const periodicWaveCache = new WeakMap<AudioContext, PeriodicWave>();
const breathNoiseCache = new WeakMap<AudioContext, AudioBuffer>();

/**
 * 陶笛基音：接近正弦的基频 + 少量 2/3/4 次谐波。
 * 第 2 次谐波稍多，第 3 次给一点“笛”的亮度，第 4 次只留一点点存在感。
 */
function getOcarinaPeriodicWave(context: AudioContext): PeriodicWave | null {
  const cached = periodicWaveCache.get(context);

  if (cached) return cached;

  try {
    const wave = context.createPeriodicWave(
      new Float32Array([0, 0, 0, 0, 0]),
      new Float32Array([0, 1, 0.16, 0.05, 0.018])
    );

    periodicWaveCache.set(context, wave);

    return wave;
  } catch {
    return null;
  }
}

function getBreathNoiseBuffer(context: AudioContext): AudioBuffer | null {
  const cached = breathNoiseCache.get(context);

  if (cached) return cached;

  try {
    const length = Math.max(1, Math.floor(context.sampleRate * 0.35));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);

    for (let index = 0; index < length; index += 1) {
      data[index] = Math.random() * 2 - 1;
    }

    breathNoiseCache.set(context, buffer);

    return buffer;
  } catch {
    return null;
  }
}

function scheduleOcarinaVoice(
  context: AudioContext,
  destination: AudioNode,
  frequency: number,
  startTime: number,
  duration: number
) {
  const safeDuration = Math.max(duration, 0.08);
  const endTime = startTime + safeDuration;
  const attackEnd = Math.min(startTime + 0.022, endTime - 0.01);
  const releaseStart = Math.max(
    attackEnd + 0.005,
    endTime - Math.min(0.11, safeDuration * 0.35)
  );
  const peak = 0.12;

  const voiceGain = context.createGain();
  voiceGain.gain.setValueAtTime(0.0001, startTime);
  voiceGain.gain.linearRampToValueAtTime(peak, attackEnd);

  if (releaseStart > attackEnd) {
    voiceGain.gain.setValueAtTime(peak, releaseStart);
  }

  voiceGain.gain.exponentialRampToValueAtTime(0.0001, endTime);

  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = Math.min(5200, Math.max(1000, frequency * 4.2));
  filter.Q.value = 0.35;

  const mainOscillator = context.createOscillator();
  const periodicWave = getOcarinaPeriodicWave(context);

  if (periodicWave) {
    mainOscillator.setPeriodicWave(periodicWave);
  } else {
    mainOscillator.type = 'sine';
  }

  mainOscillator.frequency.value = frequency;
  mainOscillator.connect(voiceGain);
  voiceGain.connect(filter);
  filter.connect(destination);

  mainOscillator.start(startTime);
  mainOscillator.stop(endTime + 0.03);

  // 长音才加颤音：4.8Hz，±6 音分，延迟 0.28s 进入
  if (safeDuration > 0.6) {
    const vibrato = context.createOscillator();
    vibrato.type = 'sine';
    vibrato.frequency.value = 4.8;

    const vibratoGain = context.createGain();
    vibratoGain.gain.setValueAtTime(0, startTime);
    vibratoGain.gain.linearRampToValueAtTime(6, startTime + 0.28);
    vibrato.connect(vibratoGain);
    vibratoGain.connect(mainOscillator.detune);

    vibrato.start(startTime);
    vibrato.stop(endTime + 0.03);
  }

  // 起音时的气息声：短促带通噪声，给音头一点“吹气感”
  const noiseBuffer = getBreathNoiseBuffer(context);

  if (noiseBuffer) {
    const noiseSource = context.createBufferSource();
    noiseSource.buffer = noiseBuffer;

    const noiseFilter = context.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = Math.min(4200, Math.max(1100, frequency * 2.6));
    noiseFilter.Q.value = 0.9;

    const noiseGain = context.createGain();
    const chiffEnd = Math.min(endTime, startTime + 0.11);

    noiseGain.gain.setValueAtTime(0.0001, startTime);
    noiseGain.gain.linearRampToValueAtTime(
      0.028,
      Math.min(startTime + 0.018, chiffEnd - 0.005)
    );
    noiseGain.gain.exponentialRampToValueAtTime(
      0.0001,
      Math.max(chiffEnd, startTime + 0.03)
    );

    noiseSource.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(destination);

    noiseSource.start(startTime);
    noiseSource.stop(chiffEnd + 0.02);
  }
}

/** 点音符/指法卡时的短试听 */
export function playNotePreview(
  value: string,
  hasHighDot: boolean,
  hasLowDot: boolean,
  keySignature: KeySignature | string,
  durationSeconds: number = 0.45
) {
  const context = getSharedPreviewContext();

  if (!context) return;

  const normalizedKey = normalizeKeySignature(keySignature);
  const frequency = getNoteFrequency(value, hasHighDot, hasLowDot, normalizedKey);

  scheduleOcarinaVoice(
    context,
    context.destination,
    frequency,
    context.currentTime + 0.01,
    durationSeconds
  );
}

export function playFingeringNotePreview(
  degree: string,
  register: FingeringRegister,
  keySignature: KeySignature | string,
  durationSeconds: number = 0.5
) {
  const context = getSharedPreviewContext();

  if (!context) return;

  const normalizedKey = normalizeKeySignature(keySignature);
  const frequency = getFingeringNoteFrequency(degree, register, normalizedKey);

  scheduleOcarinaVoice(
    context,
    context.destination,
    frequency,
    context.currentTime + 0.01,
    durationSeconds
  );
}

export interface PlaybackHandle {
  pause: () => void;
  resume: () => void;
  stop: () => void;
  getCurrentBeat: () => number;
  getCurrentStepIndex: () => number;
}

export interface StartScorePlaybackOptions {
  timeline: ScorePlaybackTimeline;
  fromBeat?: number;
  speed: number;
  volume?: number;
  onStep?: (stepIndex: number) => void;
  onFinish?: () => void;
}

export function startScorePlayback(options: StartScorePlaybackOptions): PlaybackHandle | null {
  const AudioContextCtor = getAudioContextConstructor();

  if (!AudioContextCtor) return null;

  let context: AudioContext;

  try {
    context = new AudioContextCtor();
  } catch {
    return null;
  }

  const masterGain = context.createGain();
  masterGain.gain.value = options.volume ?? 1;
  masterGain.connect(context.destination);

  const { steps, totalBeats, tempo } = options.timeline;
  const speed = clampPlaybackSpeed(options.speed);
  const secondsPerBeat = 60 / normalizeTempo(tempo) / speed;
  const fromBeat = Math.max(0, Math.min(options.fromBeat ?? 0, totalBeats));
  const startAt = context.currentTime + 0.06;

  steps.forEach((step) => {
    if (step.type !== 'note' || typeof step.frequency !== 'number') return;

    const stepEndBeat = step.startBeat + step.durationBeat;

    if (stepEndBeat <= fromBeat + 0.001) return;

    const audibleStartBeat = Math.max(step.startBeat, fromBeat);
    const when = startAt + (audibleStartBeat - fromBeat) * secondsPerBeat;
    const duration = (stepEndBeat - audibleStartBeat) * secondsPerBeat * 0.96;

    scheduleOcarinaVoice(context, masterGain, step.frequency, when, duration);
  });

  context.resume().catch(() => {});

  let finished = false;
  let closed = false;
  let rafId = 0;
  let lastStepIndex = -1;

  const readCurrentBeat = () => {
    const elapsed = Math.max(0, context.currentTime - startAt);

    return fromBeat + elapsed / secondsPerBeat;
  };

  const findStepIndex = (beat: number) => {
    for (let index = steps.length - 1; index >= 0; index -= 1) {
      if (beat >= steps[index].startBeat) return index;
    }

    return -1;
  };

  const closeContext = () => {
    if (closed) return;

    closed = true;
    cancelAnimationFrame(rafId);

    if (context.state !== 'closed') {
      context.close().catch(() => {});
    }
  };

  const tick = () => {
    if (finished) return;

    if (context.state === 'suspended') {
      rafId = requestAnimationFrame(tick);
      return;
    }

    const beat = readCurrentBeat();
    const stepIndex = findStepIndex(beat);

    if (stepIndex >= 0 && stepIndex !== lastStepIndex) {
      lastStepIndex = stepIndex;
      options.onStep?.(stepIndex);
    }

    if (beat >= totalBeats) {
      finished = true;
      closeContext();
      options.onFinish?.();
      return;
    }

    rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);

  return {
    pause() {
      context.suspend().catch(() => {});
    },
    resume() {
      context.resume().catch(() => {});
    },
    stop() {
      if (finished) return;
      finished = true;
      closeContext();
    },
    getCurrentBeat() {
      return readCurrentBeat();
    },
    getCurrentStepIndex() {
      return findStepIndex(readCurrentBeat());
    },
  };
}
