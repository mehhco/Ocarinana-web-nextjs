"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ScoreDocument } from '../editor/types';
import {
  buildScorePlaybackTimeline,
  normalizeKeySignature,
} from './score-playback';
import {
  clampPlaybackSpeed,
  playNotePreview,
  startScorePlayback,
  type PlaybackHandle,
} from './ocarina-audio';

export type PlaybackStatus = 'idle' | 'playing' | 'paused';

export interface PlaybackPosition {
  measureIndex: number;
  noteIndex: number;
}

export function useScorePlayback(document: Partial<ScoreDocument> | null | undefined) {
  const timeline = useMemo(() => buildScorePlaybackTimeline(document), [document]);
  const keySignature = normalizeKeySignature(document?.settings?.keySignature);
  const [status, setStatus] = useState<PlaybackStatus>('idle');
  const [speed, setSpeedState] = useState(1);
  const [position, setPosition] = useState<PlaybackPosition | null>(null);
  const handleRef = useRef<PlaybackHandle | null>(null);

  const canPlay = timeline.steps.some((step) => step.type === 'note');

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
    (fromBeat: number, nextSpeed: number) => {
      disposeHandle();

      const handle = startScorePlayback({
        timeline,
        fromBeat,
        speed: nextSpeed,
        onStep: (stepIndex) => {
          const step = timeline.steps[stepIndex];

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
    [disposeHandle, timeline]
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

  const play = useCallback(() => {
    if (!canPlay) return;

    start(0, speed);
  }, [canPlay, speed, start]);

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
        const currentStep = timeline.steps[currentStepIndex];
        const fromBeat = currentStep?.startBeat ?? 0;

        start(fromBeat, clamped);
        return;
      }

      if (status === 'paused') {
        resetPlayback();
      }
    },
    [resetPlayback, start, status, timeline.steps]
  );

  const previewNote = useCallback(
    (value: string, hasHighDot: boolean, hasLowDot: boolean, durationSeconds?: number) => {
      playNotePreview(value, hasHighDot, hasLowDot, keySignature, durationSeconds);
    },
    [keySignature]
  );

  return {
    status,
    speed,
    position,
    canPlay,
    totalBeats: timeline.totalBeats,
    play,
    pause,
    resume,
    toggle,
    stop: resetPlayback,
    setSpeed,
    previewNote,
  };
}
