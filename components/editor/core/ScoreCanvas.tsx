'use client';

import Image from 'next/image';
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type CompositionEvent,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { PlusIcon } from '@/components/ui/icons';
import { showToast } from '@/lib/toast';
import { cn } from '@/lib/utils';
import { useScoreStore } from '../hooks/useScoreStore';
import { DEFAULT_PRODUCER, formatFingeringSystemLabel, getInstrumentLabel } from '../lib/constants';
import { getNormalizedScoreDisplayScale } from '../hooks/useScoreDisplayScale';
import { getFingeringUrl } from '../lib/fingeringMap';
import { getScoreElementHighlightClassName } from '../lib/scoreElementHighlight';
import { getLowDotOffsetTop } from '../lib/scoreLowDot';
import { buildElementTonalityMap, formatKeySignatureLabel, formatTonalityHintBadge, getEffectiveFingeringKey, getTonalityHints, hasAdvancedTonality } from '@/lib/editor/tonality';
import { formatNoteValue } from '@/lib/editor/note-values';
import { getTupletGroupsForMeasure } from '@/lib/editor/tuplets';
import { useEditorT } from '../i18n/editor-locale';
import { LyricsInput } from '../overlay/LyricsInput';
import type { Beam, Duration, ExpressionMark, FingeringSystem, InstrumentType, Lyric, LyricLine, Measure, ScoreElement, ScoreSection, Tie, TupletGroup } from '@/lib/editor/types';
import type { EffectiveTonality, TonalityHint } from '@/lib/editor/tonality';

interface NotePosition {
  measureIndex: number;
  noteIndex: number;
}

interface ScoreCanvasProps {
  exportRef?: RefObject<HTMLDivElement | null>;
  readOnly?: boolean;
  displayScale?: number;
  showLyricsOverride?: boolean;
  showFingeringOverride?: boolean;
  /** 当前正在播放/试听的元素位置，用于谱面高亮 */
  playingPosition?: { measureIndex: number; noteIndex: number } | null;
  /** 点击音符时触发（用于试听） */
  onNotePreview?: (measureIndex: number, noteIndex: number) => void;
  /** 点击调性提示时打开轻量编辑器（只读/导出时不传） */
  onRequestTonalityEditor?: (target?: 'initial' | string) => void;
  /** 在当前选中音之后（未选中则为谱尾）直接创建一处新的调号切换 */
  onAddTonalitySwitch?: () => void;
}

function createScoreScaleStyle(displayScale: number): CSSProperties {
  const scale = getNormalizedScoreDisplayScale(displayScale) / 100;
  const rem = (value: number) => `${Number((value * scale).toFixed(4))}rem`;
  const minRem = (value: number, min: number) => `${Number(Math.max(min, value * scale).toFixed(4))}rem`;
  const px = (value: number, min: number) => `${Number(Math.max(min, value * scale).toFixed(2))}px`;

  return {
    '--score-note-width': rem(3.5),
    '--score-extension-width': rem(2.5),
    '--score-barline-width': rem(2),
    '--score-element-py': rem(0.125),
    '--score-measure-px': rem(0.25),
    '--score-measure-py': rem(0.25),
    '--score-fingering-width': rem(3),
    '--score-fingering-height': rem(2.75),
    '--score-tie-height': minRem(0.5, 0.5),
    '--score-tie-arc-height': minRem(0.4375, 0.375),
    '--score-tie-stroke-width': px(2, 1.5),
    '--score-high-dot-row-height': minRem(0.5625, 0.5),
    '--score-low-dot-row-height': minRem(0.75, 0.625),
    '--score-main-row-height': rem(1.25),
    '--score-note-body-width': rem(2.25),
    '--score-note-font': rem(1.125),
    '--score-dot-font': rem(1),
    '--score-augmentation-dot-font': rem(0.875),
    '--score-duration-slot-1': rem(0.875),
    '--score-duration-slot-2': rem(1.0625),
    '--score-duration-slot-3': rem(1.375),
    '--score-duration-line-gap': rem(0.1875),
    '--score-duration-slot-pad-top': rem(0.625),
    '--score-duration-line-height': rem(0.125),
    '--score-duration-line-width': rem(0.875),
    '--score-duration-beam-isolated-width': rem(1),
    '--score-beam-overlap': rem(0.5625),
    // 低音点在“时值槽与自身时值线数量一致”时的偏移：保证低音点与最后一条时值线之间留出空隙。
    '--score-low-dot-offset-1': rem(-0.1875),
    '--score-low-dot-offset-2': rem(-0.0625),
    '--score-low-dot-offset-3': rem(-0.0625),
    '--score-lyric-row-height': rem(1.5),
    '--score-lyric-text-width': rem(4),
    '--score-lyric-text-font': rem(0.875),
    '--score-ornament-row-height': rem(0.875),
    '--score-ornament-font': rem(0.875),
    '--score-breath-mark-height': rem(0.8125),
    '--score-breath-mark-width': rem(0.75),
    '--score-breath-stroke-width': px(1.65, 1.1),
    '--score-expression-row-height': rem(1),
    '--score-expression-font': rem(0.875),
    '--score-final-barline-height': rem(1.5),
    '--score-final-barline-gap': rem(0.25),
    '--score-thick-bar-width': rem(0.1875),
  } as CSSProperties;
}

function createPositionKey(measureIndex: number, noteIndex: number): string {
  return `${measureIndex}:${noteIndex}`;
}

function normalizeLyricLine(line?: LyricLine): LyricLine {
  return line === 2 ? 2 : 1;
}

function createLyricKey(measureIndex: number, noteIndex: number, line: LyricLine): string {
  return `${measureIndex}:${noteIndex}:${line}`;
}

function tokenizeLyricText(text: string): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();

  if (!normalized) {
    return [];
  }

  return normalized.match(/[A-Za-z0-9]+(?:[-'][A-Za-z0-9]+)*|[\u3400-\u9FFF]|[^\s]/g) ?? [];
}

function splitPastedLyricLines(text: string): string[] {
  return text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

function getDurationLineCount(duration: Duration): number {
  switch (duration) {
    case '1/8':
      return 1;
    case '1/16':
      return 2;
    case '1/32':
      return 3;
    default:
      return 0;
  }
}

function isBeamableElement(element: ScoreElement | undefined): element is ScoreElement & { duration: Duration } {
  return !!element && (element.type === 'note' || element.type === 'rest') && getDurationLineCount(element.duration) > 0;
}

function getElementDurationLineCount(element: ScoreElement | undefined): number {
  if (!isBeamableElement(element)) return 0;
  return getDurationLineCount(element.duration);
}

function getMeasureDurationLineCount(measure: Measure): number {
  return measure.elements.reduce((maxLineCount, element) => {
    if (element.type !== 'note' && element.type !== 'rest') {
      return maxLineCount;
    }

    return Math.max(maxLineCount, getDurationLineCount(element.duration));
  }, 0);
}

function getDurationBeamSegmentPosition(
  beams: Beam[],
  measureElements: ScoreElement[],
  measureIndex: number,
  noteIndex: number,
  level: number
): 'none' | 'start' | 'middle' | 'end' {
  for (const beam of beams) {
    if (
      beam.startMeasureIndex !== measureIndex ||
      beam.endMeasureIndex !== measureIndex ||
      noteIndex < beam.startNoteIndex ||
      noteIndex > beam.endNoteIndex
    ) {
      continue;
    }

    let segmentStart: number | null = null;

    for (let i = beam.startNoteIndex; i <= beam.endNoteIndex; i += 1) {
      const canJoinAtLevel = getElementDurationLineCount(measureElements[i]) >= level;

      if (canJoinAtLevel) {
        if (segmentStart === null) {
          segmentStart = i;
        }
        continue;
      }

      if (segmentStart !== null) {
        const segmentEnd = i - 1;
        if (segmentEnd - segmentStart + 1 >= 2 && segmentStart <= noteIndex && noteIndex <= segmentEnd) {
          if (noteIndex === segmentStart) return 'start';
          if (noteIndex === segmentEnd) return 'end';
          return 'middle';
        }
        segmentStart = null;
      }
    }

    if (segmentStart !== null) {
      const segmentEnd = beam.endNoteIndex;
      if (segmentEnd - segmentStart + 1 >= 2 && segmentStart <= noteIndex && noteIndex <= segmentEnd) {
        if (noteIndex === segmentStart) return 'start';
        if (noteIndex === segmentEnd) return 'end';
        return 'middle';
      }
    }
  }

  return 'none';
}

function isPositionInDurationBeam(beams: Beam[], measureIndex: number, noteIndex: number): boolean {
  return beams.some(
    (beam) =>
      beam.startMeasureIndex === measureIndex &&
      beam.endMeasureIndex === measureIndex &&
      beam.startNoteIndex <= noteIndex &&
      noteIndex <= beam.endNoteIndex
  );
}

type TieSegmentPosition = 'start' | 'middle' | 'end';

function getTieSegmentPositions(
  ties: Tie[],
  measureIndex: number,
  noteIndex: number
): TieSegmentPosition[] {
  const positions = new Set<TieSegmentPosition>();

  for (const tie of ties) {
    if (
      tie.startMeasureIndex !== measureIndex ||
      tie.endMeasureIndex !== measureIndex ||
      noteIndex < tie.startNoteIndex ||
      noteIndex > tie.endNoteIndex
    ) {
      continue;
    }

    if (noteIndex === tie.startNoteIndex) {
      positions.add('start');
    } else if (noteIndex === tie.endNoteIndex) {
      positions.add('end');
    } else {
      positions.add('middle');
    }
  }

  return Array.from(positions);
}

function TieSegment({
  positions,
}: {
  positions: TieSegmentPosition[];
}) {
  return (
    <div className={TIE_SLOT_CLASS}>
      {positions.map((position) => (
        <span
          key={position}
          className={cn(
            'block h-[var(--score-tie-arc-height)] border-t border-slate-800 [border-top-width:var(--score-tie-stroke-width)]',
            position === 'middle' && 'absolute bottom-0 left-0 right-0',
            position === 'start' &&
              'absolute bottom-0 left-1/2 right-0 rounded-tl-full border-l [border-left-width:var(--score-tie-stroke-width)]',
            position === 'end' &&
              'absolute bottom-0 left-0 right-1/2 rounded-tr-full border-r [border-right-width:var(--score-tie-stroke-width)]'
          )}
        />
      ))}
    </div>
  );
}

function MordentMark({ direction }: { direction: 'upper' | 'lower' }) {
  return (
    <svg aria-hidden="true" className="h-[var(--score-ornament-font)] w-6" viewBox="0 0 42 18">
      <path
        d="M2 10 C5 3 8 3 11 10 C14 17 17 17 20 10 C23 3 26 3 29 10 C32 17 35 17 40 8"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.5"
      />
      {direction === 'lower' && (
        <path d="M21 2.5 L21 15.5" stroke="currentColor" strokeLinecap="round" strokeWidth="1.9" />
      )}
    </svg>
  );
}

function BreathMark() {
  return (
    <svg aria-hidden="true" className="h-[var(--score-breath-mark-height)] w-[var(--score-breath-mark-width)]" viewBox="0 0 20 16">
      <path
        d="M6 2.5 L10 13.5 L14 2.5"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="var(--score-breath-stroke-width)"
      />
    </svg>
  );
}

function OrnamentRow({ expressions }: { expressions: ExpressionMark[] }) {
  const breathExpression = expressions.find((expression) => expression.type === 'breath');
  const ornamentExpression = expressions.find((expression) => expression.type === 'ornament');

  if (!breathExpression && !ornamentExpression) {
    return null;
  }

  return (
    <div className="relative flex h-full w-full items-center justify-center text-slate-800">
      {ornamentExpression && (
        <MordentMark direction={ornamentExpression.value === 'lower-mordent' ? 'lower' : 'upper'} />
      )}
      {breathExpression && (
        <span className="absolute right-0 top-0 flex h-full items-start justify-end">
          <BreathMark />
        </span>
      )}
    </div>
  );
}

function renderBarlineSymbol(element: ScoreElement) {
  if (element.type !== 'barline') return null;

  switch (element.barlineType) {
    case 'double':
      return <span className="tracking-[-0.12em]">||</span>;
    case 'final':
      return (
        <span className="flex h-[var(--score-final-barline-height)] items-stretch justify-center gap-[var(--score-final-barline-gap)]">
          <span className="block w-px bg-slate-700" />
          <span className="block w-[var(--score-thick-bar-width)] bg-slate-700" />
        </span>
      );
    case 'repeat-start':
      return <span className="tracking-[-0.08em]">||:</span>;
    case 'repeat-end':
      return <span className="tracking-[-0.08em]">:||</span>;
    default:
      return <span>|</span>;
  }
}

function renderNoteValue(value: string) {
  return formatNoteValue(value);
}

function buildNotePositions(measures: Measure[]): NotePosition[] {
  const positions: NotePosition[] = [];

  measures.forEach((measure, measureIndex) => {
    measure.elements.forEach((element, noteIndex) => {
      if (element.type === 'note') {
        positions.push({ measureIndex, noteIndex });
      }
    });
  });

  return positions;
}

const LYRIC_ROW_CLASS = 'mt-0.5 flex h-[var(--score-lyric-row-height)] flex-shrink-0 items-center justify-center';
const TIE_SLOT_CLASS = 'relative h-[var(--score-tie-height)] w-full flex-shrink-0 overflow-visible';
const ORNAMENT_ROW_CLASS = 'flex h-[var(--score-ornament-row-height)] w-full flex-shrink-0 items-center justify-center';
const EXPRESSION_ROW_CLASS = 'flex h-[var(--score-expression-row-height)] flex-shrink-0 items-center justify-center';

function getDurationSlotClassName(slotLineCount: number): string {
  switch (slotLineCount) {
    case 1:
      return 'mt-0.5 flex h-[var(--score-duration-slot-1)] w-full flex-shrink-0 flex-col items-center gap-[var(--score-duration-line-gap)] pt-[var(--score-duration-slot-pad-top)]';
    case 2:
      return 'mt-0.5 flex h-[var(--score-duration-slot-2)] w-full flex-shrink-0 flex-col items-center gap-[var(--score-duration-line-gap)] pt-[var(--score-duration-slot-pad-top)]';
    case 3:
      return 'mt-0.5 flex h-[var(--score-duration-slot-3)] w-full flex-shrink-0 flex-col items-center gap-[var(--score-duration-line-gap)] pt-[var(--score-duration-slot-pad-top)]';
    default:
      return 'hidden';
  }
}

function getDurationSpacerClassName(slotLineCount: number): string {
  switch (slotLineCount) {
    case 1:
      return 'mt-0.5 h-[var(--score-duration-slot-1)] flex-shrink-0';
    case 2:
      return 'mt-0.5 h-[var(--score-duration-slot-2)] flex-shrink-0';
    case 3:
      return 'mt-0.5 h-[var(--score-duration-slot-3)] flex-shrink-0';
    default:
      return 'hidden';
  }
}

function DurationLines({
  lineCount,
  slotLineCount,
  getLineClassName,
}: {
  lineCount: number;
  slotLineCount: number;
  getLineClassName?: (level: number) => string | undefined;
}) {
  return (
    <div className={getDurationSlotClassName(slotLineCount)}>
      {[1, 2, 3].slice(0, slotLineCount).map((level) => {
        const shouldShowLine = level <= lineCount;

        return (
          <span
            key={level}
            className={cn(
              'block h-[var(--score-duration-line-height)] flex-shrink-0',
              shouldShowLine ? 'bg-slate-900' : 'bg-transparent',
              getLineClassName ? getLineClassName(level) : 'w-[var(--score-duration-line-width)] rounded-full'
            )}
          />
        );
      })}
    </div>
  );
}

interface LyricFieldProps {
  line: LyricLine;
  value: string;
  active: boolean;
  disabled: boolean;
  placeholder?: string;
  inputRef: (node: HTMLInputElement | null) => void;
  onChange: (text: string) => void;
  onFocus: () => void;
  onBlur: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  onPaste: (event: ClipboardEvent<HTMLInputElement>) => void;
  onCompositionStart: (event: CompositionEvent<HTMLInputElement>) => void;
  onCompositionEnd: (event: CompositionEvent<HTMLInputElement>) => void;
}

interface NoteElementProps {
  element: ScoreElement;
  measureIndex: number;
  noteIndex: number;
  isSelected: boolean;
  isPlaying?: boolean;
  isBeamPreview: boolean;
  instrumentType: InstrumentType;
  fingeringKey: FingeringSystem;
  showFingering: boolean;
  showLyrics: boolean;
  measureElements: ScoreElement[];
  durationSlotLineCount: number;
  beams: Beam[];
  ties: Tie[];
  isBeamStart: boolean;
  isTieStart: boolean;
  isTiePreview: boolean;
  isInsertTarget: boolean;
  isExporting: boolean;
  showTieRow: boolean;
  expressions: ExpressionMark[];
  showOrnamentRow: boolean;
  showExpressionRow: boolean;
  lyricLines: LyricLine[];
  lyricFields?: LyricFieldProps[];
  onClick: () => void;
}

const NoteElementComponent = memo(function NoteElementComponent({
  element,
  measureIndex,
  noteIndex,
  isSelected,
  isPlaying = false,
  isBeamPreview,
  instrumentType,
  fingeringKey,
  showFingering,
  showLyrics,
  measureElements,
  durationSlotLineCount,
  beams,
  ties,
  isBeamStart,
  isTieStart,
  isTiePreview,
  isInsertTarget,
  isExporting,
  showTieRow,
  expressions,
  showOrnamentRow,
  showExpressionRow,
  lyricLines,
  lyricFields,
  onClick,
}: NoteElementProps) {
  if (element.type === 'note') {
    const durationLineCount = getDurationLineCount(element.duration);
    const hasDurationLines = durationLineCount > 0;
    const fingeringUrl = showFingering
      ? getFingeringUrl(fingeringKey, element.value, element.hasHighDot || false, element.hasLowDot || false, instrumentType)
      : null;
    const tieSegmentPositions = getTieSegmentPositions(ties, measureIndex, noteIndex);
    const isInDurationBeam = isPositionInDurationBeam(beams, measureIndex, noteIndex);
    const dynamicExpression = expressions.find((expression) => expression.type === 'dynamic');
    const lowDotOffsetStyle = hasDurationLines
      ? { top: getLowDotOffsetTop(durationLineCount, durationSlotLineCount) }
      : undefined;

    return (
      <div
        className={cn(
          'score-element-hit relative flex w-[var(--score-note-width)] cursor-pointer flex-col items-center py-[var(--score-element-py)] transition-all',
          getScoreElementHighlightClassName({
            isPlaying,
            isInsertTarget,
            isBeamActive: isBeamStart || isBeamPreview,
            isTieActive: isTieStart || isTiePreview,
            isSelected,
          })
        )}
        onClick={onClick}
      >
        <div className={cn('w-[var(--score-fingering-width)] flex-shrink-0 overflow-hidden transition-[height]', showFingering ? 'h-[var(--score-fingering-height)]' : 'h-0')}>
          {fingeringUrl && (
            <Image
              src={fingeringUrl}
              alt={`${element.value} fingering`}
              width={48}
              height={48}
              className="h-full w-full object-contain"
              unoptimized
            />
          )}
        </div>

        {showOrnamentRow && (
          <div className={ORNAMENT_ROW_CLASS}>
            <OrnamentRow expressions={expressions} />
          </div>
        )}

        {showTieRow && (
          <TieSegment positions={tieSegmentPositions} />
        )}

        <div className="flex h-[var(--score-high-dot-row-height)] flex-shrink-0 items-center justify-center">
          {element.hasHighDot && element.value !== 'b7' && (
            <span className="text-[length:var(--score-dot-font)] font-bold leading-none text-slate-800">•</span>
          )}
        </div>

        <div className="flex h-[var(--score-main-row-height)] flex-shrink-0 items-center justify-center">
          <div className="relative flex h-[var(--score-main-row-height)] w-[var(--score-note-body-width)] items-end justify-center">
            <span className="text-[length:var(--score-note-font)] font-bold leading-none text-slate-800">{renderNoteValue(element.value)}</span>
            {element.hasAugmentationDot && (
              <span className="absolute bottom-0 right-0 text-[length:var(--score-augmentation-dot-font)] font-bold leading-none text-slate-800">•</span>
            )}
          </div>
        </div>

        {hasDurationLines && (
          <DurationLines
            lineCount={durationLineCount}
            slotLineCount={durationSlotLineCount}
            getLineClassName={(level) => {
              const beamSegmentPosition = getDurationBeamSegmentPosition(
                beams,
                measureElements,
                measureIndex,
                noteIndex,
                level
              );

              return cn(
                beamSegmentPosition === 'middle' && '-mx-px w-[calc(100%+2px)] rounded-none',
                beamSegmentPosition === 'start' && '-mr-px w-[calc(50%+var(--score-beam-overlap))] self-end rounded-l-full rounded-r-none',
                beamSegmentPosition === 'end' && '-ml-px w-[calc(50%+var(--score-beam-overlap))] self-start rounded-l-none rounded-r-full',
                beamSegmentPosition === 'none' && isInDurationBeam && 'w-[var(--score-duration-beam-isolated-width)] rounded-[1px]',
                beamSegmentPosition === 'none' && !isInDurationBeam && 'w-[var(--score-duration-line-width)] rounded-full'
              );
            }}
          />
        )}

        <div className="flex h-[var(--score-low-dot-row-height)] flex-shrink-0 items-center justify-center">
          {element.hasLowDot && (
            <span
              className={cn(
                'text-[length:var(--score-dot-font)] font-bold leading-none text-slate-800',
                hasDurationLines && 'relative'
              )}
              style={lowDotOffsetStyle}
            >
              •
            </span>
          )}
        </div>

        {(showLyrics || showExpressionRow) && !hasDurationLines && durationSlotLineCount > 0 && (
          <div className={getDurationSpacerClassName(durationSlotLineCount)} />
        )}

        {showExpressionRow && (
          <div className={EXPRESSION_ROW_CLASS}>
            {dynamicExpression && (
              <span className="font-serif text-[length:var(--score-expression-font)] font-semibold italic leading-none text-slate-700">
                {dynamicExpression.value}
              </span>
            )}
          </div>
        )}

        {showLyrics && lyricFields?.map((lyricField) => (
          <div key={lyricField.line} className={LYRIC_ROW_CLASS}>
            {isExporting ? (
              <span className="flex h-[var(--score-lyric-row-height)] w-[var(--score-lyric-text-width)] items-center justify-center px-1 text-center text-[length:var(--score-lyric-text-font)] leading-none text-slate-700">
                {lyricField.value}
              </span>
            ) : (
              <LyricsInput
                value={lyricField.value}
                active={lyricField.active}
                disabled={lyricField.disabled}
                placeholder={lyricField.placeholder}
                inputRef={lyricField.inputRef}
                onChange={lyricField.onChange}
                onFocus={lyricField.onFocus}
                onBlur={lyricField.onBlur}
                onKeyDown={lyricField.onKeyDown}
                onPaste={lyricField.onPaste}
                onCompositionStart={lyricField.onCompositionStart}
                onCompositionEnd={lyricField.onCompositionEnd}
              />
            )}
          </div>
        ))}
      </div>
    );
  }

  const widthClass =
    element.type === 'barline'
      ? 'w-[var(--score-barline-width)]'
      : element.type === 'extension'
        ? 'w-[var(--score-extension-width)]'
        : 'w-[var(--score-note-width)]';
  const symbol = element.type === 'rest' ? '0' : element.type === 'extension' ? '-' : null;
  const symbolColor = element.type === 'barline' ? 'text-slate-700' : 'text-slate-800';
  const restDurationLineCount = element.type === 'rest' ? getDurationLineCount(element.duration) : 0;
  const isInDurationBeam = isPositionInDurationBeam(beams, measureIndex, noteIndex);
  const tieSegmentPositions = getTieSegmentPositions(ties, measureIndex, noteIndex);

  return (
    <div
      className={cn(
        'score-element-hit relative flex cursor-pointer flex-col items-center py-[var(--score-element-py)] transition-all',
        widthClass,
        getScoreElementHighlightClassName({
          isPlaying,
          isInsertTarget,
          isBeamActive: isBeamStart || isBeamPreview,
          isSelected,
        })
      )}
      onClick={onClick}
    >
      <div className={cn('w-[var(--score-fingering-width)] flex-shrink-0 overflow-hidden transition-[height]', showFingering ? 'h-[var(--score-fingering-height)]' : 'h-0')} />
      {showOrnamentRow && (
        <div className={ORNAMENT_ROW_CLASS}>
          {(element.type === 'extension' || element.type === 'rest') && <OrnamentRow expressions={expressions} />}
        </div>
      )}
      {showTieRow && <TieSegment positions={tieSegmentPositions} />}
      <div className="h-[var(--score-high-dot-row-height)] flex-shrink-0" />
      <div className="flex h-[var(--score-main-row-height)] flex-shrink-0 items-center justify-center">
        <div className="relative flex h-[var(--score-main-row-height)] w-[var(--score-note-body-width)] items-end justify-center">
          <span className={cn('text-[length:var(--score-note-font)] font-bold leading-none', symbolColor)}>
            {element.type === 'barline' ? renderBarlineSymbol(element) : symbol}
          </span>
          {element.type === 'rest' && element.hasAugmentationDot && (
            <span className="absolute bottom-0 right-0 text-[length:var(--score-augmentation-dot-font)] font-bold leading-none text-slate-800">•</span>
          )}
        </div>
      </div>
      {restDurationLineCount > 0 ? (
        <DurationLines
          lineCount={restDurationLineCount}
          slotLineCount={durationSlotLineCount}
          getLineClassName={(level) => {
            const beamSegmentPosition = getDurationBeamSegmentPosition(
              beams,
              measureElements,
              measureIndex,
              noteIndex,
              level
            );

            return cn(
              beamSegmentPosition === 'middle' && '-mx-px w-[calc(100%+2px)] rounded-none',
              beamSegmentPosition === 'start' && '-mr-px w-[calc(50%+var(--score-beam-overlap))] self-end rounded-l-full rounded-r-none',
              beamSegmentPosition === 'end' && '-ml-px w-[calc(50%+var(--score-beam-overlap))] self-start rounded-l-none rounded-r-full',
              beamSegmentPosition === 'none' && isInDurationBeam && 'w-[var(--score-duration-beam-isolated-width)] rounded-[1px]',
              beamSegmentPosition === 'none' && !isInDurationBeam && 'w-[var(--score-duration-line-width)] rounded-full'
            );
          }}
        />
      ) : durationSlotLineCount > 0 ? (
        <div className={getDurationSpacerClassName(durationSlotLineCount)} />
      ) : null}
      <div className="h-[var(--score-low-dot-row-height)] flex-shrink-0" />
      {showExpressionRow && <div className={EXPRESSION_ROW_CLASS} />}
      {showLyrics && lyricLines.map((line) => (
        <div key={line} className={LYRIC_ROW_CLASS} />
      ))}
    </div>
  );
});

interface MeasureProps {
  measure: Measure;
  sections: ScoreSection[];
  measureIndex: number;
  selectedNoteIndex: number | null;
  playingNoteIndex?: number | null;
  onNotePreview?: (noteIndex: number) => void;
  instrumentType: InstrumentType;
  tonalityByElementId: ReadonlyMap<string, EffectiveTonality>;
  tonalityHintsByElementId: ReadonlyMap<string, TonalityHint>;
  tonalityEndHintsByMeasureId: ReadonlyMap<string, TonalityHint[]>;
  initialFingeringKey: FingeringSystem;
  onRequestTonalityEditor?: (target?: 'initial' | string) => void;
  showFingering: boolean;
  showLyrics: boolean;
  showSecondLyricLine: boolean;
  durationSlotLineCount: number;
  beams: Beam[];
  ties: Tie[];
  tupletGroups: TupletGroup[];
  onRemoveTupletGroup?: (groupId: string) => void;
  beamStartPosition: { measureIndex: number; noteIndex: number } | null;
  tieStartPosition: { measureIndex: number; noteIndex: number } | null;
  isBeamMode: boolean;
  isTieMode: boolean;
  isInsertMode: boolean;
  isExporting: boolean;
  showTieRow: boolean;
  lyricsDisabled: boolean;
  lyricsByKey: Map<string, string>;
  expressionsByKey: Map<string, ExpressionMark[]>;
  showOrnamentRow: boolean;
  showExpressionRow: boolean;
  readOnly: boolean;
  lyricDrafts: Record<string, string>;
  activeLyricKey: string | null;
  registerLyricInput: (measureIndex: number, noteIndex: number, line: LyricLine, node: HTMLInputElement | null) => void;
  onSelectNote: (noteIndex: number) => void;
  onLyricChange: (measureIndex: number, noteIndex: number, line: LyricLine, text: string) => void;
  onLyricFocus: (measureIndex: number, noteIndex: number, line: LyricLine) => void;
  onLyricBlur: (measureIndex: number, noteIndex: number, line: LyricLine) => void;
  onLyricKeyDown: (measureIndex: number, noteIndex: number, line: LyricLine, event: KeyboardEvent<HTMLInputElement>) => void;
  onLyricPaste: (measureIndex: number, noteIndex: number, line: LyricLine, event: ClipboardEvent<HTMLInputElement>) => void;
  onLyricCompositionStart: (
    measureIndex: number,
    noteIndex: number,
    line: LyricLine,
    event: CompositionEvent<HTMLInputElement>
  ) => void;
  onLyricCompositionEnd: (
    measureIndex: number,
    noteIndex: number,
    line: LyricLine,
    event: CompositionEvent<HTMLInputElement>
  ) => void;
}

const MeasureComponent = memo(function MeasureComponent({
  measure,
  measureIndex,
  selectedNoteIndex,
  playingNoteIndex = null,
  onNotePreview,
  instrumentType,
  tonalityByElementId,
  tonalityHintsByElementId,
  tonalityEndHintsByMeasureId,
  initialFingeringKey,
  onRequestTonalityEditor,
  showFingering,
  showLyrics,
  showSecondLyricLine,
  durationSlotLineCount,
  beams,
  ties,
  tupletGroups,
  onRemoveTupletGroup,
  beamStartPosition,
  tieStartPosition,
  isBeamMode,
  isTieMode,
  isInsertMode,
  isExporting,
  showTieRow,
  lyricsDisabled,
  lyricsByKey,
  expressionsByKey,
  showOrnamentRow,
  showExpressionRow,
  readOnly,
  lyricDrafts,
  activeLyricKey,
  registerLyricInput,
  onSelectNote,
  onLyricChange,
  onLyricFocus,
  onLyricBlur,
  onLyricKeyDown,
  onLyricPaste,
  onLyricCompositionStart,
  onLyricCompositionEnd,
  sections,
}: MeasureProps) {
  const lyricLines: LyricLine[] = showSecondLyricLine ? [1, 2] : [1];
  const sectionByElementId = new Map(
    sections
      .filter((section) => section.anchor.beforeElementId !== null)
      .map((section) => [section.anchor.beforeElementId, section])
  );
  const lineEndSection = sections.find((section) => section.anchor.beforeElementId === null);

  const renderSectionMarker = (section: ScoreSection, noteIndex: number) => {
    const sectionMarkerClassName =
      'score-element-hit relative flex flex-shrink-0 flex-col items-center py-[var(--score-element-py)]';
    const sectionMarkerContent = (
      <>
        <div className={cn('w-1 flex-shrink-0 transition-[height]', showFingering ? 'h-[var(--score-fingering-height)]' : 'h-0')} />
        {showOrnamentRow && <div className={ORNAMENT_ROW_CLASS} />}
        {showTieRow && <div className={TIE_SLOT_CLASS} />}
        <div className="h-[var(--score-high-dot-row-height)] flex-shrink-0" />
        <div className="flex h-[var(--score-main-row-height)] items-center justify-center px-1">
          <span
            className={cn(
              'inline-flex min-w-5 max-w-24 items-center justify-center truncate rounded-[2px] border border-slate-500 bg-white px-1 py-0.5 font-serif text-[10px] font-bold leading-none text-slate-700 shadow-[0_1px_0_rgba(15,23,42,0.08)]',
              !readOnly && !isExporting && selectedNoteIndex === noteIndex && 'border-amber-500 bg-amber-50 text-amber-900 ring-2 ring-amber-200'
            )}
            title={section.label}
          >
            <span className="relative" style={isExporting ? { top: '-0.5em' } : undefined}>
              {section.label}
            </span>
          </span>
        </div>
      </>
    );

    return isExporting ? (
      <div key={section.id} className={sectionMarkerClassName}>
        {sectionMarkerContent}
      </div>
    ) : (
      <button
        key={section.id}
        type="button"
        disabled={readOnly || isBeamMode || isTieMode || measure.elements.length === 0}
        onClick={() => onSelectNote(noteIndex)}
        className={cn(sectionMarkerClassName, 'cursor-pointer disabled:cursor-default')}
        aria-label={`段落 ${section.label}`}
      >
        {sectionMarkerContent}
      </button>
    );
  };

  const renderTonalityHint = (hint: TonalityHint) => {
    const label = `${formatKeySignatureLabel(hint.keySignature)} · ${formatFingeringSystemLabel(hint.fingeringKey)}调指法`;
    const hintText = formatTonalityHintBadge(hint.index);
    const canEdit = !readOnly && !isExporting && Boolean(onRequestTonalityEditor);
    const content = (
      <span className={cn(
        'inline-flex items-center rounded px-0.5 py-0.5 font-serif text-[11px] font-semibold leading-none text-slate-600',
        canEdit && 'cursor-pointer hover:bg-sky-50 hover:text-sky-700'
      )}>
        {hintText}
      </span>
    );

    return (
      <div
        key={`tonality-${hint.id}`}
        className="relative flex flex-shrink-0 items-center self-stretch pr-0.5"
        aria-label={`调性提示 ${hintText}：${label}`}
        title={`${hintText} ${label}`}
      >
        {canEdit ? (
          <button
            type="button"
            onClick={() => onRequestTonalityEditor?.(hint.kind === 'initial' ? 'initial' : hint.changeId)}
            aria-label={`编辑调性提示 ${hintText}：${label}`}
          >
            {content}
          </button>
        ) : content}
      </div>
    );
  };

  const renderElementNode = (element: ScoreElement, noteIndex: number) => {
        const positionKey = createPositionKey(measureIndex, noteIndex);
        const section = sectionByElementId.get(element.id);
        const tonality = tonalityByElementId.get(element.id);
        const tonalityHint = tonalityHintsByElementId.get(element.id);

        return (
          <div key={element.id} className="flex flex-shrink-0 items-start">
            {section && renderSectionMarker(section, noteIndex)}
            {tonalityHint && renderTonalityHint(tonalityHint)}
            <NoteElementComponent
              element={element}
            measureIndex={measureIndex}
            noteIndex={noteIndex}
            isSelected={selectedNoteIndex === noteIndex}
            isPlaying={playingNoteIndex === noteIndex}
            isBeamPreview={
              !!(
                isBeamMode &&
                beamStartPosition &&
                beamStartPosition.measureIndex === measureIndex &&
                selectedNoteIndex !== null &&
                selectedNoteIndex > beamStartPosition.noteIndex &&
                beamStartPosition.noteIndex <= noteIndex &&
                noteIndex <= selectedNoteIndex
              )
            }
            instrumentType={instrumentType}
            fingeringKey={tonality?.fingeringKey ?? initialFingeringKey}
            showFingering={showFingering}
            showLyrics={showLyrics}
            measureElements={measure.elements}
            durationSlotLineCount={durationSlotLineCount}
            beams={beams}
            ties={ties}
            isBeamStart={
              beamStartPosition?.measureIndex === measureIndex &&
              beamStartPosition.noteIndex === noteIndex
            }
            isTieStart={
              tieStartPosition?.measureIndex === measureIndex &&
              tieStartPosition.noteIndex === noteIndex
            }
            isExporting={isExporting}
            isInsertTarget={isInsertMode && selectedNoteIndex === noteIndex}
            isTiePreview={
              !!(
                isTieMode &&
                tieStartPosition &&
                tieStartPosition.measureIndex === measureIndex &&
                selectedNoteIndex !== null &&
                selectedNoteIndex > tieStartPosition.noteIndex &&
                tieStartPosition.noteIndex <= noteIndex &&
                noteIndex <= selectedNoteIndex
              )
            }
            showTieRow={showTieRow}
            expressions={expressionsByKey.get(positionKey) ?? []}
            showOrnamentRow={showOrnamentRow}
            showExpressionRow={showExpressionRow}
            lyricLines={lyricLines}
            lyricFields={
              element.type === 'note' && showLyrics
                ? lyricLines.map((line) => {
                  const lyricKey = createLyricKey(measureIndex, noteIndex, line);

                  return {
                    line,
                    value: lyricDrafts[lyricKey] ?? lyricsByKey.get(lyricKey) ?? '',
                    active: activeLyricKey === lyricKey,
                    disabled: lyricsDisabled,
                    placeholder: isExporting || readOnly ? '' : line === 2 ? '二行' : undefined,
                    inputRef: (node) => registerLyricInput(measureIndex, noteIndex, line, node),
                    onChange: (text) => onLyricChange(measureIndex, noteIndex, line, text),
                    onFocus: () => onLyricFocus(measureIndex, noteIndex, line),
                    onBlur: () => onLyricBlur(measureIndex, noteIndex, line),
                    onKeyDown: (event) => onLyricKeyDown(measureIndex, noteIndex, line, event),
                    onPaste: (event) => onLyricPaste(measureIndex, noteIndex, line, event),
                    onCompositionStart: (event) => onLyricCompositionStart(measureIndex, noteIndex, line, event),
                    onCompositionEnd: (event) => onLyricCompositionEnd(measureIndex, noteIndex, line, event),
                  };
                })
                : undefined
            }
              onClick={() => {
                if (element.type === "note") {
                  onNotePreview?.(noteIndex);
                }

                onSelectNote(noteIndex);
              }}
            />
          </div>
        );
  };

  const renderTupletBracket = (group: TupletGroup) => {
    const editable = !readOnly && !isExporting && Boolean(onRemoveTupletGroup);
    return (
      <div
        className="pointer-events-none absolute inset-x-0 flex flex-col items-center"
        style={{ top: '-0.95rem' }}
        aria-label={`连音组 ${group.actualNotes}:${group.normalNotes}`}
      >
        {editable ? (
          <button
            type="button"
            onClick={() => onRemoveTupletGroup?.(group.id)}
            className="pointer-events-auto relative z-10 rounded px-1.5 py-0.5 text-[9px] font-semibold leading-none text-slate-500 hover:bg-red-50 hover:text-red-600"
            title="点击移除连音组"
          >
            {group.actualNotes}
          </button>
        ) : (
          <span className="bg-white px-1 text-[9px] font-semibold leading-none text-slate-500">
            {group.actualNotes}
          </span>
        )}
        <div className="h-1.5 w-full rounded-t-sm border-x border-t border-slate-400" />
      </div>
    );
  };

  const renderTupletBracketForRender = renderTupletBracket;
  const tupletGroupsThisMeasure = getTupletGroupsForMeasure(tupletGroups, measureIndex);
  const tupletStartByIndex = new Map(tupletGroupsThisMeasure.map((group) => [group.startNoteIndex, group]));
  const renderedElements: ReactNode[] = [];

  for (let noteIndexCursor = 0; noteIndexCursor < measure.elements.length;) {
    const group = tupletStartByIndex.get(noteIndexCursor);
    if (group) {
      const count = group.endNoteIndex - group.startNoteIndex + 1;
      const groupedElements = measure.elements.slice(noteIndexCursor, noteIndexCursor + count);
      if (groupedElements.length === count) {
        renderedElements.push(
          <div key={`tuplet-${group.id}`} className="relative flex flex-shrink-0 items-start">
            {groupedElements.map((groupElement, offset) =>
              renderElementNode(groupElement, noteIndexCursor + offset)
            )}
            {renderTupletBracketForRender(group)}
          </div>
        );
        noteIndexCursor += count;
        continue;
      }
    }
    renderedElements.push(renderElementNode(measure.elements[noteIndexCursor], noteIndexCursor));
    noteIndexCursor += 1;
  }

  return (
    <div
      className="flex w-full flex-wrap items-start px-[var(--score-measure-px)] py-[var(--score-measure-py)]"
      style={tupletGroupsThisMeasure.length > 0
        ? { paddingTop: 'calc(var(--score-measure-py) + 0.85rem)', rowGap: '1rem' }
        : undefined}
    >
      {renderedElements}
      {lineEndSection && renderSectionMarker(lineEndSection, Math.max(0, measure.elements.length - 1))}
      {(tonalityEndHintsByMeasureId.get(measure.id) ?? []).map((hint) => renderTonalityHint(hint))}
    </div>
  );
});

export function ScoreCanvas({
  exportRef,
  readOnly = false,
  displayScale = 100,
  showLyricsOverride,
  showFingeringOverride,
  playingPosition = null,
  onNotePreview,
  onRequestTonalityEditor,
  onAddTonalitySwitch,
}: ScoreCanvasProps) {
  const scoreDoc = useScoreStore((state) => state.document);
  const selectedMeasureIndex = useScoreStore((state) => state.selectedMeasureIndex);
  const selectedNoteIndex = useScoreStore((state) => state.selectedNoteIndex);
  const selectElement = useScoreStore((state) => state.selectElement);
  const addMeasure = useScoreStore((state) => state.addMeasure);
  const clearSelection = useScoreStore((state) => state.clearSelection);
  const isInsertMode = useScoreStore((state) => state.isInsertMode);
  const isBeamMode = useScoreStore((state) => state.isBeamMode);
  const beamStartPosition = useScoreStore((state) => state.beamStartPosition);
  const startBeam = useScoreStore((state) => state.startBeam);
  const endBeam = useScoreStore((state) => state.endBeam);
  const cancelBeamMode = useScoreStore((state) => state.cancelBeamMode);
  const isTieMode = useScoreStore((state) => state.isTieMode);
  const tieStartPosition = useScoreStore((state) => state.tieStartPosition);
  const startTie = useScoreStore((state) => state.startTie);
  const endTie = useScoreStore((state) => state.endTie);
  const cancelTieMode = useScoreStore((state) => state.cancelTieMode);
  const removeTupletGroup = useScoreStore((state) => state.removeTupletGroup);
  const updateLyrics = useScoreStore((state) => state.updateLyrics);
  const updateLyricsBatch = useScoreStore((state) => state.updateLyricsBatch);
  const activeLyricLine = useScoreStore((state) => state.activeLyricLine);
  const setActiveLyricLine = useScoreStore((state) => state.setActiveLyricLine);
  const isExporting = useScoreStore((state) => state.isExporting);
  const t = useEditorT();

  const [lyricDrafts, setLyricDrafts] = useState<Record<string, string>>({});
  const [composingLyricKey, setComposingLyricKey] = useState<string | null>(null);
  const lyricInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const showLyrics = showLyricsOverride ?? scoreDoc.settings.showLyrics;
  const showFingering = showFingeringOverride ?? scoreDoc.settings.showFingering;
  const notePositions = useMemo(() => buildNotePositions(scoreDoc.measures), [scoreDoc.measures]);
  const notePositionIndexMap = useMemo<Map<string, number>>(() => {
    const entries: Array<[string, number]> = notePositions.map((position, index) => [
      createPositionKey(position.measureIndex, position.noteIndex),
      index,
    ]);
    return new Map<string, number>(entries);
  }, [notePositions]);
  const lyricsByKey = useMemo(() => {
    const map = new Map<string, string>();

    scoreDoc.lyrics.forEach((lyric) => {
      map.set(createLyricKey(lyric.measureIndex, lyric.noteIndex, normalizeLyricLine(lyric.line)), lyric.text);
    });

    return map;
  }, [scoreDoc.lyrics]);
  const secondLyricMeasureIndexes = useMemo(() => {
    const indexes = new Set<number>();

    scoreDoc.lyrics.forEach((lyric) => {
      if (normalizeLyricLine(lyric.line) === 2 && lyric.text.trim()) {
        indexes.add(lyric.measureIndex);
      }
    });

    return indexes;
  }, [scoreDoc.lyrics]);
  const expressionsByKey = useMemo(() => {
    const map = new Map<string, ExpressionMark[]>();

    (scoreDoc.expressions || []).forEach((expression) => {
      const positionKey = createPositionKey(expression.measureIndex, expression.noteIndex);
      const expressions = map.get(positionKey) ?? [];
      expressions.push(expression);
      map.set(positionKey, expressions);
    });

    return map;
  }, [scoreDoc.expressions]);
  const sectionsByMeasureId = useMemo(() => {
    const map = new Map<string, ScoreSection[]>();

    scoreDoc.sections.forEach((section) => {
      const sections = map.get(section.anchor.measureId) ?? [];
      sections.push(section);
      map.set(section.anchor.measureId, sections);
    });

    return map;
  }, [scoreDoc.sections]);
  const tonalityByElementId = useMemo(
    () => buildElementTonalityMap(scoreDoc),
    [scoreDoc]
  );
  const tonalityHints = useMemo(() => getTonalityHints(scoreDoc), [scoreDoc]);
  const tonalityHintsByElementId = useMemo(() => {
    const map = new Map<string, TonalityHint>();
    tonalityHints.forEach((hint) => {
      if (hint.anchorElementId) map.set(hint.anchorElementId, hint);
    });
    return map;
  }, [tonalityHints]);
  const tonalityEndHintsByMeasureId = useMemo(() => {
    const map = new Map<string, TonalityHint[]>();
    tonalityHints.forEach((hint) => {
      if (hint.anchorElementId !== null || hint.measureIndex === null) return;
      const measure = scoreDoc.measures[hint.measureIndex];
      if (!measure) return;
      const list = map.get(measure.id) ?? [];
      list.push(hint);
      map.set(measure.id, list);
    });
    return map;
  }, [tonalityHints, scoreDoc.measures]);
  const initialFingeringKey = getEffectiveFingeringKey(scoreDoc.settings);
  const hasTonalityHints = tonalityHints.length > 0;
  const hasAdvancedScoreTonality = hasAdvancedTonality(scoreDoc);
  const playbackSectionLabels = useMemo(() => {
    const sectionById = new Map(scoreDoc.sections.map((section) => [section.id, section]));
    return scoreDoc.playbackOrder.flatMap((sectionId) => {
      const section = sectionById.get(sectionId);
      return section ? [section.label] : [];
    });
  }, [scoreDoc.playbackOrder, scoreDoc.sections]);
  const tieMeasureIndexes = useMemo(() => {
    const indexes = new Set<number>();

    (scoreDoc.ties || []).forEach((tie) => {
      indexes.add(tie.startMeasureIndex);
      indexes.add(tie.endMeasureIndex);
    });

    return indexes;
  }, [scoreDoc.ties]);
  const showOrnamentRow = (scoreDoc.expressions || []).some(
    (expression) => expression.type === 'breath' || expression.type === 'ornament'
  );
  const showExpressionRow = (scoreDoc.expressions || []).some((expression) => expression.type === 'dynamic');
  const activeLyricKey =
    !readOnly && !isExporting && selectedMeasureIndex !== null && selectedNoteIndex !== null
      ? createLyricKey(selectedMeasureIndex, selectedNoteIndex, activeLyricLine)
      : null;

  useEffect(() => {
    if (!showLyrics) {
      setLyricDrafts({});
      setComposingLyricKey(null);
    }
  }, [showLyrics]);

  useEffect(() => {
    if (scoreDoc.lyrics.length === 0) {
      setLyricDrafts({});
    }
  }, [scoreDoc.lyrics.length]);

  const registerLyricInput = useCallback((measureIndex: number, noteIndex: number, line: LyricLine, node: HTMLInputElement | null) => {
    const positionKey = createLyricKey(measureIndex, noteIndex, line);

    if (node) {
      lyricInputRefs.current[positionKey] = node;
      return;
    }

    delete lyricInputRefs.current[positionKey];
  }, []);

  const clearLyricDrafts = useCallback((positions: NotePosition[], line?: LyricLine) => {
    if (positions.length === 0) return;

    setLyricDrafts((previous) => {
      const next = { ...previous };

      positions.forEach((position) => {
        if (line) {
          delete next[createLyricKey(position.measureIndex, position.noteIndex, line)];
          return;
        }

        delete next[createLyricKey(position.measureIndex, position.noteIndex, 1)];
        delete next[createLyricKey(position.measureIndex, position.noteIndex, 2)];
      });

      return next;
    });
  }, []);

  const focusLyricPosition = useCallback(
    (position: NotePosition | null, line: LyricLine = activeLyricLine) => {
      if (!position) return;

      setActiveLyricLine(line);
      selectElement(position.measureIndex, position.noteIndex);

      if (typeof window === 'undefined') return;

      window.requestAnimationFrame(() => {
        const input = lyricInputRefs.current[createLyricKey(position.measureIndex, position.noteIndex, line)];

        if (input) {
          input.focus();
          input.select();
        }
      });
    },
    [activeLyricLine, selectElement, setActiveLyricLine]
  );

  const getRelativeNotePosition = useCallback(
    (measureIndex: number, noteIndex: number, offset: number): NotePosition | null => {
      const index = notePositionIndexMap.get(createPositionKey(measureIndex, noteIndex));

      if (index === undefined) {
        return null;
      }

      return notePositions[index + offset] ?? null;
    },
    [notePositionIndexMap, notePositions]
  );

  const applyLyricTokens = useCallback(
    (measureIndex: number, noteIndex: number, line: LyricLine, tokens: string[], advanceAfterApply: boolean) => {
      const startIndex = notePositionIndexMap.get(createPositionKey(measureIndex, noteIndex));

      if (startIndex === undefined || tokens.length === 0) {
        return;
      }

      const targetPositions = notePositions.slice(startIndex, startIndex + tokens.length);

      if (targetPositions.length === 0) {
        return;
      }

      const entries: Lyric[] = targetPositions.map((position, index) => ({
        measureIndex: position.measureIndex,
        noteIndex: position.noteIndex,
        line,
        text: tokens[index] ?? '',
      }));

      updateLyricsBatch(entries);
      clearLyricDrafts(targetPositions, line);

      if (advanceAfterApply) {
        focusLyricPosition(notePositions[startIndex + targetPositions.length] ?? null, line);
      }
    },
    [clearLyricDrafts, focusLyricPosition, notePositionIndexMap, notePositions, updateLyricsBatch]
  );

  const applyPastedLyricLines = useCallback(
    (measureIndex: number, noteIndex: number, lineTexts: string[], advanceAfterApply: boolean) => {
      const firstLineTokens = tokenizeLyricText(lineTexts[0] ?? '');
      const secondLineTokens = tokenizeLyricText(lineTexts[1] ?? '');
      const tokenCount = Math.max(firstLineTokens.length, secondLineTokens.length);
      const startIndex = notePositionIndexMap.get(createPositionKey(measureIndex, noteIndex));

      if (startIndex === undefined || tokenCount === 0) {
        return;
      }

      const targetPositions = notePositions.slice(startIndex, startIndex + tokenCount);

      if (targetPositions.length === 0) {
        return;
      }

      const entries: Lyric[] = [];

      targetPositions.forEach((position, index) => {
        entries.push({
          measureIndex: position.measureIndex,
          noteIndex: position.noteIndex,
          line: 1,
          text: firstLineTokens[index] ?? '',
        });
        entries.push({
          measureIndex: position.measureIndex,
          noteIndex: position.noteIndex,
          line: 2,
          text: secondLineTokens[index] ?? '',
        });
      });

      updateLyricsBatch(entries);
      clearLyricDrafts(targetPositions);

      if (advanceAfterApply) {
        focusLyricPosition(notePositions[startIndex + targetPositions.length] ?? null, activeLyricLine);
      }
    },
    [activeLyricLine, clearLyricDrafts, focusLyricPosition, notePositionIndexMap, notePositions, updateLyricsBatch]
  );

  const commitLyricValue = useCallback(
    (measureIndex: number, noteIndex: number, line: LyricLine, rawText: string, advanceAfterApply: boolean) => {
      const tokens = tokenizeLyricText(rawText);
      const currentPosition = { measureIndex, noteIndex };

      if (tokens.length === 0) {
        updateLyrics(measureIndex, noteIndex, '', line);
        clearLyricDrafts([currentPosition], line);
        return;
      }

      applyLyricTokens(measureIndex, noteIndex, line, tokens, advanceAfterApply);
    },
    [applyLyricTokens, clearLyricDrafts, updateLyrics]
  );

  const handleSelectNote = useCallback(
    (measureIndex: number, noteIndex: number) => {
      if (readOnly) return;

      if (isBeamMode) {
        const element = scoreDoc.measures[measureIndex]?.elements[noteIndex];

        if (!isBeamableElement(element)) {
          if (beamStartPosition) {
            cancelBeamMode();
          }
          showToast(t('无法合并：请选择八分或更短时值的音符、休止符', 'Cannot beam: select eighth notes or shorter'), { duration: 2000 });
          return;
        }

        if (!beamStartPosition) {
          startBeam(measureIndex, noteIndex);
          selectElement(measureIndex, noteIndex);
          return;
        }

        if (beamStartPosition.measureIndex !== measureIndex || noteIndex <= beamStartPosition.noteIndex) {
          cancelBeamMode();
          showToast(t('无法合并：请在同一小节内从左到右选择', 'Cannot beam: select left to right within one measure'), { duration: 2000 });
          return;
        }

        const rangeElements = scoreDoc.measures[measureIndex]?.elements.slice(beamStartPosition.noteIndex, noteIndex + 1) ?? [];
        if (rangeElements.length < 2 || !rangeElements.every(isBeamableElement)) {
          cancelBeamMode();
          showToast(t('无法合并：所选范围包含不能合并的元素', 'Cannot beam: the selection contains elements that cannot be beamed'), { duration: 2000 });
          return;
        }

        endBeam(measureIndex, noteIndex);
        selectElement(measureIndex, noteIndex);
        return;
      }

      if (isTieMode) {
        const element = scoreDoc.measures[measureIndex]?.elements[noteIndex];

        if (!element || element.type !== 'note') return;

        if (!tieStartPosition) {
          startTie(measureIndex, noteIndex);
          selectElement(measureIndex, noteIndex);
          return;
        }

        if (tieStartPosition.measureIndex !== measureIndex || noteIndex <= tieStartPosition.noteIndex) {
          startTie(measureIndex, noteIndex);
          selectElement(measureIndex, noteIndex);
          return;
        }

        endTie(measureIndex, noteIndex);
        selectElement(measureIndex, noteIndex);
        return;
      }

      if (selectedMeasureIndex === measureIndex && selectedNoteIndex === noteIndex) {
        clearSelection();
      } else {
        selectElement(measureIndex, noteIndex);
      }
    },
    [
      beamStartPosition,
      clearSelection,
      cancelBeamMode,
      endBeam,
      endTie,
      isBeamMode,
      isTieMode,
      scoreDoc.measures,
      selectElement,
      selectedMeasureIndex,
      selectedNoteIndex,
      startBeam,
      startTie,
      tieStartPosition,
      readOnly,
      t,
    ]
  );

  const handleLyricChange = useCallback((measureIndex: number, noteIndex: number, line: LyricLine, text: string) => {
    const positionKey = createLyricKey(measureIndex, noteIndex, line);

    setLyricDrafts((previous) => ({
      ...previous,
      [positionKey]: text,
    }));
  }, []);

  const handleLyricFocus = useCallback(
    (measureIndex: number, noteIndex: number, line: LyricLine) => {
      setActiveLyricLine(line);
      selectElement(measureIndex, noteIndex);
    },
    [selectElement, setActiveLyricLine]
  );

  const handleLyricBlur = useCallback(
    (measureIndex: number, noteIndex: number, line: LyricLine) => {
      const positionKey = createLyricKey(measureIndex, noteIndex, line);
      const draftValue = lyricDrafts[positionKey];

      if (draftValue === undefined) {
        return;
      }

      commitLyricValue(measureIndex, noteIndex, line, draftValue, false);
    },
    [commitLyricValue, lyricDrafts]
  );

  const handleLyricKeyDown = useCallback(
    (measureIndex: number, noteIndex: number, line: LyricLine, event: KeyboardEvent<HTMLInputElement>) => {
      event.stopPropagation();

      const positionKey = createLyricKey(measureIndex, noteIndex, line);
      const currentValue = lyricDrafts[positionKey] ?? lyricsByKey.get(positionKey) ?? '';

      if ((event.key === 'Enter' || event.key === ' ') && composingLyricKey !== positionKey) {
        event.preventDefault();
        commitLyricValue(measureIndex, noteIndex, line, currentValue, true);
        return;
      }

      if (event.key === 'Backspace' && currentValue === '') {
        event.preventDefault();
        updateLyrics(measureIndex, noteIndex, '', line);
        clearLyricDrafts([{ measureIndex, noteIndex }], line);
        focusLyricPosition(getRelativeNotePosition(measureIndex, noteIndex, -1), line);
      }
    },
    [
      clearLyricDrafts,
      commitLyricValue,
      composingLyricKey,
      focusLyricPosition,
      getRelativeNotePosition,
      lyricDrafts,
      lyricsByKey,
      updateLyrics,
    ]
  );

  const handleLyricPaste = useCallback(
    (measureIndex: number, noteIndex: number, line: LyricLine, event: ClipboardEvent<HTMLInputElement>) => {
      event.preventDefault();
      event.stopPropagation();

      const pastedText = event.clipboardData.getData('text');

      if (!pastedText.trim()) {
        return;
      }

      const pastedLines = splitPastedLyricLines(pastedText);

      if (pastedLines.length > 1) {
        applyPastedLyricLines(measureIndex, noteIndex, pastedLines.slice(0, 2), true);
        return;
      }

      commitLyricValue(measureIndex, noteIndex, line, pastedText, true);
    },
    [applyPastedLyricLines, commitLyricValue]
  );

  const handleLyricCompositionStart = useCallback((measureIndex: number, noteIndex: number, line: LyricLine) => {
    setComposingLyricKey(createLyricKey(measureIndex, noteIndex, line));
  }, []);

  const handleLyricCompositionEnd = useCallback(
    (measureIndex: number, noteIndex: number, line: LyricLine, event: CompositionEvent<HTMLInputElement>) => {
      const positionKey = createLyricKey(measureIndex, noteIndex, line);
      const composedValue = event.currentTarget.value;

      setComposingLyricKey((current) => (current === positionKey ? null : current));
      setLyricDrafts((previous) => ({
        ...previous,
        [positionKey]: composedValue,
      }));
    },
    []
  );

  const handleBackgroundClick = useCallback(
    (event: MouseEvent<HTMLDivElement>) => {
      if (event.target === event.currentTarget) {
        if (isBeamMode) {
          cancelBeamMode();
        } else if (isTieMode) {
          cancelTieMode();
        } else {
          clearSelection();
        }
      }
    },
    [cancelBeamMode, cancelTieMode, clearSelection, isBeamMode, isTieMode]
  );

  const producer = scoreDoc.producer?.trim() || DEFAULT_PRODUCER;
  const lyricist = scoreDoc.lyricist?.trim();
  const composer = scoreDoc.composer?.trim();
  const additionalInfo = scoreDoc.additionalInfo?.trim();
  const scoreScaleStyle = useMemo(() => createScoreScaleStyle(displayScale), [displayScale]);

  return (
    <div className="h-full w-full touch-pan-y overflow-y-auto overflow-x-hidden overscroll-contain bg-white">
      <div ref={exportRef} className="bg-white" style={scoreScaleStyle} data-score-exporting={isExporting}>
        <div className="border-b border-slate-200 bg-slate-50/50 px-5 py-4">
          <div className="min-w-0 text-center">
            <h1 className="mx-auto mb-1 max-w-[70%] break-words px-2 pb-0.5 text-lg font-bold leading-8 tracking-normal text-slate-800">
              {scoreDoc.title}
            </h1>
            {additionalInfo && (
              <div className="mx-auto max-w-[70%] break-words px-2 pb-0.5 text-[11px] font-medium leading-6 text-slate-500">
                {additionalInfo}
              </div>
            )}
          </div>

          <div className="mt-3 grid grid-cols-[minmax(220px,1fr)_minmax(220px,1fr)] gap-4">
            <div className="flex flex-wrap items-start gap-x-3 gap-y-1 text-left text-[11px] leading-5 text-slate-500">
              <span>
                {t(hasTonalityHints ? '起始调号:' : '调号:', hasTonalityHints ? 'Start key:' : 'Key:')}{' '}
                <span className="font-medium text-slate-700">{formatKeySignatureLabel(scoreDoc.settings.keySignature)}</span>
              </span>
              <span>
                {t('拍号:', 'Time:')} <span className="font-medium text-slate-700">{scoreDoc.settings.timeSignature}</span>
              </span>
              {scoreDoc.settings.showTempo !== false && (
                <span>
                  {t('速度:', 'Tempo:')} <span className="font-medium text-slate-700">♩ {scoreDoc.settings.tempo}</span>
                </span>
              )}
              <span className="flex w-full flex-wrap items-center gap-x-2 gap-y-0.5 font-medium text-slate-700">
                {!hasAdvancedScoreTonality && (
                  !readOnly && !isExporting && onRequestTonalityEditor ? (
                    <button
                      type="button"
                      onClick={() => onRequestTonalityEditor('initial')}
                      className="-mx-1 inline-flex items-center rounded px-1 py-0.5 text-left underline decoration-slate-300 decoration-dotted underline-offset-2 transition-colors hover:bg-sky-50 hover:text-sky-700"
                      title={t('修改起始调号与指法', 'Edit the starting key and fingering')}
                    >
                      {t(
                        `${getInstrumentLabel(scoreDoc.settings.instrumentType)}${formatFingeringSystemLabel(initialFingeringKey)}调指法`,
                        `${scoreDoc.settings.instrumentType === '6-hole' ? '6-hole' : '12-hole'} ocarina fingering · ${initialFingeringKey}`
                      )}
                    </button>
                  ) : (
                    <span>
                      {t(
                      `${getInstrumentLabel(scoreDoc.settings.instrumentType)}${formatFingeringSystemLabel(initialFingeringKey)}调指法`,
                        `${scoreDoc.settings.instrumentType === '6-hole' ? '6-hole' : '12-hole'} ocarina fingering · ${initialFingeringKey}`
                      )}
                    </span>
                  )
                )}
                {!readOnly && !isExporting && onAddTonalitySwitch && (
                  <button
                    type="button"
                    onClick={onAddTonalitySwitch}
                    className="inline-flex items-center rounded-md border border-sky-300 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-800 transition-colors hover:border-sky-400 hover:bg-sky-100 2xl:hidden"
                    title={t('在选中音之后插入切换；未选中时加在谱尾', 'Insert a switch after the selected note; appended at the end if none is selected')}
                  >
                    {t('＋ 切换调号', '＋ Switch key')}
                  </button>
                )}
              </span>
              {playbackSectionLabels.length > 0 && (
                <div className="mt-0.5 flex w-full flex-wrap items-center gap-1 text-slate-500">
                  <span className="mr-0.5">{t('演奏顺序:', 'Play order:')}</span>
                  {playbackSectionLabels.map((label, index) => (
                    <span key={`${label}-${index}`} className="inline-flex items-center gap-1">
                      {index > 0 && <span className="text-slate-300">→</span>}
                      <span className="inline-flex min-w-5 items-center justify-center rounded-[2px] border border-slate-400 bg-white px-1 font-serif text-[9px] font-semibold leading-4 text-slate-700">
                        <span className="relative" style={isExporting ? { top: '-0.5em' } : undefined}>
                          {label}
                        </span>
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="text-right text-[11px] leading-5 text-slate-500">
              <div>
                {t('制谱:', 'Transcribed by:')} <span className="font-medium text-slate-700">{producer}</span>
              </div>
              {lyricist && (
                <div>
                  {t('作词:', 'Lyrics:')} <span className="font-medium text-slate-700">{lyricist}</span>
                </div>
              )}
              {composer && (
                <div>
                  {t('作曲:', 'Music:')} <span className="font-medium text-slate-700">{composer}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="w-full px-4 pb-3 pt-2" onClick={handleBackgroundClick}>
          <div className="w-full space-y-1.5">
            {scoreDoc.measures.map((measure, measureIndex) => {
              const isSelected = !readOnly && !isExporting && selectedMeasureIndex === measureIndex;
              const showSecondLyricLine =
                secondLyricMeasureIndexes.has(measureIndex) ||
                (!readOnly && !isExporting && activeLyricLine === 2 && selectedMeasureIndex === measureIndex);
              const durationSlotLineCount = getMeasureDurationLineCount(measure);
              const showTieRow =
                tieMeasureIndexes.has(measureIndex) ||
                (!isExporting &&
                  isTieMode &&
                  (tieStartPosition?.measureIndex === measureIndex || selectedMeasureIndex === measureIndex));

              return (
                <div
                  key={measure.id}
                  className={cn('w-full border-b border-slate-300 pb-1.5', isSelected && 'bg-amber-50/30')}
                >
                  <MeasureComponent
                    measure={measure}
                    sections={sectionsByMeasureId.get(measure.id) ?? []}
                    measureIndex={measureIndex}
                    selectedNoteIndex={isSelected ? selectedNoteIndex : null}
                    playingNoteIndex={
                      playingPosition?.measureIndex === measureIndex
                        ? playingPosition.noteIndex
                        : null
                    }
                    onNotePreview={
                      onNotePreview
                        ? (noteIndex) => onNotePreview(measureIndex, noteIndex)
                        : undefined
                    }
                    instrumentType={scoreDoc.settings.instrumentType}
                    tonalityByElementId={tonalityByElementId}
                    tonalityHintsByElementId={tonalityHintsByElementId}
                    tonalityEndHintsByMeasureId={tonalityEndHintsByMeasureId}
                    initialFingeringKey={initialFingeringKey}
                    onRequestTonalityEditor={onRequestTonalityEditor}
                    showFingering={showFingering}
                    showLyrics={showLyrics}
                    showSecondLyricLine={showSecondLyricLine}
                    durationSlotLineCount={durationSlotLineCount}
                    beams={scoreDoc.beams || []}
                    ties={scoreDoc.ties || []}
                    tupletGroups={scoreDoc.tupletGroups ?? []}
                    onRemoveTupletGroup={removeTupletGroup}
                    beamStartPosition={isExporting || readOnly ? null : beamStartPosition}
                    tieStartPosition={isExporting || readOnly ? null : tieStartPosition}
                    isBeamMode={!readOnly && !isExporting && isBeamMode}
                    isTieMode={!readOnly && !isExporting && isTieMode}
                    isInsertMode={!readOnly && !isExporting && isInsertMode}
                    isExporting={isExporting}
                    showTieRow={showTieRow}
                    lyricsDisabled={readOnly || isBeamMode || isTieMode}
                    lyricsByKey={lyricsByKey}
                    expressionsByKey={expressionsByKey}
                    showOrnamentRow={showOrnamentRow}
                    showExpressionRow={showExpressionRow}
                    readOnly={readOnly}
                    lyricDrafts={lyricDrafts}
                    activeLyricKey={activeLyricKey}
                    registerLyricInput={registerLyricInput}
                    onSelectNote={(noteIndex) => handleSelectNote(measureIndex, noteIndex)}
                    onLyricChange={handleLyricChange}
                    onLyricFocus={handleLyricFocus}
                    onLyricBlur={handleLyricBlur}
                    onLyricKeyDown={handleLyricKeyDown}
                    onLyricPaste={handleLyricPaste}
                    onLyricCompositionStart={handleLyricCompositionStart}
                    onLyricCompositionEnd={handleLyricCompositionEnd}
                  />
                </div>
              );
            })}
          </div>
          {tonalityHints.length > 0 && (
            <div className="mt-1.5 space-y-0.5 border-t border-slate-200 pt-1.5 text-[11px] leading-4 text-slate-500">
              {tonalityHints.map((hint) => {
                const hintTarget = hint.kind === 'initial' ? 'initial' : hint.changeId;
                const canEditHint = !readOnly && !isExporting && Boolean(onRequestTonalityEditor && hintTarget);
                const hintLabel = t(
                  `${formatTonalityHintBadge(hint.index)} ${formatKeySignatureLabel(hint.keySignature)} · ${formatFingeringSystemLabel(hint.fingeringKey)}调指法`,
                  `${formatTonalityHintBadge(hint.index)} ${formatKeySignatureLabel(hint.keySignature)} · ${hint.fingeringKey} fingering`
                );
                return canEditHint ? (
                  <button
                    key={`tonality-footnote-${hint.id}`}
                    type="button"
                    onClick={() => onRequestTonalityEditor?.(hintTarget)}
                    className="-mx-1 block rounded px-1 text-left underline decoration-slate-300 decoration-dotted underline-offset-2 transition-colors hover:bg-sky-50 hover:text-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
                    title={t('点击修改这处调性提示', 'Click to edit this tonality hint')}
                  >
                    {hintLabel}
                  </button>
                ) : (
                  <div key={`tonality-footnote-${hint.id}`}>{hintLabel}</div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {!isExporting && !readOnly && (
        <button
          type="button"
          onClick={addMeasure}
          className="mx-4 mb-3 mt-2 flex w-[calc(100%-2rem)] items-center justify-center gap-2 rounded-lg border-2 border-dashed border-slate-300 py-1.5 text-sm font-medium text-slate-400 transition-all hover:border-indigo-400 hover:text-indigo-600"
        >
          <PlusIcon className="h-4 w-4" />
          {t('添加小节', 'Add measure')}
        </button>
      )}
    </div>
  );
}
