"use client";

import {
  getFingeringNoteFrequency,
  getMidiFrequency,
  getNoteFrequency,
  normalizeTempo,
  type FingeringRegister,
  type ScorePlaybackTimeline,
} from './score-playback';
import {
  SOLFEGE_PROFILES,
  getSolfegeSyllable,
  type PlaybackVoiceMode,
  type SolfegeConsonant,
  type SolfegeSyllable,
} from './solfege';
import {
  SOLFEGE_SAMPLE_ANCHOR_FREQUENCIES,
  getNearestSolfegeAnchor,
  getSolfegeSample,
  type SolfegeSample,
} from './solfege-samples';
import { buildPlaybackMetronomePulses } from './playback-metronome';
import type { DynamicMark, KeySignature, TimeSignature } from '../editor/types';

/**
 * Web Audio 播放器：陶笛音色合成 + 整曲调度。
 *
 * - 试听/整曲播放共用一套音色
 * - 整曲播放按时间线一次性调度（短曲足够），用 AudioContext 时间戳驱动光标
 * - 暂停用 context.suspend()，恢复用 resume()，时间线天然保持同步
 */

export const MIN_PLAYBACK_SPEED = 0.25;
export const MAX_PLAYBACK_SPEED = 2;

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
  duration: number,
  options: {
    volumeScale?: number;
    legatoFromPrevious?: boolean;
    minimumDuration?: number;
  } = {}
) {
  const volumeScale = Math.max(0, options.volumeScale ?? 1);
  const legatoFromPrevious = options.legatoFromPrevious === true;
  const safeDuration = Math.max(duration, options.minimumDuration ?? 0.08);
  const endTime = startTime + safeDuration;
  const attackEnd = legatoFromPrevious
    ? Math.min(startTime + 0.012, Math.max(startTime + 0.002, endTime - 0.01))
    : Math.min(startTime + 0.022, endTime - 0.01);
  const releaseStart = Math.max(
    attackEnd + 0.005,
    endTime - Math.min(0.11, safeDuration * 0.35)
  );
  const peak = 0.12 * volumeScale;

  const voiceGain = context.createGain();

  if (legatoFromPrevious) {
    // 连奏的后续音不重新起音，从前一个音的余量处接上，避免音间重新吐音。
    voiceGain.gain.setValueAtTime(Math.max(0.0001, peak * 0.82), startTime);
    voiceGain.gain.linearRampToValueAtTime(peak, attackEnd);
  } else {
    voiceGain.gain.setValueAtTime(0.0001, startTime);
    voiceGain.gain.linearRampToValueAtTime(peak, attackEnd);
  }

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

  if (noiseBuffer && !legatoFromPrevious) {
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
      0.028 * volumeScale,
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

const SOLFEGE_FORMANT_GAINS = [1, 0.55, 0.28] as const;
const SOLFEGE_FORMANT_Q = [6, 10, 12] as const;

function scheduleSolfegeConsonant(
  context: AudioContext,
  destination: AudioNode,
  consonant: SolfegeConsonant,
  startTime: number,
  volumeScale = 1
) {
  const noiseBuffer = getBreathNoiseBuffer(context);

  if (!noiseBuffer) return;

  const noiseSource = context.createBufferSource();
  noiseSource.buffer = noiseBuffer;

  const filter = context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = consonant.center;
  filter.Q.value = 0.8;

  const consonantGain = context.createGain();
  const endTime = startTime + Math.max(consonant.duration, 0.01);

  consonantGain.gain.setValueAtTime(0.0001, startTime);
  consonantGain.gain.linearRampToValueAtTime(
    consonant.gain * volumeScale,
    startTime + Math.min(0.006, consonant.duration * 0.4)
  );
  consonantGain.gain.exponentialRampToValueAtTime(0.0001, endTime);

  noiseSource.connect(filter);
  filter.connect(consonantGain);
  consonantGain.connect(destination);

  noiseSource.start(startTime);
  noiseSource.stop(endTime + 0.01);
}

/**
 * 备用唱名音色：锯齿波声门源 + 三组共振峰，模拟 do/re/mi/fa/sol/la/si。
 * 仅在唱名采样尚未加载或加载失败时使用。
 */
function scheduleFormantSolfegeVoice(
  context: AudioContext,
  destination: AudioNode,
  syllable: SolfegeSyllable,
  frequency: number,
  startTime: number,
  duration: number,
  volumeScale = 1
) {
  const profile = SOLFEGE_PROFILES[syllable];
  const safeDuration = Math.max(duration, 0.1);
  const endTime = startTime + safeDuration;
  const attackEnd = Math.min(startTime + 0.035, endTime - 0.015);
  const releaseStart = Math.max(
    attackEnd + 0.01,
    endTime - Math.min(0.14, safeDuration * 0.35)
  );
  const peak = 0.2 * volumeScale;

  const voiceGain = context.createGain();
  voiceGain.gain.setValueAtTime(0.0001, startTime);
  voiceGain.gain.linearRampToValueAtTime(peak, attackEnd);

  if (releaseStart > attackEnd) {
    voiceGain.gain.setValueAtTime(peak, releaseStart);
  }

  voiceGain.gain.exponentialRampToValueAtTime(0.0001, endTime);
  voiceGain.connect(destination);

  const source = context.createOscillator();
  source.type = 'sawtooth';
  source.frequency.value = frequency;

  const formantFrequencies = [profile.vowel.f1, profile.vowel.f2, profile.vowel.f3];

  formantFrequencies.forEach((formantFrequency, index) => {
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = formantFrequency;
    filter.Q.value = SOLFEGE_FORMANT_Q[index];

    const formantGain = context.createGain();
    formantGain.gain.value = SOLFEGE_FORMANT_GAINS[index];

    source.connect(filter);
    filter.connect(formantGain);
    formantGain.connect(voiceGain);
  });

  source.start(startTime);
  source.stop(endTime + 0.05);

  if (safeDuration > 0.5) {
    const vibrato = context.createOscillator();
    vibrato.type = 'sine';
    vibrato.frequency.value = 5;

    const vibratoGain = context.createGain();
    vibratoGain.gain.setValueAtTime(0, startTime);
    vibratoGain.gain.linearRampToValueAtTime(8, startTime + 0.25);
    vibrato.connect(vibratoGain);
    vibratoGain.connect(source.detune);

    vibrato.start(startTime);
    vibrato.stop(endTime + 0.05);
  }

  if (profile.consonant) {
    scheduleSolfegeConsonant(
      context,
      destination,
      profile.consonant,
      startTime,
      volumeScale
    );
  }
}

/** 唱名模式比陶笛低八度，落在 Qixuan 更舒服的 C4/C5 音区。 */
const SOLFEGE_PLAYBACK_OCTAVE_FACTOR = 0.5;

function chooseSolfegeSample(
  syllable: SolfegeSyllable,
  frequency: number,
  durationSeconds: number
): { sample: SolfegeSample; playbackRate: number } | null {
  const anchor = getNearestSolfegeAnchor(frequency);
  const playbackRate = frequency / SOLFEGE_SAMPLE_ANCHOR_FREQUENCIES[anchor];

  if (!Number.isFinite(playbackRate) || playbackRate <= 0) return null;

  const shortSample = getSolfegeSample(syllable, anchor, 'short');
  const longSample = getSolfegeSample(syllable, anchor, 'long');

  if (!shortSample && !longSample) return null;

  let sample = shortSample ?? longSample;

  if (shortSample && longSample) {
    const shortEffectiveDuration = shortSample.buffer.duration / playbackRate;

    // 短音自然收尾；明显超过短音长度的音改用长音，减少硬切。
    sample =
      durationSeconds <= shortEffectiveDuration * 1.15 ? shortSample : longSample;
  }

  return sample ? { sample, playbackRate } : null;
}

function scheduleSampledSolfegeVoice(
  context: AudioContext,
  destination: AudioNode,
  syllable: SolfegeSyllable,
  frequency: number,
  startTime: number,
  duration: number,
  volumeScale = 1
): boolean {
  const selected = chooseSolfegeSample(syllable, frequency, duration);

  if (!selected) return false;

  const { sample, playbackRate } = selected;
  const { buffer } = sample;

  const source = context.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = playbackRate;

  const sampleGain = context.createGain();
  const gainValue = sample.gain * volumeScale;
  const naturalDuration = buffer.duration / playbackRate;
  const noteDuration = Math.max(duration, 0.06);
  const noteEnd = startTime + noteDuration;
  const naturalEnd = startTime + naturalDuration;
  const endTime = Math.min(noteEnd, naturalEnd);

  sampleGain.gain.setValueAtTime(gainValue, startTime);

  if (naturalEnd > noteEnd) {
    const fadeDuration = Math.min(0.09, Math.max(0.025, noteDuration * 0.25));
    const fadeStart = Math.max(startTime, noteEnd - fadeDuration);

    sampleGain.gain.setValueAtTime(gainValue, fadeStart);
    sampleGain.gain.linearRampToValueAtTime(0.0001, noteEnd);
  }

  source.connect(sampleGain);
  sampleGain.connect(destination);
  source.start(startTime);
  source.stop(endTime + 0.02);

  return true;
}

function scheduleSolfegeVoice(
  context: AudioContext,
  destination: AudioNode,
  syllable: SolfegeSyllable,
  frequency: number,
  startTime: number,
  duration: number,
  volumeScale = 1
) {
  const loweredFrequency = frequency * SOLFEGE_PLAYBACK_OCTAVE_FACTOR;
  const playedSample = scheduleSampledSolfegeVoice(
    context,
    destination,
    syllable,
    loweredFrequency,
    startTime,
    duration,
    volumeScale
  );

  if (playedSample) {
    return;
  }

  scheduleFormantSolfegeVoice(
    context,
    destination,
    syllable,
    loweredFrequency,
    startTime,
    duration,
    volumeScale
  );
}

/** 点音符/指法卡时的短试听 */
export function playNotePreview(
  value: string,
  hasHighDot: boolean,
  hasLowDot: boolean,
  keySignature: KeySignature,
  durationSeconds: number = 0.45,
  voiceMode: PlaybackVoiceMode = 'tone'
) {
  const context = getSharedPreviewContext();

  if (!context) return;

  const frequency = getNoteFrequency(value, hasHighDot, hasLowDot, keySignature);
  const startTime = context.currentTime + 0.01;

  if (voiceMode === 'solfege') {
    scheduleSolfegeVoice(
      context,
      context.destination,
      getSolfegeSyllable(value),
      frequency,
      startTime,
      durationSeconds
    );
    return;
  }

  scheduleOcarinaVoice(
    context,
    context.destination,
    frequency,
    startTime,
    durationSeconds
  );
}

export function playFingeringNotePreview(
  degree: string,
  register: FingeringRegister,
  keySignature: KeySignature,
  durationSeconds: number = 0.5,
  voiceMode: PlaybackVoiceMode = 'tone'
) {
  const context = getSharedPreviewContext();

  if (!context) return;

  const frequency = getFingeringNoteFrequency(degree, register, keySignature);
  const startTime = context.currentTime + 0.01;

  if (voiceMode === 'solfege') {
    scheduleSolfegeVoice(
      context,
      context.destination,
      getSolfegeSyllable(degree),
      frequency,
      startTime,
      durationSeconds
    );
    return;
  }

  scheduleOcarinaVoice(
    context,
    context.destination,
    frequency,
    startTime,
    durationSeconds
  );
}

export interface PlaybackHandle {
  pause: () => void;
  resume: () => void;
  stop: () => void;
  /** 播放中实时开关节拍器，不打断当前旋律 */
  setMetronomeEnabled: (enabled: boolean) => void;
  getCurrentBeat: () => number;
  /** 当前高亮位置索引，对应时间线的 cursorSteps */
  getCurrentStepIndex: () => number;
}

export interface StartScorePlaybackOptions {
  timeline: ScorePlaybackTimeline;
  fromBeat?: number;
  speed: number;
  volume?: number;
  voiceMode?: PlaybackVoiceMode;
  timeSignature?: TimeSignature;
  metronomeEnabled?: boolean;
  onStep?: (stepIndex: number) => void;
  onFinish?: () => void;
}

const DYNAMIC_VOLUME_SCALES: Record<DynamicMark, number> = {
  p: 0.6,
  mp: 0.8,
  mf: 1,
  f: 1.2,
};

function scheduleMetronomeClick(
  context: AudioContext,
  destination: AudioNode,
  time: number,
  accent: boolean
) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();

  oscillator.type = 'sine';
  oscillator.frequency.setValueAtTime(accent ? 1320 : 880, time);

  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(accent ? 0.12 : 0.07, time + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.06);

  oscillator.connect(gain);
  gain.connect(destination);
  oscillator.start(time);
  oscillator.stop(time + 0.08);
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

  const metronomeGain = context.createGain();
  metronomeGain.gain.value = options.metronomeEnabled ? 1 : 0;
  metronomeGain.connect(masterGain);

  const { steps, totalBeats, tempo } = options.timeline;
  const cursorSteps = options.timeline.cursorSteps ?? steps;
  const speed = clampPlaybackSpeed(options.speed);
  const secondsPerBeat = 60 / normalizeTempo(tempo) / speed;
  const fromBeat = Math.max(0, Math.min(options.fromBeat ?? 0, totalBeats));
  const startAt = context.currentTime + 0.06;
  const voiceMode: PlaybackVoiceMode = options.voiceMode ?? 'tone';

  // 拍点一次排完，通过共享增益实时开关；这样中途开关节拍器不必重播当前旋律。
  buildPlaybackMetronomePulses(
    options.timeSignature ?? '4/4',
    totalBeats,
    fromBeat
  ).forEach((pulse) => {
    scheduleMetronomeClick(
      context,
      metronomeGain,
      startAt + (pulse.beat - fromBeat) * secondsPerBeat,
      pulse.accent
    );
  });

  steps.forEach((step) => {
    if (step.type !== 'note' || typeof step.frequency !== 'number') return;

    const stepEndBeat = step.startBeat + step.durationBeat;

    if (stepEndBeat <= fromBeat + 0.001) return;

    const audibleStartBeat = Math.max(step.startBeat, fromBeat);
    const when = startAt + (audibleStartBeat - fromBeat) * secondsPerBeat;
    const spanSeconds = (stepEndBeat - audibleStartBeat) * secondsPerBeat;
    const startsAtStepStart = audibleStartBeat <= step.startBeat + 0.0001;
    const legatoToNext = voiceMode === 'tone' && step.legatoToNext === true;
    const dynamicGain = step.dynamic ? DYNAMIC_VOLUME_SCALES[step.dynamic] : 1;
    let duration = spanSeconds * (legatoToNext ? 1 : 0.96);

    if (step.breathAfter) {
      duration = Math.max(0.06, duration - Math.min(0.16, spanSeconds * 0.25));
    }

    const legatoFromPrevious =
      voiceMode === 'tone' && startsAtStepStart && step.legatoFromPrevious === true;

    const scheduleVoice = (
      value: string,
      frequency: number,
      voiceStartTime: number,
      voiceDuration: number,
      connectedFromPrevious: boolean
    ) => {
      if (voiceMode === 'solfege') {
        scheduleSolfegeVoice(
          context,
          masterGain,
          getSolfegeSyllable(value),
          frequency,
          voiceStartTime,
          voiceDuration,
          dynamicGain
        );
        return;
      }

      scheduleOcarinaVoice(context, masterGain, frequency, voiceStartTime, voiceDuration, {
        volumeScale: dynamicGain,
        legatoFromPrevious: connectedFromPrevious,
      });
    };

    const ornamentNeighborMidi = startsAtStepStart ? step.ornamentNeighborMidi : undefined;
    const ornamentNeighborValue = startsAtStepStart ? step.ornamentNeighborValue : undefined;

    if (
      step.ornament &&
      ornamentNeighborMidi !== undefined &&
      ornamentNeighborValue &&
      duration >= 0.12
    ) {
      const ornamentWindow = Math.min(0.16, duration * 0.35);
      const firstMainDuration = ornamentWindow * 0.45;
      const neighborDuration = ornamentWindow - firstMainDuration;
      const remainingMainDuration = duration - ornamentWindow;
      const mainValue = step.value ?? '1';
      const mainFrequency = step.frequency;
      const neighborFrequency = getMidiFrequency(ornamentNeighborMidi);

      scheduleVoice(mainValue, mainFrequency, when, firstMainDuration, legatoFromPrevious);
      scheduleVoice(
        ornamentNeighborValue,
        neighborFrequency,
        when + firstMainDuration,
        neighborDuration,
        true
      );
      scheduleVoice(
        mainValue,
        mainFrequency,
        when + ornamentWindow,
        remainingMainDuration,
        true
      );
      return;
    }

    scheduleVoice(
      step.value ?? '1',
      step.frequency,
      when,
      duration,
      legatoFromPrevious
    );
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
    for (let index = cursorSteps.length - 1; index >= 0; index -= 1) {
      if (beat >= cursorSteps[index].startBeat) return index;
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
    setMetronomeEnabled(enabled) {
      if (closed) return;

      const now = context.currentTime;
      metronomeGain.gain.cancelScheduledValues(now);
      metronomeGain.gain.setValueAtTime(metronomeGain.gain.value, now);
      metronomeGain.gain.linearRampToValueAtTime(enabled ? 1 : 0, now + 0.025);
    },
    getCurrentBeat() {
      return readCurrentBeat();
    },
    getCurrentStepIndex() {
      return findStepIndex(readCurrentBeat());
    },
  };
}
