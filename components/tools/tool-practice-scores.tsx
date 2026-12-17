"use client";

import Link from "next/link";
import { ArrowUpRight, Music2 } from "lucide-react";
import { trackEvent } from "@/lib/analytics/track";
import type { PracticeScore } from "@/lib/tools/practice-scores";

interface ToolPracticeScoresProps {
  tool: string;
  scores: PracticeScore[];
  description?: string;
}

export function ToolPracticeScores({
  tool,
  scores,
  description = "先选一首站内公开谱，把刚才看到的工具用起来；点击曲谱会直接打开原谱。",
}: ToolPracticeScoresProps) {
  return (
    <section className="mt-14 print:hidden">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold md:text-3xl">用这首歌练手</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-300">
            {description}
          </p>
        </div>
        <Link
          href="/scores"
          className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
          onClick={() =>
            trackEvent("tool_library_click", {
              tool,
              label: "all_scores",
            })
          }
        >
          全部曲谱
          <ArrowUpRight className="h-4 w-4" />
        </Link>
      </div>

      {scores.length > 0 ? (
        <div className="mt-5 grid gap-3 md:grid-cols-3">
          {scores.map((score) => (
            <Link
              key={score.id}
              href={score.href}
              aria-label={`${score.title}，${score.instrumentLabel}陶笛，${score.keyLabel}，${score.tempo} BPM`}
              onClick={() =>
                trackEvent("tool_score_click", {
                  tool,
                  label: score.title,
                  score_id: score.id,
                  instrument: score.instrumentLabel,
                  key: score.keyLabel,
                })
              }
              className="group rounded-lg border border-zinc-200 bg-white p-5 transition-[border-color,transform] hover:-translate-y-0.5 hover:border-emerald-700 dark:border-white/10 dark:bg-white/[0.045]"
            >
              <span className="flex items-start justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2">
                  <Music2 className="h-4 w-4 flex-none text-emerald-700 dark:text-emerald-300" />
                  <span className="truncate text-sm font-semibold text-zinc-950 group-hover:text-emerald-800 dark:text-white dark:group-hover:text-emerald-300">
                    {score.title}
                  </span>
                </span>
                <ArrowUpRight className="mt-0.5 h-4 w-4 flex-none text-zinc-400 transition-colors group-hover:text-emerald-700 dark:text-slate-500 dark:group-hover:text-emerald-200" />
              </span>
              <span className="mt-3 block text-xs leading-6 text-zinc-500 dark:text-slate-400">
                {score.instrumentLabel}陶笛 · {score.keyLabel} · ♩={score.tempo} BPM
              </span>
            </Link>
          ))}
        </div>
      ) : (
        <div className="mt-5 rounded-lg border border-dashed border-zinc-300 bg-white p-5 text-sm text-zinc-600 dark:border-white/15 dark:bg-white/[0.03] dark:text-zinc-300">
          曲库暂时还没有可展示的曲谱。可以先去{" "}
          <Link
            href="/scores"
            className="font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
          >
            乐谱广场
          </Link>{" "}
          看看。
        </div>
      )}
    </section>
  );
}
