"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { getAvailableKeySignatures, getFingeringUrl } from "@/components/editor/lib/fingeringMap";
import { formatFingeringSystemLabel } from "@/components/editor/lib/constants";
import { JianpuNote } from "@/components/jianpu-note";
import { PrintFingeringButton } from "@/components/tools/print-fingering-button";
import { FingeringSoundButton } from "@/components/tools/fingering-sound-button";
import { FINGERING_SYSTEMS } from "@/lib/editor/types";
import type { FingeringSystem, InstrumentType } from "@/lib/editor/types";
import {
  parseJianpuInput,
  type JianpuRegister,
  type ParsedJianpuNote,
} from "@/lib/tools/jianpu-to-fingering";

const DEFAULT_INPUT = "1 2 3 4 5 6 7 1'";

const INSTRUMENTS: Array<{ value: InstrumentType; label: string }> = [
  { value: "12-hole", label: "十二孔" },
  { value: "6-hole", label: "六孔" },
];

const KEYS: FingeringSystem[] = [...FINGERING_SYSTEMS];

const EXAMPLES = [
  { label: "音阶", text: DEFAULT_INPUT },
  {
    label: "小星星",
    text: "1 1 5 5 6 6 5 | 4 4 3 3 2 2 1",
  },
];

interface ConvertedNote extends ParsedJianpuNote {
  image: string | null;
}

interface FingeringCombo {
  instrumentType: InstrumentType;
  keySignature: FingeringSystem;
}

function getInstrumentLabel(instrumentType: InstrumentType): string {
  return instrumentType === "6-hole" ? "六孔" : "十二孔";
}

function getComboLabel(combo: FingeringCombo): string {
  return `${getInstrumentLabel(combo.instrumentType)} 1=${formatFingeringSystemLabel(combo.keySignature)}`;
}

function getRegisterAriaLabel(note: ParsedJianpuNote): string {
  return note.label;
}

function convertNote(
  note: ParsedJianpuNote,
  instrumentType: InstrumentType,
  keySignature: FingeringSystem
): ConvertedNote {
  return {
    ...note,
    image: getFingeringUrl(
      keySignature,
      note.value,
      note.hasHighDot,
      note.hasLowDot,
      instrumentType
    ),
  };
}

export function JianpuToFingeringConverter() {
  const [source, setSource] = useState(DEFAULT_INPUT);
  const [instrumentType, setInstrumentType] = useState<InstrumentType>("12-hole");
  const [keySignature, setKeySignature] = useState<FingeringSystem>("C");
  const [mergeDuplicates, setMergeDuplicates] = useState(false);

  const parsed = useMemo(() => parseJianpuInput(source), [source]);

  const convertedNotes = useMemo(
    () =>
      parsed.notes.map((note) =>
        convertNote(note, instrumentType, keySignature)
      ),
    [instrumentType, keySignature, parsed.notes]
  );

  const missingNotes = useMemo(
    () => convertedNotes.filter((note) => !note.image),
    [convertedNotes]
  );

  const supportedCombos = useMemo(() => {
    if (parsed.notes.length === 0) return [];

    return INSTRUMENTS.flatMap((instrument) =>
      KEYS.map((key) => ({
        instrumentType: instrument.value,
        keySignature: key,
      }))
    ).filter((combo) =>
      parsed.notes.every(
        (note) =>
          getFingeringUrl(
            combo.keySignature,
            note.value,
            note.hasHighDot,
            note.hasLowDot,
            combo.instrumentType
          ) !== null
      )
    );
  }, [parsed.notes]);

  const visibleNotes = useMemo(() => {
    if (!mergeDuplicates) return convertedNotes;

    const seen = new Set<string>();

    return convertedNotes.filter((note) => {
      const key = `${note.value}-${note.register}`;

      if (seen.has(key)) return false;

      seen.add(key);
      return true;
    });
  }, [convertedNotes, mergeDuplicates]);

  const uniqueFingeringCount = useMemo(() => {
    const keys = new Set(
      convertedNotes.map((note) => `${note.value}-${note.register}`)
    );
    return keys.size;
  }, [convertedNotes]);

  const hasInput = source.trim().length > 0;
  const hasNotes = parsed.notes.length > 0;
  const hasMissingNotes = missingNotes.length > 0;

  const missingLabel =
    missingNotes.length > 0
      ? missingNotes
          .slice(0, 3)
          .map((note) => note.label)
          .join("、") + (missingNotes.length > 3 ? " 等" : "")
      : "";

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/[0.045] md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 print:hidden">
        <div>
          <p className="text-sm font-semibold text-zinc-950 dark:text-white">
            孔数与调号
          </p>
          <p className="mt-1 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
            同一个音在不同孔数、调号下的按孔不同。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-full border border-zinc-200 bg-zinc-50 p-1 dark:border-white/10 dark:bg-white/[0.04]"
            role="group"
            aria-label="选择陶笛孔数"
          >
            {INSTRUMENTS.map((instrument) => (
              <button
                key={instrument.value}
                type="button"
                aria-pressed={instrumentType === instrument.value}
                onClick={() => {
                  setInstrumentType(instrument.value);
                  if (!getAvailableKeySignatures(instrument.value).includes(keySignature)) {
                    setKeySignature("C");
                  }
                }}
                className={`rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
                  instrumentType === instrument.value
                    ? "bg-emerald-700 text-white shadow-sm"
                    : "text-zinc-600 hover:text-zinc-950 dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                {instrument.label}
              </button>
            ))}
          </div>

          <div
            className="inline-flex rounded-full border border-zinc-200 bg-zinc-50 p-1 dark:border-white/10 dark:bg-white/[0.04]"
            role="group"
            aria-label="选择调号"
          >
            {KEYS.filter((key) => getAvailableKeySignatures(instrumentType).includes(key)).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={keySignature === key}
                onClick={() => setKeySignature(key)}
                className={`rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
                  keySignature === key
                    ? "bg-emerald-700 text-white shadow-sm"
                    : "text-zinc-600 hover:text-zinc-950 dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                1={formatFingeringSystemLabel(key)}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-5 print:hidden">
        <label
          htmlFor="jianpu-source"
          className="text-sm font-medium text-zinc-800 dark:text-slate-200"
        >
          粘贴数字简谱
        </label>
        <textarea
          id="jianpu-source"
          aria-label="粘贴数字简谱"
          value={source}
          onChange={(event) => setSource(event.target.value)}
          rows={4}
          maxLength={2000}
          spellCheck={false}
          placeholder="例如：1 2 3 5 6 | 6 5 3 2 1"
          className="mt-2 w-full resize-y rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-sm leading-7 text-zinc-950 outline-none placeholder:text-zinc-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 dark:border-white/15 dark:bg-[#0f1b13] dark:text-white dark:placeholder:text-slate-500"
        />
        <p className="mt-2 text-xs leading-6 text-zinc-500 dark:text-zinc-400">
          空格或 <code>|</code> 分隔音符；高音在数字后加 <code>'</code>，低音加{" "}
          <code>,</code>，例如 <code>1'</code>、<code>6,</code>。升/降只支持{" "}
          <code>#4</code>、<code>#6</code>、<code>b7</code> 等任意升降音；其它节奏符号和休止符{" "}
          <code>0</code> 会自动忽略。
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {EXAMPLES.map((example) => (
            <button
              key={example.label}
              type="button"
              onClick={() => setSource(example.text)}
              className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:border-emerald-600 hover:text-emerald-800 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:border-emerald-300/60 dark:hover:text-emerald-200"
            >
              填入示例：{example.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setSource("")}
            className="rounded-md px-2 py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-slate-400 dark:hover:text-white"
          >
            清空
          </button>
        </div>

        {parsed.invalidTokens.length > 0 ? (
          <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-6 text-amber-800 dark:border-amber-300/20 dark:bg-amber-400/10 dark:text-amber-200">
            无法识别的片段：
            {parsed.invalidTokens.slice(0, 5).join("、")}
            {parsed.invalidTokens.length > 5
              ? ` 等 ${parsed.invalidTokens.length} 个`
              : ""}
            。请只保留数字 1–7、升降号和高低音标记。
          </p>
        ) : null}
      </div>

      <div className="mt-6 border-t border-zinc-200 pt-5 dark:border-white/10">
        {!hasInput ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            粘贴简谱后，这里会按顺序生成指法图。
          </p>
        ) : !hasNotes ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            还没有识别到可转换的音符。
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3 print:hidden">
              <div aria-live="polite">
                <h2 className="text-base font-bold text-zinc-950 dark:text-white">
                  指法图
                </h2>
                <p className="mt-1 text-xs leading-6 text-zinc-500 dark:text-zinc-400">
                  解析到 {parsed.notes.length} 个音
                  {mergeDuplicates
                    ? `，合并后显示 ${visibleNotes.length} 张（共用到 ${uniqueFingeringCount} 种指法）`
                    : `，当前共用到 ${uniqueFingeringCount} 种指法`}
                  {parsed.restCount > 0
                    ? `；忽略了 ${parsed.restCount} 个休止符`
                    : ""}
                  {parsed.truncated
                    ? `；最多处理 ${parsed.notes.length} 个音，后面已截断`
                    : ""}
                  。
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300">
                  <input
                    type="checkbox"
                    aria-label="合并相同指法"
                    checked={mergeDuplicates}
                    onChange={(event) => setMergeDuplicates(event.target.checked)}
                    className="h-3.5 w-3.5 accent-emerald-700"
                  />
                  合并相同指法
                </label>
                <PrintFingeringButton
                  label="打印这张指法图"
                  trackTool="jianpu-to-fingering"
                />
              </div>
            </div>

            {hasMissingNotes ? (
              <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-3 text-xs leading-6 text-amber-800 print:hidden dark:border-amber-300/20 dark:bg-amber-400/10 dark:text-amber-200">
                <p>
                  当前 {getInstrumentLabel(instrumentType)} 1={keySignature} 缺少{" "}
                  {missingNotes.length} 个音的指法：{missingLabel}。
                  {supportedCombos.length > 0
                    ? "换成下面的组合可以完整覆盖这段旋律："
                    : "当前六种组合都无法完整覆盖，可以缩短旋律或改用其它音高。"}
                </p>
                {supportedCombos.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {supportedCombos.map((combo) => (
                      <button
                        key={`${combo.instrumentType}-${combo.keySignature}`}
                        type="button"
                        onClick={() => {
                          setInstrumentType(combo.instrumentType);
                          setKeySignature(combo.keySignature);
                        }}
                        className="rounded-full border border-amber-300 bg-white px-3 py-1.5 font-medium text-amber-900 transition-colors hover:border-amber-500 dark:border-amber-300/30 dark:bg-white/[0.05] dark:text-amber-100"
                      >
                        {getComboLabel(combo)}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2">
                    可以到{" "}
                    <Link
                      href="/tools/ocarina-range-checker"
                      className="font-semibold underline underline-offset-2"
                    >
                      音域检测器
                    </Link>{" "}
                    查看更完整的适配结果。
                  </p>
                )}
              </div>
            ) : null}

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 print:grid-cols-5 print:gap-2">
              {visibleNotes.map((note, index) =>
                note.image ? (
                  <FingeringSoundButton
                    key={`${note.value}-${note.register}-${index}`}
                    degree={note.value}
                    register={note.register as JianpuRegister}
                    keySignature={keySignature}
                    ariaLabel={`试听 ${note.solfege}（${getRegisterAriaLabel(note)}）`}
                    className="group break-inside-avoid rounded-lg border border-zinc-200 bg-white p-2.5 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors hover:border-emerald-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 print:p-1 print:shadow-none dark:border-white/10 dark:bg-white/[0.045]"
                  >
                    <Image
                      src={note.image}
                      alt={`${getInstrumentLabel(instrumentType)}陶笛 1=${keySignature} ${note.solfege} 的指法图`}
                      width={438}
                      height={239}
                      unoptimized
                      loading="lazy"
                      decoding="async"
                      className="h-auto w-full"
                    />
                    <span className="mt-1.5 flex items-baseline justify-between gap-2 border-t border-dashed border-zinc-200 pt-1.5 dark:border-white/10">
                      <JianpuNote
                        degree={note.degree}
                        octave={note.register}
                        className="text-base font-semibold text-zinc-900 dark:text-white"
                      />
                      <span className="truncate text-[11px] text-zinc-500 dark:text-zinc-300">
                        {note.solfege}
                      </span>
                    </span>
                  </FingeringSoundButton>
                ) : (
                  <div
                    key={`${note.value}-${note.register}-${index}`}
                    className="flex min-h-32 flex-col items-center justify-center rounded-lg border border-dashed border-amber-300 bg-amber-50/70 p-3 text-center text-xs leading-6 text-amber-800 dark:border-amber-300/30 dark:bg-amber-400/10 dark:text-amber-200"
                  >
                    <JianpuNote
                      degree={note.degree}
                      octave={note.register}
                      className="text-base font-semibold"
                    />
                    <span className="mt-2">此组合没有对应指法</span>
                  </div>
                )
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
