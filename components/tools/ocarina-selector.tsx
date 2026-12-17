"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Music2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { trackEvent } from "@/lib/analytics/track";
import type { PracticeScore } from "@/lib/tools/practice-scores";
import {
  getSelectorRecommendation,
  SELECTOR_QUESTIONS,
  type SelectorAnswers,
  type SelectorQuestionId,
} from "@/lib/tools/ocarina-selector";
import {
  OCARINA_FINGERING_TOOL_PATH,
  OCARINA_RANGE_CHECKER_TOOL_PATH,
} from "@/lib/tools/tool-catalog";

interface OcarinaSelectorProps {
  practiceScores: PracticeScore[];
}

export function OcarinaSelector({ practiceScores }: OcarinaSelectorProps) {
  const [answers, setAnswers] = useState<SelectorAnswers>({});

  const recommendation = useMemo(
    () => getSelectorRecommendation(answers),
    [answers]
  );

  const answeredCount = SELECTOR_QUESTIONS.filter(
    (question) => typeof answers[question.id] === "string"
  ).length;

  const recommendedSongs = useMemo(() => {
    if (!recommendation) return [];

    return practiceScores
      .filter(
        (score) => score.instrumentType === recommendation.instrumentType
      )
      .slice(0, 3);
  }, [practiceScores, recommendation]);

  const handleAnswer = (
    questionId: SelectorQuestionId,
    value: string
  ) => {
    const nextAnswers = { ...answers, [questionId]: value };
    setAnswers(nextAnswers);

    const nextRecommendation = getSelectorRecommendation(nextAnswers);

    if (nextRecommendation) {
      trackEvent("selector_result", {
        label: nextRecommendation.instrumentLabel,
      });
    }
  };

  const reset = () => {
    setAnswers({});
  };

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/[0.045] md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-zinc-950 dark:text-white">
            3 个问题，选出适合你的第一支陶笛
          </h2>
          <p className="mt-1 text-xs leading-6 text-zinc-500 dark:text-zinc-400">
            不注册、不收集答案；选完立刻给出建议和可以先练的曲目。
          </p>
        </div>
        <span className="rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-[11px] font-medium text-zinc-500 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-400">
          已回答 {answeredCount} / 3
        </span>
      </div>

      <div className="mt-6 space-y-6">
        {SELECTOR_QUESTIONS.map((question, questionIndex) => (
          <fieldset key={question.id}>
            <legend className="w-full">
              <span className="flex items-baseline gap-2 text-sm font-semibold text-zinc-950 dark:text-white">
                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  {questionIndex + 1}
                </span>
                {question.question}
              </span>
              <span className="mt-1 block pl-5 text-xs text-zinc-500 dark:text-zinc-400">
                {question.helper}
              </span>
            </legend>

            <div className="mt-3 grid gap-2 md:grid-cols-3">
              {question.options.map((option) => {
                const selected = answers[question.id] === option.value;

                return (
                  <label
                    key={option.value}
                    className="relative block cursor-pointer rounded-lg focus-within:ring-2 focus-within:ring-emerald-500/40"
                  >
                    <input
                      type="radio"
                      name={`selector-${question.id}`}
                      value={option.value}
                      aria-label={option.label}
                      checked={selected}
                      onChange={() => handleAnswer(question.id, option.value)}
                      className="sr-only"
                    />
                    <span
                      className={`block h-full rounded-lg border p-3.5 transition-colors ${
                        selected
                          ? "border-emerald-700 bg-emerald-50 dark:border-emerald-300/60 dark:bg-emerald-400/10"
                          : "border-zinc-200 bg-white hover:border-emerald-500/60 dark:border-white/10 dark:bg-white/[0.04] dark:hover:border-emerald-300/40"
                      }`}
                    >
                      <span className="flex items-start gap-2">
                        <span
                          className={`mt-0.5 flex h-4 w-4 flex-none items-center justify-center rounded-full border ${
                            selected
                              ? "border-emerald-700 bg-emerald-700 text-white dark:border-emerald-300 dark:bg-emerald-300 dark:text-emerald-950"
                              : "border-zinc-300 bg-white dark:border-white/20 dark:bg-white/[0.04]"
                          }`}
                          aria-hidden="true"
                        >
                          {selected ? <Check className="h-3 w-3" /> : null}
                        </span>
                        <span>
                          <span
                            className={`block text-sm font-semibold ${
                              selected
                                ? "text-emerald-900 dark:text-emerald-100"
                                : "text-zinc-900 dark:text-slate-100"
                            }`}
                          >
                            {option.label}
                          </span>
                          <span className="mt-1 block text-xs leading-5 text-zinc-500 dark:text-slate-400">
                            {option.description}
                          </span>
                        </span>
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        ))}
      </div>

      {recommendation ? (
        <div
          className="mt-7 rounded-xl border border-emerald-900/10 bg-[#f1f6e8] p-5 dark:border-white/10 dark:bg-[#162217] md:p-6"
          aria-live="polite"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-800 dark:text-emerald-300">
                推荐结果
              </p>
              <h2 className="mt-2 text-2xl font-extrabold text-zinc-950 dark:text-white">
                {recommendation.title}
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-7 text-zinc-600 dark:text-zinc-300">
                {recommendation.summary}
              </p>
            </div>
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1.5 rounded-md border border-emerald-900/10 bg-white/60 px-2.5 py-1.5 text-xs font-medium text-emerald-900 transition-colors hover:bg-white dark:border-white/10 dark:bg-white/[0.04] dark:text-emerald-200 dark:hover:bg-white/[0.08]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              重新选择
            </button>
          </div>

          <ul className="mt-4 space-y-2 text-sm leading-7 text-zinc-700 dark:text-zinc-200">
            {recommendation.reasons.map((reason) => (
              <li key={reason} className="flex gap-2">
                <span className="mt-[0.6rem] h-1.5 w-1.5 flex-none rounded-full bg-emerald-700 dark:bg-emerald-300" />
                <span>{reason}</span>
              </li>
            ))}
          </ul>

          <p className="mt-4 text-xs leading-6 text-zinc-600 dark:text-zinc-300">
            {recommendation.keyAdvice}
          </p>
          <p className="mt-2 text-xs leading-6 text-zinc-500 dark:text-zinc-400">
            {recommendation.caveat}
          </p>

          <div className="mt-5 flex flex-wrap gap-3">
            <Button
              asChild
              className="h-10 bg-emerald-700 px-4 text-white hover:bg-emerald-800"
            >
              <Link
                href={`${OCARINA_FINGERING_TOOL_PATH}#fingering-${recommendation.instrumentType}-c`}
              >
                查看{recommendation.instrumentLabel} 1=C 指法表
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" className="h-10 px-4">
              <Link href={OCARINA_RANGE_CHECKER_TOOL_PATH}>
                检查想吹的歌能不能吹
              </Link>
            </Button>
          </div>

          <div className="mt-6 border-t border-emerald-900/10 pt-5 dark:border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                按这个方向，先练这些
              </h3>
              <Link
                href={`/scores/instrument/${recommendation.instrumentType}`}
                className="text-xs font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
              >
                看更多{recommendation.instrumentLabel}曲谱 →
              </Link>
            </div>
            {recommendedSongs.length > 0 ? (
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                {recommendedSongs.map((song) => (
                  <Link
                    key={song.id}
                    href={song.href}
                    aria-label={`${song.title}，${song.instrumentLabel}陶笛，${song.keyLabel}，${song.tempo} BPM`}
                    onClick={() =>
                      trackEvent("tool_score_click", {
                        tool: "ocarina-selector",
                        label: song.title,
                        score_id: song.id,
                        instrument: song.instrumentLabel,
                        key: song.keyLabel,
                      })
                    }
                    className="group rounded-lg border border-emerald-900/10 bg-white/80 p-3 transition-colors hover:border-emerald-700 dark:border-white/10 dark:bg-white/[0.04] dark:hover:border-emerald-300/50"
                  >
                    <span className="flex items-center gap-2 text-sm font-semibold text-zinc-950 group-hover:text-emerald-800 dark:text-white dark:group-hover:text-emerald-300">
                      <Music2 className="h-4 w-4 flex-none text-emerald-700 dark:text-emerald-300" />
                      <span className="truncate">{song.title}</span>
                    </span>
                    <span className="mt-1.5 block text-[11px] text-zinc-500 dark:text-zinc-400">
                      {song.instrumentLabel} · {song.keyLabel} · ♩={song.tempo} BPM
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-xs leading-6 text-zinc-500 dark:text-zinc-400">
                曲库暂时没有这个孔数的推荐曲目，可以先去上面的曲谱分类看看。
              </p>
            )}
          </div>
        </div>
      ) : (
        <p className="mt-6 rounded-lg border border-dashed border-zinc-300 bg-zinc-50 px-4 py-3 text-xs leading-6 text-zinc-500 dark:border-white/15 dark:bg-white/[0.03] dark:text-zinc-400">
          回答完 3 个问题后，这里会给出孔数建议、理由和可以先练的曲目。
        </p>
      )}
    </div>
  );
}
