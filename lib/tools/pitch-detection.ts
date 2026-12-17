export interface PitchDetection {
  frequency: number;
  confidence: number;
}

export interface NoteReading {
  frequency: number;
  midi: number;
  noteName: string;
  octave: number;
  cents: number;
}

interface DetectPitchOptions {
  minFrequency?: number;
  maxFrequency?: number;
  threshold?: number;
  minRms?: number;
}

const NOTE_NAMES = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
];

/**
 * YIN 音高检测（基于累积均值归一化差值函数）。
 *
 * 手上有的一段 2048 点时域信号足以检测陶笛音域（约 220–1400 Hz），
 * 这里放宽到 70–2000 Hz，方便顺便检查低音陶笛或其它吹管乐器。
 */
export function detectPitchFromTimeDomain(
  samples: Float32Array,
  sampleRate: number,
  options: DetectPitchOptions = {}
): PitchDetection | null {
  const {
    minFrequency = 70,
    maxFrequency = 2000,
    threshold = 0.16,
    minRms = 0.008,
  } = options;

  if (samples.length < 2 || !Number.isFinite(sampleRate) || sampleRate <= 0) {
    return null;
  }

  const bufferLength = samples.length;
  let mean = 0;

  for (let index = 0; index < bufferLength; index += 1) {
    mean += samples[index];
  }

  mean /= bufferLength;

  let energy = 0;

  for (let index = 0; index < bufferLength; index += 1) {
    const centered = samples[index] - mean;
    energy += centered * centered;
  }

  const rms = Math.sqrt(energy / bufferLength);

  if (rms < minRms) return null;

  const maxLag = Math.min(
    Math.floor(sampleRate / minFrequency),
    Math.floor(bufferLength / 2)
  );
  const minLag = Math.max(2, Math.floor(sampleRate / maxFrequency));

  if (maxLag <= minLag) return null;

  const difference = new Float32Array(maxLag + 1);

  for (let lag = 1; lag <= maxLag; lag += 1) {
    let sum = 0;
    const limit = bufferLength - lag;

    for (let index = 0; index < limit; index += 1) {
      const delta =
        (samples[index] - mean) - (samples[index + lag] - mean);
      sum += delta * delta;
    }

    difference[lag] = sum;
  }

  const normalized = new Float32Array(maxLag + 1);
  let runningSum = 0;

  for (let lag = 1; lag <= maxLag; lag += 1) {
    runningSum += difference[lag];
    normalized[lag] =
      runningSum > 0 ? (difference[lag] * lag) / runningSum : 1;
  }

  let lagEstimate = -1;

  for (let lag = minLag; lag <= maxLag; lag += 1) {
    if (normalized[lag] < threshold) {
      while (
        lag + 1 <= maxLag &&
        normalized[lag + 1] < normalized[lag]
      ) {
        lag += 1;
      }
      lagEstimate = lag;
      break;
    }
  }

  if (lagEstimate === -1) {
    let bestLag = -1;
    let bestValue = Number.POSITIVE_INFINITY;

    for (let lag = minLag; lag <= maxLag; lag += 1) {
      if (normalized[lag] < bestValue) {
        bestValue = normalized[lag];
        bestLag = lag;
      }
    }

    if (bestLag === -1 || bestValue > 0.3) return null;

    lagEstimate = bestLag;
  }

  let refinedLag = lagEstimate;

  if (lagEstimate > minLag && lagEstimate < maxLag) {
    const left = normalized[lagEstimate - 1];
    const center = normalized[lagEstimate];
    const right = normalized[lagEstimate + 1];
    const denominator = 2 * (2 * center - left - right);

    if (Math.abs(denominator) > 1e-9) {
      refinedLag =
        lagEstimate + (right - left) / denominator;
    }
  }

  const frequency = sampleRate / refinedLag;

  if (
    !Number.isFinite(frequency) ||
    frequency < minFrequency ||
    frequency > maxFrequency
  ) {
    return null;
  }

  return {
    frequency,
    confidence: Math.max(0, Math.min(1, 1 - normalized[lagEstimate])),
  };
}

export function frequencyToNoteReading(
  frequency: number,
  referenceFrequency = 440
): NoteReading | null {
  if (
    !Number.isFinite(frequency) ||
    frequency <= 0 ||
    !Number.isFinite(referenceFrequency) ||
    referenceFrequency <= 0
  ) {
    return null;
  }

  const midiFloat =
    69 + 12 * Math.log2(frequency / referenceFrequency);
  const midi = Math.round(midiFloat);
  const noteIndex = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  const roundedCents = Math.round((midiFloat - midi) * 100);

  return {
    frequency,
    midi,
    noteName: NOTE_NAMES[noteIndex],
    octave,
    cents: roundedCents === 0 ? 0 : roundedCents,
  };
}
