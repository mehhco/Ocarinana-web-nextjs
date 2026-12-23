import type { Duration } from './types.ts';

/** Nominal quarter-note beats for each written duration. */
const DURATION_BEATS: Record<string, number> = {
  '1': 4,
  '1/2': 2,
  '1/4': 1,
  '1/8': 0.5,
  '1/16': 0.25,
  '1/32': 0.125,
};

export function getDurationBeats(
  duration: Duration | string | undefined,
  hasAugmentationDot: boolean = false,
  tupletMultiplier: number = 1
): number {
  const base = DURATION_BEATS[duration ?? '1/4'] ?? 1;
  return base * (hasAugmentationDot ? 1.5 : 1) * tupletMultiplier;
}

export function getExpectedMeasureBeats(timeSignature: string): number | null {
  const [numerator, denominator] = timeSignature.split('/').map(Number);
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return null;
  return (numerator * 4) / denominator;
}
