export interface ScoreElementHighlightOptions {
  isPlaying?: boolean;
  isInsertTarget?: boolean;
  isBeamActive?: boolean;
  isTieActive?: boolean;
  isSelected?: boolean;
}

const HIGHLIGHT_CLASS_NAMES = {
  playing: 'rounded-md bg-emerald-50 ring-2 ring-emerald-500',
  insertTarget:
    'relative rounded-md bg-emerald-50 ring-2 ring-emerald-500 after:absolute after:-right-1 after:top-1 after:h-[calc(100%-0.5rem)] after:w-0.5 after:rounded-full after:bg-emerald-500',
  beam: 'rounded-md bg-amber-50 ring-2 ring-amber-500',
  tie: 'rounded-md bg-sky-50 ring-2 ring-sky-500',
  selected: 'rounded-md bg-indigo-50 ring-2 ring-indigo-500',
  idle: 'hover:bg-slate-50',
} as const;

export function getScoreElementHighlightClassName(
  options: ScoreElementHighlightOptions
): string {
  if (options.isPlaying) return HIGHLIGHT_CLASS_NAMES.playing;
  if (options.isInsertTarget) return HIGHLIGHT_CLASS_NAMES.insertTarget;
  if (options.isBeamActive) return HIGHLIGHT_CLASS_NAMES.beam;
  if (options.isTieActive) return HIGHLIGHT_CLASS_NAMES.tie;
  if (options.isSelected) return HIGHLIGHT_CLASS_NAMES.selected;
  return HIGHLIGHT_CLASS_NAMES.idle;
}
