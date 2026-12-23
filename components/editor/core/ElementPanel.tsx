'use client';

import { memo, useCallback, useState, type ReactNode } from 'react';
import { EyeIcon, EyeOffIcon, Mic2Icon, MusicIcon, Trash2Icon } from '@/components/ui/icons';
import { JianpuNote } from '@/components/jianpu-note';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { useScoreStore } from '../hooks/useScoreStore';
import { formatFingeringSystemLabel, getAvailableNoteRange, getInstrumentLabel } from '../lib/constants';
import { BARLINE_SHORTCUTS, DURATION_SHORTCUTS, EDITOR_SHORTCUT_LABELS } from '../lib/keyboardShortcuts';
import { formatKeySignatureLabel, resolveTonalityAtSelection } from '@/lib/editor/tonality';
import { formatNoteValue } from '@/lib/editor/note-values';
import { getExpectedMeasureBeats } from '@/lib/editor/rhythm';
import { findTupletGroupAtPosition, getTupletMeasureBeats } from '@/lib/editor/tuplets';
import { showToast } from '@/lib/toast';
import type { BarlineType, Duration, DynamicMark, NoteValue, OrnamentMark } from '@/lib/editor/types';
import { SectionStructurePanel } from './SectionStructurePanel';
import { useEditorLocale, useEditorT } from '../i18n/editor-locale';

interface HelpContent {
  title: string;
  meaning: string;
  usage: string;
  preview?: ReactNode;
  summary: string;
  shortcut?: string;
}

type PanelDuration = Extract<Duration, '1/4' | '1/8' | '1/16' | '1/32'>;

function SegmentedHelpText({ text, className }: { text: string; className?: string }) {
  const segments = text.match(/[^，。；：、,.!?！？]+[，。；：、,.!?！？]?/g) ?? [text];

  return (
    <span className={className}>
      {segments.map((segment, index) => (
        <span key={`${segment}-${index}`} className="inline-block whitespace-nowrap align-baseline">
          {segment}
        </span>
      ))}
    </span>
  );
}

const NoteButton = memo(function NoteButton({
  degree,
  octave,
  onClick,
  disabled = false,
}: {
  degree: string;
  octave: 'low' | 'basic' | 'high';
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex h-11 items-center justify-center rounded-md border text-sm font-semibold transition-all lg:h-9',
        'border-slate-200 bg-white text-slate-700',
        'hover:border-indigo-400 hover:text-indigo-600 hover:shadow-sm',
        'active:scale-95 active:bg-indigo-50',
        disabled && 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400 opacity-40'
      )}
    >
      <JianpuNote degree={degree} octave={octave} />
    </button>
  );
});

function HelpTooltip({ help, children }: { help?: HelpContent; children: ReactNode }) {
  if (!help) {
    return <>{children}</>;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent
        side="right"
        sideOffset={8}
        className="w-[380px] max-w-[calc(100vw-2rem)] rounded-md border border-slate-200 bg-white p-3 text-slate-700 shadow-lg"
      >
        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-900">{help.title}</div>
          <div className="space-y-1.5 text-[11px] leading-relaxed text-slate-600">
            <div className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-2">
              <span className="font-medium text-slate-400">说明</span>
              <SegmentedHelpText text={help.meaning} />
            </div>
            <div className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-2 rounded-md bg-slate-50 py-1.5">
              <span className="pl-2 font-medium text-slate-400">用法</span>
              <SegmentedHelpText text={help.usage} className="pr-2" />
            </div>
            {help.shortcut && (
              <div className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-2">
                <span className="font-medium text-slate-400">快捷</span>
                <kbd className="inline-flex w-fit rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                  {help.shortcut}
                </kbd>
              </div>
            )}
          </div>
          {help.preview && (
            <div className="flex min-h-9 items-center justify-center rounded-md border border-slate-200 bg-white px-2 py-1">
              {help.preview}
            </div>
          )}
        </div>
      </TooltipContent>
    </Tooltip>
  );
}

const ActionButton = memo(function ActionButton({
  onClick,
  children,
  active = false,
  disabled = false,
  help,
  showInlineHelp = false,
  className,
}: {
  onClick: () => void;
  children: ReactNode;
  active?: boolean;
  disabled?: boolean;
  help?: HelpContent;
  showInlineHelp?: boolean;
  className?: string;
}) {
  const locale = useEditorLocale();
  // 英文界面的帮助文案暂时还没翻译，直接不显示，避免英文界面里冒出中文提示。
  const effectiveHelp = locale === 'zh' ? help : undefined;
  const button = (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'min-h-11 w-full rounded-md border px-2.5 py-2 text-xs font-medium transition-all lg:min-h-0',
        'hover:shadow-sm active:scale-95',
        active
          ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
          : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-400 hover:text-indigo-600',
        disabled && 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400 opacity-50',
        className
      )}
    >
      {children}
    </button>
  );

  return (
    <div className="min-w-0">
      <HelpTooltip help={effectiveHelp}>
        <span
          className="block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          tabIndex={disabled ? 0 : undefined}
          aria-disabled={disabled || undefined}
        >
          {button}
        </span>
      </HelpTooltip>
      {showInlineHelp && effectiveHelp && (
        <div className="mt-1 rounded-md bg-slate-100 px-2 py-1 text-[10px] leading-snug text-slate-600">
          {effectiveHelp.summary}
          {effectiveHelp.shortcut && <span className="ml-1 font-mono text-slate-500">({effectiveHelp.shortcut})</span>}
        </div>
      )}
    </div>
  );
});

function DurationPreview({ lines, symbol = '5' }: { lines: number; symbol?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-0.5 text-slate-900">
      <span className="text-lg font-bold leading-none">{symbol}</span>
      <span className="flex h-4 flex-col items-center gap-[3px]">
        {[1, 2, 3].map((level) => (
          <span
            key={level}
            className={cn('block h-0 w-7 border-t-2', level <= lines ? 'border-slate-900' : 'border-transparent')}
          />
        ))}
      </span>
    </div>
  );
}

function TextPreview({ children }: { children: ReactNode }) {
  return <div className="text-lg font-bold leading-none text-slate-900">{children}</div>;
}

function FinalBarlinePreview() {
  return (
    <div className="flex h-7 items-center justify-center">
      <span className="flex h-6 items-stretch justify-center gap-1">
        <span className="block w-px bg-slate-800" />
        <span className="block w-[3px] bg-slate-800" />
      </span>
    </div>
  );
}

function BeamPreview() {
  return (
    <div className="flex items-end gap-2 text-slate-900">
      <div className="flex flex-col items-center gap-0.5">
        <span className="text-lg font-bold leading-none">2</span>
        <span className="block h-0 w-8 border-t-2 border-slate-900" />
      </div>
      <div className="flex flex-col items-center gap-0.5">
        <span className="text-lg font-bold leading-none">3</span>
        <span className="block h-0 w-8 border-t-2 border-slate-900" />
      </div>
    </div>
  );
}

function MordentPreview({ direction }: { direction: 'upper' | 'lower' }) {
  return (
    <div className="flex flex-col items-center gap-1 text-slate-900">
      <svg aria-hidden="true" className="h-4 w-9" viewBox="0 0 42 18">
        <path
          d="M2 10 C5 3 8 3 11 10 C14 17 17 17 20 10 C23 3 26 3 29 10 C32 17 35 17 40 8"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2.3"
        />
        {direction === 'lower' && (
          <path d="M21 2.5 L21 15.5" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" />
        )}
      </svg>
      <span className="text-sm font-bold leading-none">5</span>
    </div>
  );
}

function BreathPreview() {
  return (
    <div className="flex flex-col items-center gap-1 text-slate-900">
      <svg aria-hidden="true" className="h-4 w-5" viewBox="0 0 20 16">
        <path
          d="M6 2.5 L10 13.5 L14 2.5"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2.2"
        />
      </svg>
      <span className="text-sm font-bold leading-none">5</span>
    </div>
  );
}

const HIGH_NOTES: { value: NoteValue; degree: string }[] = [
  { value: '1', degree: '1' },
  { value: '2', degree: '2' },
  { value: '3', degree: '3' },
  { value: '4', degree: '4' },
  { value: '5', degree: '5' },
  { value: '6', degree: '6' },
  { value: '7', degree: '7' },
];

const LOW_NOTES: { value: NoteValue; degree: string }[] = [
  { value: '1', degree: '1' },
  { value: '2', degree: '2' },
  { value: '3', degree: '3' },
  { value: '4', degree: '4' },
  { value: '5', degree: '5' },
  { value: '6', degree: '6' },
  { value: '7', degree: '7' },
];

const DURATION_OPTIONS: { value: PanelDuration; zh: string; en: string }[] = [
  { value: '1/4', zh: '（1/4）四分音符', en: '(1/4) Quarter note' },
  { value: '1/8', zh: '（1/8）八分音符', en: '(1/8) Eighth note' },
  { value: '1/16', zh: '（1/16）十六分音符', en: '(1/16) Sixteenth note' },
  { value: '1/32', zh: '（1/32）三十二分音符', en: '(1/32) Thirty-second note' },
];

const REST_OPTIONS: { value: Duration; zh: string; en: string }[] = [
  { value: '1', zh: '全休止符', en: 'Whole rest' },
  { value: '1/2', zh: '二分休止', en: 'Half rest' },
  { value: '1/4', zh: '四分休止', en: 'Quarter rest' },
  { value: '1/8', zh: '八分休止', en: 'Eighth rest' },
  { value: '1/16', zh: '十六分休止', en: 'Sixteenth rest' },
  { value: '1/32', zh: '三十二分休止', en: 'Thirty-second rest' },
];

const BARLINE_OPTIONS: { value: BarlineType; zh: string; en: string }[] = [
  { value: 'single', zh: '小节线', en: 'Barline' },
  { value: 'double', zh: '双线', en: 'Double barline' },
  { value: 'final', zh: '终止线', en: 'Final barline' },
  { value: 'repeat-start', zh: '反复起', en: 'Repeat start' },
  { value: 'repeat-end', zh: '反复止', en: 'Repeat end' },
];

const DYNAMIC_OPTIONS: DynamicMark[] = ['p', 'mp', 'mf', 'f'];

const ORNAMENT_OPTIONS: { value: OrnamentMark; zh: string; en: string; direction: 'upper' | 'lower' }[] = [
  { value: 'upper-mordent', zh: '上波音', en: 'Upper mordent', direction: 'upper' },
  { value: 'lower-mordent', zh: '下波音', en: 'Lower mordent', direction: 'lower' },
];

const DURATION_HELP: Record<PanelDuration, HelpContent> = {
  '1/4': {
    title: '四分音符',
    meaning: '默认时值，不在数字下方添加短横线。',
    usage: '先点击一个数字音符，再点 1/4，可移除该音符下方的时值短横线。',
    preview: <DurationPreview lines={0} />,
    summary: '恢复为默认时值。',
    shortcut: DURATION_SHORTCUTS['1/4'],
  },
  '1/8': {
    title: '八分音符',
    meaning: '数字下方一条短横线，表示时值比四分音符短一半。',
    usage: '先选中数字音符，再点 1/8，会在数字下方添加一条短横线。',
    preview: <DurationPreview lines={1} />,
    summary: '给音符加一条短横线。',
    shortcut: DURATION_SHORTCUTS['1/8'],
  },
  '1/16': {
    title: '十六分音符',
    meaning: '数字下方两条短横线，表示更短的时值。',
    usage: '先选中数字音符，再点 1/16，会在数字下方添加两条短横线。',
    preview: <DurationPreview lines={2} />,
    summary: '给音符加两条短横线。',
    shortcut: DURATION_SHORTCUTS['1/16'],
  },
  '1/32': {
    title: '三十二分音符',
    meaning: '数字下方三条短横线，表示当前面板中最短的音符时值。',
    usage: '先选中数字音符，再点 1/32，会在数字下方添加三条短横线。',
    preview: <DurationPreview lines={3} />,
    summary: '给音符加三条短横线。',
    shortcut: DURATION_SHORTCUTS['1/32'],
  },
};

const REST_HELP: Record<Duration, HelpContent> = {
  '1': {
    title: '全休止符',
    meaning: '表示整小节或较长时间不发声。',
    usage: '点击后在当前乐谱末尾插入一组四分休止符，用于表示完整休止。',
    preview: <TextPreview>0 0 0 0</TextPreview>,
    summary: '插入一组完整休止。',
  },
  '1/2': {
    title: '二分休止',
    meaning: '表示休止两拍。',
    usage: '点击后插入两个四分休止符，适合表示二分长度的停顿。',
    preview: <TextPreview>0 0</TextPreview>,
    summary: '插入两拍休止。',
  },
  '1/4': {
    title: '四分休止',
    meaning: '表示休止一拍。',
    usage: '点击后插入一个休止符 0。',
    preview: <TextPreview>0</TextPreview>,
    summary: '插入一拍休止。',
  },
  '1/8': {
    title: '八分休止',
    meaning: '表示较短的半拍休止。',
    usage: '点击后插入一个八分休止符。',
    preview: <DurationPreview lines={1} symbol="0" />,
    summary: '插入半拍休止。',
  },
  '1/16': {
    title: '十六分休止',
    meaning: '表示比八分休止更短的停顿。',
    usage: '点击后插入一个十六分休止符，会在 0 下方显示两条短横线。',
    preview: <DurationPreview lines={2} symbol="0" />,
    summary: '插入十六分休止。',
  },
  '1/32': {
    title: '三十二分休止',
    meaning: '表示当前面板中最短的休止时值。',
    usage: '点击后插入一个三十二分休止符，会在 0 下方显示三条短横线。',
    preview: <DurationPreview lines={3} symbol="0" />,
    summary: '插入三十二分休止。',
  },
};

const MODIFIER_HELP = {
  replaceMode: {
    title: '替换模式',
    meaning: '选中音符后点击数字，会改写当前选中位置。',
    usage: '适合修正写错的音符；未选中时继续添加到乐谱末尾。',
    summary: '点击音符会替换选中位置。',
  },
  insertMode: {
    title: '插入模式',
    meaning: '选中一个元素后，点击数字或休止符会插入到它后方。',
    usage: '适合补漏音：先选中漏音前一个位置，再点要补的音符；新音符会保持选中，方便连续插入。',
    summary: '点击音符会插入到选中元素后方。',
  },
  dot: {
    title: '附点',
    meaning: '写在数字右下角，表示音符时值延长一半。',
    usage: '先选中一个数字音符或休止符 0，再点附点；再次点击可取消。',
    preview: <TextPreview>5·</TextPreview>,
    summary: '让选中音符延长一半。',
    shortcut: EDITOR_SHORTCUT_LABELS.augmentationDot,
  },
  extension: {
    title: '延长线',
    meaning: '用横线表示前一个音继续延长。',
    usage: '选中元素后点击，会在其后方插入延长线；未选中时插入到乐谱末尾。',
    preview: <TextPreview>5 -</TextPreview>,
    summary: '在音符后延长发声。',
    shortcut: EDITOR_SHORTCUT_LABELS.extension,
  },
  tie: {
    title: '连音线',
    meaning: '连接相邻或相近音符，表示连贯演奏。',
    usage: '点连音线后，依次点击同一小节内从左到右的两个音符。',
    preview: <TextPreview>1 ︵ 2</TextPreview>,
    summary: '点击两个音符生成连线。',
    shortcut: EDITOR_SHORTCUT_LABELS.tieMode,
  },
  beam: {
    title: '合并时值线',
    meaning: '把相邻短时值音符下方同一水平线连接起来。',
    usage: '先点击合并时值线，再依次点起始音符和结束音符；选完后会立即合并。',
    preview: <BeamPreview />,
    summary: '连接相邻音符的短横线。',
    shortcut: EDITOR_SHORTCUT_LABELS.beamMode,
  },
  tuplet: {
    title: '三连音',
    meaning: '把三个相邻的音符或休止符按 3:2 压缩到通常两个同级音符的时值。',
    usage: '选中同一小节内连续三个音符/休止符的第一个，再点三连音；对已在三连音内的音再点一次可移除。',
    preview: <TextPreview>三连音 3</TextPreview>,
    summary: '设置或移除三连音，播放时值时自动按 3:2 计算。',
  },
};

const BARLINE_HELP: Record<BarlineType, HelpContent> = {
  single: {
    title: '小节线',
    meaning: '分隔乐谱中的小节。',
    usage: '点击后在选中元素后方插入；未选中时插入到乐谱末尾。',
    preview: <TextPreview>|</TextPreview>,
    summary: '分隔小节。',
    shortcut: BARLINE_SHORTCUTS.single,
  },
  double: {
    title: '双线',
    meaning: '常用于段落或乐句结束。',
    usage: '点击后插入双小节线。',
    preview: <TextPreview>||</TextPreview>,
    summary: '标记段落结束。',
    shortcut: BARLINE_SHORTCUTS.double,
  },
  final: {
    title: '终止线',
    meaning: '表示整首曲子或大段落结束。',
    usage: '点击后插入左细右粗的终止线。',
    preview: <FinalBarlinePreview />,
    summary: '标记乐曲结束。',
    shortcut: BARLINE_SHORTCUTS.final,
  },
  'repeat-start': {
    title: '反复起',
    meaning: '表示反复演奏的起点。',
    usage: '和反复止配合使用，标记需要重复演奏的范围。',
    preview: <TextPreview>||:</TextPreview>,
    summary: '标记重复开始。',
    shortcut: BARLINE_SHORTCUTS['repeat-start'],
  },
  'repeat-end': {
    title: '反复止',
    meaning: '表示反复演奏的终点。',
    usage: '演奏到这里时回到反复起位置再演奏一遍。',
    preview: <TextPreview>:||</TextPreview>,
    summary: '标记重复结束。',
    shortcut: BARLINE_SHORTCUTS['repeat-end'],
  },
};

const DYNAMIC_HELP: Record<DynamicMark, HelpContent> = {
  p: {
    title: 'p 弱',
    meaning: 'p 是 piano，表示弱奏。',
    usage: '先选中音符，再点 p；再次点同一个力度可取消。',
    preview: <TextPreview>p = 弱</TextPreview>,
    summary: '标记弱奏。',
  },
  mp: {
    title: 'mp 中弱',
    meaning: 'mp 是 mezzo piano，表示中弱。',
    usage: '先选中音符，再点 mp；同一音符只保留一个力度记号。',
    preview: <TextPreview>mp = 中弱</TextPreview>,
    summary: '标记中弱。',
  },
  mf: {
    title: 'mf 中强',
    meaning: 'mf 是 mezzo forte，表示中强。',
    usage: '先选中音符，再点 mf；会显示在音符下方。',
    preview: <TextPreview>mf = 中强</TextPreview>,
    summary: '标记中强。',
  },
  f: {
    title: 'f 强',
    meaning: 'f 是 forte，表示强奏。',
    usage: '先选中音符，再点 f；再次点同一个力度可取消。',
    preview: <TextPreview>f = 强</TextPreview>,
    summary: '标记强奏。',
  },
};

const BREATH_HELP: HelpContent = {
  title: '换气记号',
  meaning: '提示歌唱或管乐在此处快速换气，其他乐器可理解为极短停顿。',
  usage: '先选中音符、休止符 0 或延长线，再点换气；再次点击可取消。记号显示在元素上方。',
  preview: <BreathPreview />,
  summary: '在选中元素上方添加换气提示。',
};

const ORNAMENT_HELP: Record<OrnamentMark, HelpContent> = {
  'upper-mordent': {
    title: '上波音',
    meaning: '主音快速到上方相邻音，再回到主音的装饰音。',
    usage: '先选中音符，再点上波音；同一音符只保留一个波音方向。',
    preview: <MordentPreview direction="upper" />,
    summary: '添加向上相邻音的快速装饰。',
  },
  'lower-mordent': {
    title: '下波音',
    meaning: '主音快速到下方相邻音，再回到主音的装饰音。',
    usage: '先选中音符，再点下波音；同一音符只保留一个波音方向。',
    preview: <MordentPreview direction="lower" />,
    summary: '添加向下相邻音的快速装饰。',
  },
};

const UTILITY_HELP = {
  fingering: {
    title: '指法图显示',
    meaning: '控制乐谱上方的陶笛指法图片是否显示。',
    usage: '隐藏后，指法图区域会收起，乐谱更紧凑；再次点击可恢复。',
    preview: <TextPreview>图 / 谱</TextPreview>,
    summary: '显示或收起指法图。',
  },
  lyrics: {
    title: '歌词显示',
    meaning: '控制数字音符下方的歌词输入区域是否显示。',
    usage: '开启后可点击音符下方输入歌词；每个音符可输入一个汉字或英文单词。',
    preview: <TextPreview>5 春</TextPreview>,
    summary: '显示或隐藏歌词输入。',
  },
  clearLyrics: {
    title: '清空歌词',
    meaning: '删除当前乐谱中的所有歌词。',
    usage: '点击垃圾桶按钮会清空歌词内容，但不会删除音符。',
    preview: <TextPreview>春 → 空</TextPreview>,
    summary: '删除全部歌词。',
  },
  secondLyrics: {
    title: '第二行歌词',
    meaning: '为反复段落显示第二排歌词输入格。',
    usage: '点击后会显示歌词并展开第二行；适合同一音符需要上下两排歌词的乐谱。',
    preview: <TextPreview>春 / 花</TextPreview>,
    summary: '展开并编辑第二行歌词。',
  },
};

export const ElementPanel = memo(function ElementPanel() {
  const [showHelp, setShowHelp] = useState(false);
  const locale = useEditorLocale();
  const t = useEditorT();
  const addNote = useScoreStore((state) => state.addNote);
  const addRest = useScoreStore((state) => state.addRest);
  const addExtension = useScoreStore((state) => state.addExtension);
  const addBarline = useScoreStore((state) => state.addBarline);
  const updateNoteDuration = useScoreStore((state) => state.updateNoteDuration);
  const toggleAugmentationDot = useScoreStore((state) => state.toggleAugmentationDot);
  const toggleInsertMode = useScoreStore((state) => state.toggleInsertMode);
  const toggleTieMode = useScoreStore((state) => state.toggleTieMode);
  const toggleBeamMode = useScoreStore((state) => state.toggleBeamMode);
  const cancelBeamMode = useScoreStore((state) => state.cancelBeamMode);
  const clearAllLyrics = useScoreStore((state) => state.clearAllLyrics);
  const activeLyricLine = useScoreStore((state) => state.activeLyricLine);
  const setActiveLyricLine = useScoreStore((state) => state.setActiveLyricLine);
  const clearSelection = useScoreStore((state) => state.clearSelection);
  const toggleExpression = useScoreStore((state) => state.toggleExpression);
  const toggleBreathMark = useScoreStore((state) => state.toggleBreathMark);
  const toggleOrnamentMark = useScoreStore((state) => state.toggleOrnamentMark);
  const isTieMode = useScoreStore((state) => state.isTieMode);
  const isInsertMode = useScoreStore((state) => state.isInsertMode);
  const isBeamMode = useScoreStore((state) => state.isBeamMode);
  const toggleTupletAtSelection = useScoreStore((state) => state.toggleTupletAtSelection);
  const selectedMeasureIndex = useScoreStore((state) => state.selectedMeasureIndex);
  const selectedNoteIndex = useScoreStore((state) => state.selectedNoteIndex);
  const document = useScoreStore((state) => state.document);
  const selectedElement = useScoreStore((state) => {
    if (state.selectedMeasureIndex === null || state.selectedNoteIndex === null) {
      return null;
    }

    return state.document.measures[state.selectedMeasureIndex]?.elements[state.selectedNoteIndex] ?? null;
  });
  const settings = useScoreStore((state) => state.document.settings);
  const updateSettings = useScoreStore((state) => state.updateSettings);

  const activeTonality = resolveTonalityAtSelection(document, selectedMeasureIndex, selectedNoteIndex);
  const availableNotes = getAvailableNoteRange(settings.instrumentType, activeTonality.fingeringKey);
  const basicNotes = availableNotes.basic.map((value) => ({
    value: value as NoteValue,
    degree: formatNoteValue(value),
  }));
  const hasSelection = selectedMeasureIndex !== null && selectedNoteIndex !== null;
  const canToggleBreathMark = selectedElement?.type === 'note' || selectedElement?.type === 'rest' || selectedElement?.type === 'extension';
  const selectedDuration =
    selectedElement && (selectedElement.type === 'note' || selectedElement.type === 'rest')
      ? selectedElement.duration
      : null;
  const hasAugmentationDot =
    selectedElement?.type === 'note' || selectedElement?.type === 'rest'
      ? !!selectedElement.hasAugmentationDot
      : false;
  const selectedExpressions =
    selectedMeasureIndex !== null && selectedNoteIndex !== null
      ? document.expressions?.filter(
          (expression) =>
            expression.measureIndex === selectedMeasureIndex &&
            expression.noteIndex === selectedNoteIndex
        ) ?? []
      : [];
  const selectedExpression = selectedExpressions.find((expression) => expression.type === 'dynamic')?.value ?? null;
  const hasBreathMark = selectedExpressions.some((expression) => expression.type === 'breath');
  const selectedOrnamentMark = selectedExpressions.find((expression) => expression.type === 'ornament')?.value ?? null;
  const selectedTupletGroup =
    selectedMeasureIndex !== null && selectedNoteIndex !== null
      ? findTupletGroupAtPosition(document.tupletGroups, selectedMeasureIndex, selectedNoteIndex)
      : null;
  const selectedMeasureHasSecondLyricLine =
    selectedMeasureIndex !== null &&
    document.lyrics.some(
      (lyric) => lyric.measureIndex === selectedMeasureIndex && (lyric.line ?? 1) === 2 && lyric.text.trim()
    );

  const handleHighNoteClick = useCallback(
    (noteValue: NoteValue) => {
      addNote(noteValue, '1/4', { hasHighDot: true });
      if (hasSelection && !isInsertMode) {
        clearSelection();
      }
    },
    [addNote, clearSelection, hasSelection, isInsertMode]
  );

  const handleBasicNoteClick = useCallback(
    (noteValue: NoteValue) => {
      addNote(noteValue, '1/4');
      if (hasSelection && !isInsertMode) {
        clearSelection();
      }
    },
    [addNote, clearSelection, hasSelection, isInsertMode]
  );

  const handleLowNoteClick = useCallback(
    (noteValue: NoteValue) => {
      addNote(noteValue, '1/4', { hasLowDot: true });
      if (hasSelection && !isInsertMode) {
        clearSelection();
      }
    },
    [addNote, clearSelection, hasSelection, isInsertMode]
  );

  const handleRestClick = useCallback(
    (duration: Duration) => {
      addRest(duration);
      if (hasSelection && !isInsertMode) {
        clearSelection();
      }
    },
    [addRest, clearSelection, hasSelection, isInsertMode]
  );

  const handleReplaceModeClick = useCallback(() => {
    if (isInsertMode) {
      toggleInsertMode();
    }
  }, [isInsertMode, toggleInsertMode]);

  const handleInsertModeClick = useCallback(() => {
    if (!isInsertMode) {
      toggleInsertMode();
    }
  }, [isInsertMode, toggleInsertMode]);

  const toggleFingering = useCallback(() => {
    updateSettings({ showFingering: !settings.showFingering });
  }, [settings.showFingering, updateSettings]);

  const toggleLyrics = useCallback(() => {
    updateSettings({ showLyrics: !settings.showLyrics });
  }, [settings.showLyrics, updateSettings]);

  const activateSecondLyricLine = useCallback(() => {
    setActiveLyricLine(2);
    if (!settings.showLyrics) {
      updateSettings({ showLyrics: true });
    }
  }, [setActiveLyricLine, settings.showLyrics, updateSettings]);

  const handleBeamAction = useCallback(() => {
    if (!isBeamMode) {
      toggleBeamMode();
      return;
    }

    cancelBeamMode();
  }, [
    cancelBeamMode,
    isBeamMode,
    toggleBeamMode,
  ]);

  const handleTupletAction = useCallback(() => {
    const outcome = toggleTupletAtSelection();

    if (outcome === 'added') {
      const state = useScoreStore.getState();
      const measureIndex = state.selectedMeasureIndex;
      const measure = measureIndex !== null ? state.document.measures[measureIndex] : null;
      if (measure && measureIndex !== null) {
        const totalBeats = getTupletMeasureBeats(measure, state.document.tupletGroups, measureIndex);
        const expectedBeats = getExpectedMeasureBeats(state.document.settings.timeSignature);
        const roundedTotal = Math.round(totalBeats * 100) / 100;
        const beatsMessage =
          expectedBeats !== null && Math.abs(totalBeats - expectedBeats) > 0.0001
            ? t(
                `当前小节共 ${roundedTotal} 拍，与 ${state.document.settings.timeSignature} 的 ${expectedBeats} 拍不一致`,
                `This measure is ${roundedTotal} beats; ${state.document.settings.timeSignature} expects ${expectedBeats}`
              )
            : t(
                `当前小节共 ${roundedTotal} 拍，符合 ${state.document.settings.timeSignature}`,
                `This measure is ${roundedTotal} beats, matching ${state.document.settings.timeSignature}`
              );
        showToast(t(`已设置三连音：${beatsMessage}`, `Triplet set: ${beatsMessage}`));
      }
      return;
    }

    if (outcome === 'removed') {
      showToast(t('已移除三连音，恢复原时值', 'Triplet removed; original durations restored'));
      return;
    }

    showToast(
      t(
        '请选中同一小节连续三个音符/休止符的第一个，再点三连音',
        'Select the first of three consecutive notes/rests in one measure, then click Triplet'
      )
    );
  }, [t, toggleTupletAtSelection]);

  return (
    <TooltipProvider delayDuration={1000} skipDelayDuration={0}>
      <aside className="h-full w-full overflow-y-auto bg-slate-50/50">
        <div className="space-y-3 p-3">
          {locale === 'zh' && (
            <div className="rounded-lg border border-slate-200 bg-white p-2.5 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-slate-700">使用帮助</div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    {getInstrumentLabel(settings.instrumentType)} · 当前段 {formatKeySignatureLabel(activeTonality.keySignature)} · {formatFingeringSystemLabel(activeTonality.fingeringKey)}指法
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowHelp((value) => !value)}
                  className={cn(
                    'rounded-md border px-2.5 py-1.5 text-xs font-medium transition-all',
                    showHelp
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-indigo-400 hover:text-indigo-600'
                  )}
                >
                  {showHelp ? '隐藏帮助' : '帮助'}
                </button>
              </div>
            </div>
          )}

          <div className="rounded-lg border border-slate-200 bg-white p-2.5 shadow-sm">
            <div className="mb-2 flex items-center gap-2">
              <div className="flex h-6 w-6 items-center justify-center rounded-md bg-indigo-100">
                <MusicIcon className="h-3 w-3 text-indigo-600" />
              </div>
              <span className="text-xs font-semibold text-slate-700">{t('指法图', 'Fingering')}</span>
            </div>
            <ActionButton
              onClick={toggleFingering}
              active={settings.showFingering}
              help={UTILITY_HELP.fingering}
              showInlineHelp={showHelp}
              className={cn(
                'flex items-center justify-center gap-1.5',
                settings.showFingering
                  ? 'border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-700 hover:text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              )}
            >
              {settings.showFingering ? <EyeOffIcon className="h-3 w-3" /> : <EyeIcon className="h-3 w-3" />}
              {settings.showFingering ? t('隐藏指法图', 'Hide fingering') : t('显示指法图', 'Show fingering')}
            </ActionButton>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-2.5 shadow-sm">
            <div className="mb-2 flex items-center gap-2">
              <span className="text-xs font-semibold tracking-wider text-slate-500">{t('编辑方式', 'Input mode')}</span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <ActionButton
                onClick={handleReplaceModeClick}
                active={!isInsertMode}
                help={MODIFIER_HELP.replaceMode}
                showInlineHelp={showHelp}
              >
                {t('替换', 'Replace')}
              </ActionButton>
              <ActionButton
                onClick={handleInsertModeClick}
                active={isInsertMode}
                help={MODIFIER_HELP.insertMode}
                showInlineHelp={showHelp}
                className={cn(
                  isInsertMode && 'border-emerald-600 bg-emerald-50 text-emerald-700 hover:border-emerald-600 hover:text-emerald-700'
                )}
              >
                {t('插入', 'Insert')}
              </ActionButton>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-2.5 shadow-sm">
            <div className="mb-2 flex items-center gap-2">
              <div className="flex h-6 w-6 items-center justify-center rounded-md bg-indigo-100">
                <Mic2Icon className="h-3 w-3 text-indigo-600" />
              </div>
              <span className="text-xs font-semibold text-slate-700">{t('歌词', 'Lyrics')}</span>
            </div>
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <ActionButton
                onClick={toggleLyrics}
                active={settings.showLyrics}
                help={UTILITY_HELP.lyrics}
                showInlineHelp={showHelp}
                className={cn(
                  settings.showLyrics
                    ? 'border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-700 hover:text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                )}
              >
                {settings.showLyrics ? t('隐藏歌词', 'Hide lyrics') : t('显示歌词', 'Show lyrics')}
              </ActionButton>
              <ActionButton
                onClick={clearAllLyrics}
                help={UTILITY_HELP.clearLyrics}
                showInlineHelp={showHelp}
                className="flex h-full items-center justify-center bg-slate-100 px-2 text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
              >
                <Trash2Icon className="mx-auto h-3 w-3" />
              </ActionButton>
              <ActionButton
                onClick={activateSecondLyricLine}
                active={activeLyricLine === 2 || selectedMeasureHasSecondLyricLine}
                help={UTILITY_HELP.secondLyrics}
                showInlineHelp={showHelp}
                className={cn(
                  'col-span-2',
                  activeLyricLine === 2 || selectedMeasureHasSecondLyricLine
                    ? 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:border-indigo-300 hover:bg-indigo-100'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                )}
              >
                {t('第二行歌词', 'Second lyric line')}
              </ActionButton>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <div className="mb-2 flex items-center gap-2">
                <span className="text-xs font-semibold tracking-wider text-slate-500">{t('高音', 'High')}</span>
                <div className="h-px flex-1 bg-slate-200" />
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {HIGH_NOTES.map((note) => (
                  <NoteButton
                    key={`high-${note.value}`}
                    degree={note.degree}
                    octave="high"
                    onClick={() => handleHighNoteClick(note.value)}
                    disabled={!availableNotes.high.includes(note.value)}
                  />
                ))}
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center gap-2">
                <span className="text-xs font-semibold tracking-wider text-slate-500">{t('中音', 'Middle')}</span>
                <div className="h-px flex-1 bg-slate-200" />
              </div>
              <div className={cn('grid gap-1.5', basicNotes.length > 7 ? 'grid-cols-8' : 'grid-cols-7')}>
                {basicNotes.map((note) => (
                  <NoteButton
                    key={`basic-${note.value}`}
                    degree={note.degree}
                    octave="basic"
                    onClick={() => handleBasicNoteClick(note.value)}
                    disabled={!availableNotes.basic.includes(note.value)}
                  />
                ))}
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center gap-2">
                <span className="text-xs font-semibold tracking-wider text-slate-500">{t('低音', 'Low')}</span>
                <div className="h-px flex-1 bg-slate-200" />
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {LOW_NOTES.map((note) => (
                  <NoteButton
                    key={`low-${note.value}`}
                    degree={note.degree}
                    octave="low"
                    onClick={() => handleLowNoteClick(note.value)}
                    disabled={!availableNotes.low.includes(note.value)}
                  />
                ))}
              </div>
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center gap-2">
              <span className="text-xs font-semibold tracking-wider text-slate-500">{t('时值', 'Note length')}</span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {DURATION_OPTIONS.map((option) => (
                <ActionButton
                  key={option.value}
                  onClick={() => updateNoteDuration(option.value)}
                  active={selectedDuration === option.value}
                  help={DURATION_HELP[option.value]}
                  showInlineHelp={showHelp}
                  className="whitespace-nowrap px-1 text-[10px]"
                >
                  {t(option.zh, option.en)}
                </ActionButton>
              ))}
            </div>
            <div className="mt-1.5">
              <ActionButton
                onClick={handleTupletAction}
                active={Boolean(selectedTupletGroup)}
                disabled={!selectedElement || (selectedElement.type !== 'note' && selectedElement.type !== 'rest')}
                help={MODIFIER_HELP.tuplet}
                showInlineHelp={showHelp}
                className="w-full"
              >
                {selectedTupletGroup ? t('取消三连音', 'Remove triplet') : t('三连音', 'Triplet')}
              </ActionButton>
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center gap-2">
              <span className="text-xs font-semibold tracking-wider text-slate-500">{t('音符修饰', 'Note marks')}</span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <ActionButton
                onClick={toggleAugmentationDot}
                active={hasAugmentationDot}
                help={MODIFIER_HELP.dot}
                showInlineHelp={showHelp}
              >
                {t('附点', 'Dot')}
              </ActionButton>
              <ActionButton onClick={addExtension} help={MODIFIER_HELP.extension} showInlineHelp={showHelp}>
                {t('延长线', 'Hold line')}
              </ActionButton>
              <ActionButton
                onClick={toggleTieMode}
                active={isTieMode}
                help={MODIFIER_HELP.tie}
                showInlineHelp={showHelp}
              >
                {isTieMode ? t('取消连音线', 'Cancel tie') : t('连音线', 'Tie')}
              </ActionButton>
              <ActionButton
                onClick={handleBeamAction}
                active={isBeamMode}
                help={MODIFIER_HELP.beam}
                showInlineHelp={showHelp}
              >
                {!isBeamMode ? t('合并时值线', 'Beam notes') : t('取消合并', 'Cancel beam')}
              </ActionButton>
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center gap-2">
              <span className="text-xs font-semibold tracking-wider text-slate-500">{t('小节/反复', 'Barlines')}</span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {BARLINE_OPTIONS.map((option) => (
                <ActionButton
                  key={option.value}
                  onClick={() => addBarline(option.value)}
                  help={BARLINE_HELP[option.value]}
                  showInlineHelp={showHelp}
                >
                  {t(option.zh, option.en)}
                </ActionButton>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center gap-2">
              <span className="text-xs font-semibold tracking-wider text-slate-500">{t('休止符', 'Rests')}</span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {REST_OPTIONS.map((option) => (
                <ActionButton
                  key={option.value}
                  onClick={() => handleRestClick(option.value)}
                  help={REST_HELP[option.value]}
                  showInlineHelp={showHelp}
                >
                  {t(option.zh, option.en)}
                </ActionButton>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center gap-2">
              <span className="text-xs font-semibold tracking-wider text-slate-500">{t('演奏表达', 'Expression')}</span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>
            <div className="space-y-1.5">
              <div className="grid grid-cols-4 gap-1.5">
                {DYNAMIC_OPTIONS.map((value) => (
                  <ActionButton
                    key={value}
                    onClick={() => toggleExpression(value)}
                    active={selectedExpression === value}
                    disabled={selectedElement?.type !== 'note'}
                    help={DYNAMIC_HELP[value]}
                    showInlineHelp={showHelp}
                  >
                    <span className="font-serif text-sm italic">{value}</span>
                  </ActionButton>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <ActionButton
                  onClick={toggleBreathMark}
                  active={hasBreathMark}
                  disabled={!canToggleBreathMark}
                  help={BREATH_HELP}
                  showInlineHelp={showHelp}
                >
                  {t('换气', 'Breath')}
                </ActionButton>
                {ORNAMENT_OPTIONS.map((option) => (
                  <ActionButton
                    key={option.value}
                    onClick={() => toggleOrnamentMark(option.value)}
                    active={selectedOrnamentMark === option.value}
                    disabled={selectedElement?.type !== 'note'}
                    help={ORNAMENT_HELP[option.value]}
                    showInlineHelp={showHelp}
                  >
                    {t(option.zh, option.en)}
                  </ActionButton>
                ))}
              </div>
            </div>
          </div>

          <SectionStructurePanel />
        </div>
      </aside>
    </TooltipProvider>
  );
});
