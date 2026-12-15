"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { hasFingering } from "@/components/editor/lib/fingeringMap";
import type { RangeCheckScore } from "@/lib/tools/range-checker-data";
import {
  RANGE_NOTE_OPTIONS,
  buildRangeNotes,
  evaluateRangeFit,
  getRangeSummary,
  type RangeNote,
} from "@/lib/tools/ocarina-range";

type InputMode = "score" | "manual";

const EMPTY_NOTES: RangeNote[] = [];

const REGISTER_GROUPS = [
  { key: "low", label: "低音区" },
  { key: "basic", label: "中音区" },
  { key: "high", label: "高音区" },
] as const;

function getRangeText(notes: RangeNote[]): string {
  const { lowest, highest } = getRangeSummary(notes);

  if (!lowest || !highest) return "—";

  return `${lowest.label ?? ""} ～ ${highest.label ?? ""}`;
}

export function RangeChecker({ scores }: { scores: RangeCheckScore[] }) {
  const [mode, setMode] = useState<InputMode>("score");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [lowId, setLowId] = useState("low-7");
  const [highId, setHighId] = useState("high-4");

  const selectedScore = useMemo(
    () => scores.find((score) => score.id === selectedId) ?? null,
    [scores, selectedId]
  );

  const searchResults = useMemo(() => {
    const keyword = query.trim().toLowerCase();

    if (!keyword) return [];

    return scores
      .filter((score) => score.title.toLowerCase().includes(keyword))
      .slice(0, 12);
  }, [query, scores]);

  const manualNotes = useMemo(() => buildRangeNotes(lowId, highId), [lowId, highId]);
  const activeNotes =
    mode === "score" ? (selectedScore?.notes ?? EMPTY_NOTES) : manualNotes;
  const cells = useMemo(
    () => evaluateRangeFit(activeNotes, hasFingering),
    [activeNotes]
  );
  const fittingCells = cells.filter((cell) => cell.fits);

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/[0.045] md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full border border-zinc-200 bg-zinc-50 p-1 dark:border-white/10 dark:bg-white/[0.04]">
          <button
            type="button"
            aria-pressed={mode === "score"}
            onClick={() => setMode("score")}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
              mode === "score"
                ? "bg-emerald-700 text-white shadow-sm"
                : "text-zinc-600 hover:text-zinc-950 dark:text-slate-300 dark:hover:text-white"
            }`}
          >
            选站内曲谱
          </button>
          <button
            type="button"
            aria-pressed={mode === "manual"}
            onClick={() => setMode("manual")}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
              mode === "manual"
                ? "bg-emerald-700 text-white shadow-sm"
                : "text-zinc-600 hover:text-zinc-950 dark:text-slate-300 dark:hover:text-white"
            }`}
          >
            手动输入音域
          </button>
        </div>
        <p className="text-xs text-zinc-500 dark:text-slate-400">
          曲库共 {scores.length} 首公开曲谱可检测
        </p>
      </div>

      {mode === "score" ? (
        <div className="mt-4">
          <label
            htmlFor="range-score-search"
            className="text-sm font-medium text-zinc-800 dark:text-slate-200"
          >
            搜索站内曲谱
          </label>
          <div className="relative mt-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              id="range-score-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="输入歌名，例如：天空之城"
              className="h-10 w-full rounded-lg border border-zinc-300 bg-white pl-9 pr-3 text-sm text-zinc-900 outline-none placeholder:text-zinc-400 focus-visible:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-500/30 dark:border-white/15 dark:bg-white/10 dark:text-slate-100"
            />
          </div>

          {query.trim() && (
            <ul className="mt-2 max-h-60 divide-y divide-zinc-100 overflow-y-auto rounded-lg border border-zinc-200 bg-white dark:divide-white/5 dark:border-white/10 dark:bg-[#111a14]">
              {searchResults.length > 0 ? (
                searchResults.map((score) => (
                  <li key={score.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(score.id);
                        setQuery("");
                      }}
                      className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm transition-colors hover:bg-emerald-50 dark:hover:bg-emerald-400/10"
                    >
                      <span className="min-w-0 truncate text-zinc-800 dark:text-slate-100">
                        {score.title}
                      </span>
                      <span className="shrink-0 text-[11px] text-zinc-400 dark:text-slate-500">
                        {score.nativeLabel} · 音域 {getRangeText(score.notes)}
                      </span>
                    </button>
                  </li>
                ))
              ) : (
                <li className="px-3 py-2.5 text-sm text-zinc-500 dark:text-slate-400">
                  没有找到这首谱。可以试试手动输入音域，或到乐谱广场点歌。
                </li>
              )}
            </ul>
          )}

          {selectedScore ? (
            <div className="mt-3 rounded-xl border border-emerald-900/10 bg-emerald-50/60 p-3 dark:border-emerald-300/15 dark:bg-emerald-300/10">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                    《{selectedScore.title}》
                  </h3>
                  <p className="mt-1 text-xs leading-5 text-zinc-600 dark:text-slate-300">
                    原生 {selectedScore.nativeLabel} · {selectedScore.noteCount} 个音符 · 音域{" "}
                    {getRangeText(selectedScore.notes)}
                  </p>
                </div>
                <Link
                  href={`/scores/${selectedScore.id}`}
                  className="shrink-0 text-xs font-medium text-emerald-800 underline-offset-4 hover:underline dark:text-emerald-300"
                >
                  查看原谱 →
                </Link>
              </div>
              {selectedScore.variants.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="text-zinc-500 dark:text-slate-400">站内可用版本</span>
                  {selectedScore.variants.map((variant) => (
                    <Link
                      key={variant.key}
                      href={variant.href}
                      className="rounded-full border border-emerald-900/15 bg-white px-2 py-0.5 text-[11px] font-medium text-emerald-900 transition-colors hover:border-emerald-700 dark:border-white/15 dark:bg-white/10 dark:text-emerald-100"
                    >
                      {variant.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="mt-3 text-sm text-zinc-500 dark:text-slate-400">
              {scores.length > 0
                ? "输入歌名选择一首公开曲谱，或切换到「手动输入音域」。"
                : "曲库暂时没有可检测的公开曲谱，可以先用手动输入。"}
            </p>
          )}
        </div>
      ) : (
        <div className="mt-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-sm font-medium text-zinc-800 dark:text-slate-200">
              最低音
              <select
                value={lowId}
                onChange={(event) => setLowId(event.target.value)}
                className="h-10 rounded-lg border border-zinc-300 bg-white px-3 text-sm font-normal text-zinc-900 outline-none focus-visible:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-500/30 dark:border-white/15 dark:bg-white/10 dark:text-slate-100"
              >
                {REGISTER_GROUPS.map((group) => (
                  <optgroup key={group.key} label={group.label}>
                    {RANGE_NOTE_OPTIONS.filter(
                      (option) => option.registerKey === group.key
                    ).map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium text-zinc-800 dark:text-slate-200">
              最高音
              <select
                value={highId}
                onChange={(event) => setHighId(event.target.value)}
                className="h-10 rounded-lg border border-zinc-300 bg-white px-3 text-sm font-normal text-zinc-900 outline-none focus-visible:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-500/30 dark:border-white/15 dark:bg-white/10 dark:text-slate-100"
              >
                {REGISTER_GROUPS.map((group) => (
                  <optgroup key={group.key} label={group.label}>
                    {RANGE_NOTE_OPTIONS.filter(
                      (option) => option.registerKey === group.key
                    ).map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
          </div>
          <p className="mt-2 text-xs leading-5 text-zinc-500 dark:text-slate-400">
            当前区间 {getRangeText(manualNotes)}（{manualNotes.length} 个自然音级）。手动输入按自然音级估算，
            不含 #6 / b7；选站内曲谱时会按谱面实际出现的音逐音判断。
          </p>
        </div>
      )}

      <div className="mt-6 border-t border-zinc-200 pt-5 dark:border-white/10">
        <h3 className="text-base font-bold text-zinc-950 dark:text-white">适配结果</h3>
        {activeNotes.length === 0 ? (
          <p className="mt-2 text-sm text-zinc-500 dark:text-slate-400">
            选择一首曲谱或输入音域后，这里会显示六孔 / 十二孔 × 1=C/F/G 的适配结果。
          </p>
        ) : (
          <>
            <p className="mt-1 text-sm text-zinc-600 dark:text-slate-300">
              {mode === "score" && selectedScore
                ? `按《${selectedScore.title}》实际出现的 ${selectedScore.notes.length} 种音高逐音检查指法表。`
                : `音域 ${getRangeText(manualNotes)}，检查区间内每个自然音级。`}
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[560px] border-separate border-spacing-2 text-left">
                <thead>
                  <tr>
                    <th className="w-20 px-1 py-1 text-xs font-medium text-zinc-500 dark:text-slate-400">
                      乐器
                    </th>
                    {["1=C", "1=F", "1=G"].map((keyLabel) => (
                      <th
                        key={keyLabel}
                        className="px-2 py-1 text-center text-xs font-semibold text-zinc-600 dark:text-slate-300"
                      >
                        {keyLabel}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(["6-hole", "12-hole"] as const).map((instrumentType) => (
                    <tr key={instrumentType}>
                      <th className="px-1 py-2 align-top text-sm font-semibold text-zinc-900 dark:text-white">
                        {instrumentType === "6-hole" ? "六孔" : "十二孔"}
                      </th>
                      {cells
                        .filter((cell) => cell.instrumentType === instrumentType)
                        .map((cell) => (
                          <td key={cell.keySignature} className="align-top">
                            <div
                              className={`rounded-lg border p-2.5 ${
                                cell.fits
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-200"
                                  : "border-amber-200 bg-amber-50/70 text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200"
                              }`}
                            >
                              <p className="text-sm font-semibold">
                                {cell.fits ? "✓ 可吹" : `✕ 缺 ${cell.missing.length} 音`}
                              </p>
                              {!cell.fits && (
                                <p className="mt-1 text-[11px] leading-4 opacity-80">
                                  缺：{cell.missing.join("、")}
                                </p>
                              )}
                            </div>
                          </td>
                        ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-3 text-sm">
              {fittingCells.length > 0 ? (
                <p className="text-zinc-700 dark:text-slate-200">
                  <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                    可吹的组合：
                  </span>{" "}
                  {fittingCells
                    .map((cell) => `${cell.instrumentLabel} ${cell.keyLabel}`)
                    .join(" / ")}
                </p>
              ) : (
                <p className="text-amber-800 dark:text-amber-200">
                  六种组合都缺音：建议移调、改写旋律，或换音域更大的多管陶笛。
                </p>
              )}
            </div>

            <div className="mt-4 flex flex-wrap gap-2 text-xs">
              <Link
                href="/tools/ocarina-fingering"
                className="rounded-full border border-emerald-900/15 bg-white px-3 py-1.5 font-medium text-emerald-900 transition-colors hover:border-emerald-700 dark:border-white/15 dark:bg-white/10 dark:text-emerald-100"
              >
                查看指法表
              </Link>
              <Link
                href="/editor"
                className="rounded-full border border-emerald-900/15 bg-white px-3 py-1.5 font-medium text-emerald-900 transition-colors hover:border-emerald-700 dark:border-white/15 dark:bg-white/10 dark:text-emerald-100"
              >
                去编辑器改谱
              </Link>
              <Link
                href="/scores"
                className="rounded-full border border-emerald-900/15 bg-white px-3 py-1.5 font-medium text-emerald-900 transition-colors hover:border-emerald-700 dark:border-white/15 dark:bg-white/10 dark:text-emerald-100"
              >
                去曲库找能吹的谱
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
