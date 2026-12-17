export const MIN_METRONOME_BPM = 30;
export const MAX_METRONOME_BPM = 240;

export type MetronomeMeterValue = "2/4" | "3/4" | "4/4" | "6/8";

export interface MetronomeMeter {
  value: MetronomeMeterValue;
  label: string;
  beatsPerMeasure: number;
  accentBeats: readonly number[];
  description: string;
}

export const METRONOME_METERS: readonly MetronomeMeter[] = [
  {
    value: "2/4",
    label: "2/4",
    beatsPerMeasure: 2,
    accentBeats: [0],
    description: "每小节 2 拍，第 1 拍重音",
  },
  {
    value: "3/4",
    label: "3/4",
    beatsPerMeasure: 3,
    accentBeats: [0],
    description: "每小节 3 拍，第 1 拍重音",
  },
  {
    value: "4/4",
    label: "4/4",
    beatsPerMeasure: 4,
    accentBeats: [0],
    description: "每小节 4 拍，第 1 拍重音",
  },
  {
    value: "6/8",
    label: "6/8",
    beatsPerMeasure: 6,
    accentBeats: [0, 3],
    description: "以八分音符为一拍，每小节 6 拍，第 1、4 拍重音",
  },
];

export function clampMetronomeBpm(value: unknown, fallback = 120): number {
  const numeric =
    typeof value === "number"
      ? value
      : Number.parseInt(String(value ?? ""), 10);

  if (!Number.isFinite(numeric)) return fallback;

  return Math.min(
    MAX_METRONOME_BPM,
    Math.max(MIN_METRONOME_BPM, Math.round(numeric))
  );
}

export function getMetronomeMeter(
  value: string
): MetronomeMeter {
  return (
    METRONOME_METERS.find((meter) => meter.value === value) ??
    METRONOME_METERS[2]
  );
}

export function getBeatIntervalSeconds(bpm: number): number {
  return 60 / clampMetronomeBpm(bpm);
}

export function getBeatAccentMap(
  meter: MetronomeMeter
): boolean[] {
  return Array.from(
    { length: meter.beatsPerMeasure },
    (_, index) => meter.accentBeats.includes(index)
  );
}

/**
 * 用最近 8 次点击估算 tap tempo。忽略超过 2 秒的间隔（视为重新开始）。
 */
export function calculateTapTempo(timestamps: number[]): number | null {
  if (timestamps.length < 2) return null;

  const recent = timestamps.slice(-8);
  const intervals: number[] = [];

  for (let index = 1; index < recent.length; index += 1) {
    const interval = recent[index] - recent[index - 1];

    if (interval > 0 && interval <= 2000) {
      intervals.push(interval);
    }
  }

  if (intervals.length === 0) return null;

  const average =
    intervals.reduce((total, interval) => total + interval, 0) /
    intervals.length;

  if (average <= 0) return null;

  return clampMetronomeBpm(60000 / average);
}
