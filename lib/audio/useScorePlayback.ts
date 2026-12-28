"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeySignature, ScoreDocument } from '../editor/types';
import { getInitialTonality } from '../editor/tonality';
import { buildScorePlaybackTimeline } from './score-playback';
import {
  clampPlaybackSpeed,
  playNotePreview,
  startScorePlayback,
  type PlaybackHandle,
} from './ocarina-audio';
import type { PlaybackVoiceMode } from './solfege';
import {
  readMetronomePreference,
  writeMetronomePreference,
} from './metronome-preference';
import {
  readVoiceModePreference,
  writeVoiceModePreference,
} from './voice-mode-preference';
import { loadSolfegeSamples } from './solfege-samples';

export type PlaybackStatus = 'idle' | 'playing' | 'paused';

export interface PlaybackPosition {
  measureIndex: number;
  noteIndex: number;
}

export function useScorePlayback(document: Partial<ScoreDocument> | null | undefined) {
  const timeline = useMemo(() => buildScorePlaybackTimeline(document), [document]);
  const initialKeySignature = getInitialTonality(document?.settings).keySignature;
  const timeSignature = document?.settings?.timeSignature ?? '4/4';
  const [status, setStatus] = useState<PlaybackStatus>('idle');
  const [speed, setSpeedState] = useState(1);
  const [position, setPosition] = useState<PlaybackPosition | null>(null);
  const [voiceMode, setVoiceModeState] = useState<PlaybackVoiceMode>('tone');
  const [metronomeEnabled, setMetronomeEnabledState] = useState(false);
  const handleRef = useRef<PlaybackHandle | null>(null);
  const previousVoiceModeRef = useRef<PlaybackVoiceMode>('tone');

  const canPlay = timeline.cursorSteps.length > 0;

  useEffect(() => {
    setVoiceModeState(readVoiceModePreference());
  }, []);

  useEffect(() => {
    setMetronomeEnabledState(readMetronomePreference());
  }, []);

  useEffect(() => {
    if (voiceMode === 'solfege') {
      void loadSolfegeSamples();
    }
  }, [voiceMode]);

  const setVoiceMode = useCallback((next: PlaybackVoiceMode) => {
    setVoiceModeState(next);
    writeVoiceModePreference(next);
  }, []);

  const setMetronomeEnabled = useCallback((enabled: boolean) => {
    setMetronomeEnabledState(enabled);
    writeMetronomePreference(enabled);
    handleRef.current?.setMetronomeEnabled(enabled);
  }, []);

  const disposeHandle = useCallback(() => {
    handleRef.current?.stop();
    handleRef.current = null;
  }, []);

  const resetPlayback = useCallback(() => {
    disposeHandle();
    setStatus('idle');
    setPosition(null);
  }, [disposeHandle]);

  const start = useCallback(
    (fromBeat: number, nextSpeed: number, nextVoiceMode: PlaybackVoiceMode) => {
      disposeHandle();

      const handle = startScorePlayback({
        timeline,
        fromBeat,
        speed: nextSpeed,
        voiceMode: nextVoiceMode,
        timeSignature,
        metronomeEnabled,
        onStep: (stepIndex) => {
          const step = timeline.cursorSteps[stepIndex];

          if (!step) return;

          setPosition({
            measureIndex: step.measureIndex,
            noteIndex: step.elementIndex,
          });
        },
        onFinish: () => {
          handleRef.current = null;
          setStatus('idle');
          setPosition(null);
        },
      });

      if (!handle) {
        setStatus('idle');
        setPosition(null);
        return;
      }

      handleRef.current = handle;
      setStatus('playing');
    },
    [disposeHandle, metronomeEnabled, timeline, timeSignature]
  );

  useEffect(() => {
    resetPlayback();
  }, [timeline, resetPlayback]);

  useEffect(
    () => () => {
      handleRef.current?.stop();
      handleRef.current = null;
    },
    []
  );

  useEffect(() => {
    if (previousVoiceModeRef.current === voiceMode) return;

    previousVoiceModeRef.current = voiceMode;

    if (status === 'playing' && handleRef.current) {
      const currentStepIndex = handleRef.current.getCurrentStepIndex();
      const currentStep = timeline.cursorSteps[currentStepIndex];

      start(currentStep?.startBeat ?? 0, speed, voiceMode);
      return;
    }

    if (status === 'paused') {
      resetPlayback();
    }
  }, [voiceMode, status, speed, timeline.cursorSteps, start, resetPlayback]);

  const play = useCallback(() => {
    if (!canPlay) return;

    start(0, speed, voiceMode);
  }, [canPlay, speed, start, voiceMode]);

  const pause = useCallback(() => {
    handleRef.current?.pause();
    setStatus('paused');
  }, []);

  const resume = useCallback(() => {
    handleRef.current?.resume();
    setStatus('playing');
  }, []);

  const toggle = useCallback(() => {
    if (status === 'playing') {
      pause();
      return;
    }

    if (status === 'paused') {
      resume();
      return;
    }

    play();
  }, [pause, play, resume, status]);

  const setSpeed = useCallback(
    (nextSpeed: number) => {
      const clamped = clampPlaybackSpeed(nextSpeed);

      setSpeedState(clamped);

      if (status === 'playing' && handleRef.current) {
        const currentStepIndex = handleRef.current.getCurrentStepIndex();
        const currentStep = timeline.cursorSteps[currentStepIndex];
        const fromBeat = currentStep?.startBeat ?? 0;

        start(fromBeat, clamped, voiceMode);
        return;
      }

      if (status === 'paused') {
        resetPlayback();
      }
    },
    [resetPlayback, start, status, timeline.cursorSteps, voiceMode]
  );

  const previewNote = useCallback(
    (
      value: string,
      hasHighDot: boolean,
      hasLowDot: boolean,
      durationSeconds?: number,
      keySignatureOverride?: KeySignature
    ) => {
      playNotePreview(
        value,
        hasHighDot,
        hasLowDot,
        keySignatureOverride ?? initialKeySignature,
        durationSeconds ?? (voiceMode === 'solfege' ? 0.6 : undefined),
        voiceMode
      );
    },
    [initialKeySignature, voiceMode]
  );

  return {
    status,
    speed,
    position,
    voiceMode,
    metronomeEnabled,
    canPlay,
    totalBeats: timeline.totalBeats,
    tempo: timeline.tempo,
    play,
    pause,
    resume,
    toggle,
    stop: resetPlayback,
    setSpeed,
    setVoiceMode,
    setMetronomeEnabled,
    previewNote,
  };
}
