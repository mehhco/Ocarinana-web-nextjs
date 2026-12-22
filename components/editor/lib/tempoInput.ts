export const MIN_EDITOR_TEMPO = 40;
export const MAX_EDITOR_TEMPO = 300;

export function getTempoInputCommit(
  draft: string,
  min = MIN_EDITOR_TEMPO,
  max = MAX_EDITOR_TEMPO
): number | null {
  const trimmed = draft.trim();
  if (!trimmed) return null;

  const value = Number(trimmed);
  if (!Number.isInteger(value) || value < min || value > max) return null;

  return value;
}

export function normalizeTempoDraft(
  draft: string,
  fallback: number,
  min = MIN_EDITOR_TEMPO,
  max = MAX_EDITOR_TEMPO
): number {
  const trimmed = draft.trim();
  if (!trimmed) return fallback;

  const value = Number(trimmed);
  if (!Number.isFinite(value)) return fallback;

  return Math.min(max, Math.max(min, Math.round(value)));
}

export function getTempoToApplyFromPlayback(tempo: number, speed: number): number | null {
  const effectiveTempo = Math.round(tempo * speed);

  if (
    effectiveTempo === tempo ||
    effectiveTempo < MIN_EDITOR_TEMPO ||
    effectiveTempo > MAX_EDITOR_TEMPO
  ) {
    return null;
  }

  return effectiveTempo;
}
