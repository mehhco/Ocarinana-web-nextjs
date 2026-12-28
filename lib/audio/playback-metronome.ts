import type { TimeSignature } from '../editor/types.ts';
import { getExpectedMeasureBeats } from '../editor/rhythm.ts';
import { getMetronomeMeter } from '../tools/metronome.ts';

export interface PlaybackMetronomeGrid {
  /** 每四分音符拍对应的节拍器脉冲数（6/8 为 2，其余拍号为 1） */
  pulsesPerQuarter: number;
  pulsesPerMeasure: number;
  accentPulses: readonly number[];
}

export interface PlaybackMetronomePulse {
  beat: number;
  accent: boolean;
}

export function getPlaybackMetronomeGrid(
  timeSignature: TimeSignature
): PlaybackMetronomeGrid {
  const meter = getMetronomeMeter(timeSignature);
  const measureBeats = getExpectedMeasureBeats(timeSignature) ?? 4;
  const pulsesPerQuarter = measureBeats > 0 ? meter.beatsPerMeasure / measureBeats : 1;

  return {
    pulsesPerQuarter,
    pulsesPerMeasure: meter.beatsPerMeasure,
    accentPulses: meter.accentBeats,
  };
}

/**
 * 返回播放区间内所有节拍器脉冲（以谱面四分音符拍为坐标）。
 * 例如 6/8 一拍四分音符为两个八分拍脉冲，第 1、4 个八分拍为重音。
 */
export function buildPlaybackMetronomePulses(
  timeSignature: TimeSignature,
  totalBeats: number,
  fromBeat = 0
): PlaybackMetronomePulse[] {
  if (!Number.isFinite(totalBeats) || totalBeats <= 0) return [];

  const grid = getPlaybackMetronomeGrid(timeSignature);
  const safeFromBeat = Math.max(
    0,
    Math.min(Number.isFinite(fromBeat) ? fromBeat : 0, totalBeats)
  );
  const firstPulseIndex = Math.max(
    0,
    Math.ceil(safeFromBeat * grid.pulsesPerQuarter - 1e-9)
  );
  const endPulseIndex = Math.ceil(totalBeats * grid.pulsesPerQuarter - 1e-9);
  const pulses: PlaybackMetronomePulse[] = [];

  for (let pulseIndex = firstPulseIndex; pulseIndex < endPulseIndex; pulseIndex += 1) {
    pulses.push({
      beat: pulseIndex / grid.pulsesPerQuarter,
      accent: grid.accentPulses.includes(pulseIndex % grid.pulsesPerMeasure),
    });
  }

  return pulses;
}
