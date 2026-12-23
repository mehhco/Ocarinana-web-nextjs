import Image from "next/image";
import Link from "next/link";
import { AppNav } from "@/components/app-nav";
import { SolfegeAudioCredit } from "@/components/audio-credit";
import { LazyThemeSwitcher } from "@/components/lazy-components";
import { PublicScoreShare } from "@/components/public-score-share";
import {
  PublicScoreViewer,
  type ViewerDisplayPreset,
} from "@/components/public-score-viewer";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  ArrowLeftIcon,
  ArrowUpRightIcon,
  CheckIcon,
  InfoIcon,
  MusicIcon,
  SparklesIcon,
} from "@/components/ui/icons";
import { BreadcrumbSchema, MusicScoreSchema } from "@/components/seo/structured-data";
import { getFingeringUrl, hasFingering } from "@/components/editor/lib/fingeringMap";
import { formatFingeringSystemLabel } from "@/components/editor/lib/constants";
import { formatKeySignatureLabel, hasAdvancedTonality, hasTonalityChanges } from "@/lib/editor/tonality";
import { SiteOwnerContact } from "@/app/site-owner-contact";
import { absoluteUrl, siteUrl } from "@/lib/seo/site";
import {
  buildScoreProfile,
  buildScoreVariants,
  findMissingFingering,
  getActiveVariant,
  getInstrumentShortLabel,
  getNativeScoreSettings,
  getRangeLabel,
  type ScoreProfile,
  type ScoreVariantDescriptor,
  type ScoreVariantKey,
} from "@/lib/scores/score-variants";
import {
  getScoreSettings,
  isV2Document,
  type PublicScoreRecord,
  type RelatedPublicScoreRecord,
} from "@/lib/scores/public-score";
import type { ScoreDocument } from "@/lib/editor/types";

interface PublicScoreDetailProps {
  score: PublicScoreRecord;
  activeKey: ScoreVariantKey;
  relatedScores: RelatedPublicScoreRecord[];
  displayPreset?: ViewerDisplayPreset;
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "未知时间";
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatDateShort(value: string | null | undefined): string {
  if (!value) return "未知时间";
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(value));
}

function buildPracticeTips(
  profile: ScoreProfile,
  active: ScoreVariantDescriptor
): string[] {
  const tips: string[] = [];

  if (profile.highest) {
    const where =
      profile.measureCount > 1
        ? `，出现在第 ${profile.highest.measureNumber} 小节`
        : "";
    tips.push(
      `全曲最高音是${profile.highest.label}${where}。先单独把最高音这一句放慢练，别从第一句一路冲上去。`
    );
  }

  if (active.fingeringKey !== "C") {
    tips.push(
      `本谱使用 ${formatFingeringSystemLabel(active.fingeringKey)} 调指法（谱面 1=${active.keySignature}）。同一个数字在不同指法里按孔不同，别拿 C 调指法硬套。`
    );
  } else if (active.keySignature !== "C") {
    tips.push("本谱使用 C 调指法；谱面调号与指法是两件事，吹奏时按指法图走。");
  } else {
    tips.push("本谱是 1=C，不涉及升降号，先把节奏和换气练稳，再追求速度。");
  }

  if (profile.dottedNoteCount > 0 || profile.shortNoteCount > 0) {
    tips.push(
      `谱里有 ${profile.dottedNoteCount} 个附点音符、${profile.shortNoteCount} 个八分及更短音符，先数拍再提速。`
    );
  } else if (profile.hasLyrics) {
    tips.push("歌词已经逐字对齐到音符，先按歌词断句，再上笛跟唱。");
  } else {
    tips.push("全曲以长音和四分音符为主，先把每个长音的气息撑住，音准比速度重要。");
  }

  return tips.slice(0, 3);
}

function variantChipClass(isActive: boolean): string {
  if (isActive) {
    return "border-emerald-700 bg-emerald-700 text-white shadow-sm";
  }

  return "border-zinc-200 bg-white text-zinc-700 hover:border-emerald-700 hover:text-emerald-800 dark:border-white/10 dark:bg-white/[0.045] dark:text-slate-200 dark:hover:border-emerald-400/60 dark:hover:text-emerald-200";
}

export function PublicScoreDetail({
  score,
  activeKey,
  relatedScores,
  displayPreset = "native",
}: PublicScoreDetailProps) {
  const settings = getScoreSettings(score.document);
  const native = getNativeScoreSettings(settings);
  const profile = buildScoreProfile(score.document);
  const timeSignature = settings.timeSignature || "4/4";
  const advancedTonality = hasAdvancedTonality(score.document);
  const withKeyChanges = hasTonalityChanges(score.document);
  const variants = buildScoreVariants({
    scoreId: score.score_id,
    title: score.title,
    native,
    profile,
    document: score.document,
    timeSignature,
    hasFingering,
    allowKeyVariants: !advancedTonality,
  });
  const active = getActiveVariant(variants, activeKey);
  const activeHref = absoluteUrl(active.href);
  const instrumentLabel = getInstrumentShortLabel(active.instrumentType);
  const keyLabel = formatKeySignatureLabel(active.keySignature);
  const canonicalDescription = active.seoDescription;
  const sixHoleMissing = findMissingFingering(
    profile,
    active.fingeringKey,
    "6-hole",
    hasFingering
  );
  const twelveHoleMissing = findMissingFingering(
    profile,
    active.fingeringKey,
    "12-hole",
    hasFingering
  );
  const practiceTips = buildPracticeTips(profile, active);
  const missingLabels = active.missingNotes.map((note) => note.label);
  const availableVariants = variants.filter((variant) => variant.supported);
  const showVersionRow = availableVariants.length > 1 || !active.supported;

  const variantDocument: Partial<ScoreDocument> | null = score.document
    ? {
        ...score.document,
        scoreId: score.score_id,
        title: score.document.title || score.title,
        updatedAt: score.updated_at || undefined,
        settings: {
          ...(score.document.settings || {}),
          instrumentType: active.instrumentType,
          keySignature: active.keySignature,
        } as ScoreDocument["settings"],
      }
    : null;
  const normalizedDocument = isV2Document(variantDocument) ? variantDocument : null;

  const fingeringNotes = profile.distinctNotes.map((note) => ({
    ...note,
    url: getFingeringUrl(
      active.fingeringKey,
      note.value,
      note.hasHighDot,
      note.hasLowDot,
      active.instrumentType
    ),
  }));

  const findVariantFor = (instrumentType: "6-hole" | "12-hole") =>
    variants.find(
      (variant) =>
        variant.instrumentType === instrumentType &&
        variant.keySignature === active.keySignature
    );

  return (
    <main className="min-h-screen flex flex-col bg-background">
      <BreadcrumbSchema
        items={[
          { name: "首页", url: absoluteUrl("/") },
          { name: "乐谱广场", url: absoluteUrl("/scores") },
          { name: `${score.title} · ${active.label}`, url: activeHref },
        ]}
      />
      <MusicScoreSchema
        name={score.title}
        description={canonicalDescription}
        url={activeHref}
        datePublished={score.published_at}
        dateModified={score.updated_at}
        authorName={score.public_author_label}
        composer={score.document?.composer || null}
        lyricist={score.document?.lyricist || null}
        musicalKey={active.keySignature}
        timeSignature={timeSignature}
        instrument={`${instrumentLabel}陶笛`}
        publisherUrl={siteUrl}
      />
      <AppNav currentPath={`/scores/${score.score_id}`} />

      <div className="flex-1 w-full max-w-6xl mx-auto px-5 py-5 space-y-4">
        <Button asChild variant="ghost" size="sm" className="px-0">
          <Link href="/scores">
            <ArrowLeftIcon className="h-4 w-4" />
            返回乐谱广场
          </Link>
        </Button>

        <section className="overflow-hidden rounded-xl border border-zinc-200 bg-card dark:border-white/10">
          <div className="flex items-start justify-between gap-3 px-4 py-3 md:px-5">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-800 dark:text-emerald-300">
                公开乐谱 · {active.isNative ? "原生版本" : active.label}
              </p>
              <h1 className="mt-0.5 line-clamp-2 text-lg font-bold leading-snug tracking-normal text-foreground md:text-xl">
                《{score.title}》{instrumentLabel}陶笛谱 {keyLabel}{withKeyChanges ? " · 含转调" : ""}
              </h1>
            </div>
            <div className="shrink-0 pt-0.5">
              <PublicScoreShare
                scoreId={score.score_id}
                title={score.title}
                instrumentLabel={instrumentLabel}
                keySignature={active.keySignature}
                timeSignature={timeSignature}
                url={activeHref}
                compact
              />
            </div>
          </div>

          <p className="px-4 pb-2 text-[11px] leading-5 text-zinc-500 dark:text-slate-400 md:px-5">
            数字简谱 · {timeSignature} · {profile.noteCount} 个音符 · {profile.measureCount} 小节 · 速度{" "}
            {settings.tempo || 120} · 音域 {getRangeLabel(profile)}
            <span className="mx-1.5 text-zinc-300 dark:text-white/20">|</span>
            制谱 {score.public_author_label || "匿名用户"} · {formatDateShort(score.published_at)} ·{" "}
            <span className="text-amber-700 dark:text-amber-300">未逐音校对</span>
          </p>
          <p className="sr-only">{canonicalDescription}</p>

          {showVersionRow && (
            <div
              id="versions"
              className="flex flex-wrap items-center gap-1.5 border-t border-zinc-200/80 px-4 py-2 dark:border-white/10 md:px-5"
            >
              <span className="mr-0.5 text-[11px] font-medium text-zinc-500 dark:text-slate-400">
                版本
              </span>
              {availableVariants.map((variant) => {
                const isActive = variant.key === active.key;

                return (
                  <Link
                    key={variant.key}
                    href={variant.href}
                    aria-current={isActive ? "page" : undefined}
                    title={variant.seoTitle}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${variantChipClass(isActive)}`}
                  >
                    {variant.label}
                    {isActive && <CheckIcon className="h-3 w-3" />}
                  </Link>
                );
              })}
              <Link
                href="/tools/ocarina-fingering"
                className="ml-auto text-[11px] text-emerald-800 underline-offset-4 hover:underline dark:text-emerald-300"
              >
                完整指法表 →
              </Link>
            </div>
          )}

          {!active.supported && (
            <div
              role="status"
              className="mx-4 mb-3 mt-1 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-100 md:mx-5"
            >
              <InfoIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <p>
                <span className="font-semibold">
                  当前版本缺 {missingLabels.length} 个音的指法：
                </span>
                {missingLabels.join("、")}。请切换到上方可用版本，或回原版。
              </p>
            </div>
          )}
        </section>

        {normalizedDocument ? (
          <PublicScoreViewer document={normalizedDocument} displayPreset={displayPreset} />
        ) : (
          <Card>
            <CardContent className="py-12 text-center">
              <h2 className="text-lg font-semibold">暂不支持预览旧版乐谱</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                这首乐谱使用旧版数据格式，当前广场只展示它的公开信息。
              </p>
            </CardContent>
          </Card>
        )}

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-zinc-200 bg-card p-4 dark:border-white/10">
            <p className="text-xs font-medium text-zinc-500 dark:text-slate-400">音域</p>
            <p className="mt-2 text-lg font-bold text-zinc-950 dark:text-white">
              {getRangeLabel(profile)}
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-slate-400">
              {profile.highest
                ? `最高音在第 ${profile.highest.measureNumber} 小节`
                : "暂无可分析音符"}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-card p-4 dark:border-white/10">
            <p className="text-xs font-medium text-zinc-500 dark:text-slate-400">结构</p>
            <p className="mt-2 text-lg font-bold text-zinc-950 dark:text-white">
              {profile.measureCount} 小节
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-slate-400">
              共 {profile.noteCount} 个音符
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-card p-4 dark:border-white/10">
            <p className="text-xs font-medium text-zinc-500 dark:text-slate-400">节奏</p>
            <p className="mt-2 text-lg font-bold text-zinc-950 dark:text-white">
              {profile.dottedNoteCount} 附点
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-slate-400">
              {profile.shortNoteCount} 个八分及更短音符
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-card p-4 dark:border-white/10">
            <p className="text-xs font-medium text-zinc-500 dark:text-slate-400">歌词</p>
            <p className="mt-2 text-lg font-bold text-zinc-950 dark:text-white">
              {profile.hasLyrics ? "已对齐" : "暂无"}
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-slate-400">
              {profile.hasLyrics
                ? `${profile.lyricNoteCount} 个字已落到音符`
                : "纯旋律谱"}
            </p>
          </div>
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-card p-5 dark:border-white/10 md:p-6">
          <div className="flex items-center gap-2">
            <SparklesIcon className="h-5 w-5 text-emerald-700 dark:text-emerald-300" />
            <h2 className="text-lg font-bold text-zinc-950 dark:text-white">练习要点</h2>
          </div>
          <ol className="mt-4 grid gap-3 md:grid-cols-3">
            {practiceTips.map((tip, index) => (
              <li
                key={tip}
                className="rounded-xl border border-emerald-900/10 bg-emerald-50/60 p-4 text-sm leading-6 text-emerald-950 dark:border-emerald-300/15 dark:bg-emerald-300/10 dark:text-emerald-50"
              >
                <span className="mb-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-700 text-xs font-bold text-white">
                  {index + 1}
                </span>
                <p>{tip}</p>
              </li>
            ))}
          </ol>
        </section>

        {fingeringNotes.length > 0 && (
          <section className="rounded-2xl border border-zinc-200 bg-card p-5 dark:border-white/10 md:p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-zinc-950 dark:text-white">
                  逐音指法速查 · {instrumentLabel} {keyLabel}
                </h2>
                <p className="mt-1 text-sm text-zinc-600 dark:text-slate-300">
                  本谱出现的 {profile.distinctNotes.length} 个音，按从低到高排列。练之前先确认每个音的按孔。
                </p>
              </div>
              <Link
                href="/tools/ocarina-fingering"
                className="text-sm text-emerald-800 underline-offset-4 hover:underline dark:text-emerald-300"
              >
                打开完整指法表
              </Link>
            </div>
            <div className="mt-4 grid grid-cols-4 gap-3 sm:grid-cols-6 lg:grid-cols-8">
              {fingeringNotes.map((note) => (
                <figure
                  key={`${note.value}-${note.hasHighDot ? "h" : ""}-${note.hasLowDot ? "l" : ""}`}
                  className="rounded-xl border border-zinc-200 bg-white p-2 text-center dark:border-white/10 dark:bg-white/[0.04]"
                >
                  <div className="flex h-14 items-center justify-center">
                    {note.url ? (
                      <Image
                        src={note.url}
                        alt={`${note.label} 指法`}
                        width={48}
                        height={48}
                        className="h-12 w-12 object-contain"
                        unoptimized
                      />
                    ) : (
                      <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                        缺指法
                      </span>
                    )}
                  </div>
                  <figcaption className="mt-1 text-xs font-semibold text-zinc-800 dark:text-slate-200">
                    {note.label}
                  </figcaption>
                  <p className="text-[11px] text-zinc-500 dark:text-slate-400">
                    ×{note.count}
                  </p>
                </figure>
              ))}
            </div>
            {active.missingNotes.length > 0 && (
              <p className="mt-3 text-xs leading-5 text-amber-700 dark:text-amber-300">
                注意：{missingLabels.join("、")} 在当前指法表里没有对应按法，建议换版本或换调。
              </p>
            )}
          </section>
        )}

        <section className="rounded-2xl border border-zinc-200 bg-card p-5 dark:border-white/10 md:p-6">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-zinc-950 dark:text-white">
                六孔还是十二孔？
              </h2>
              <p className="mt-1 text-sm leading-6 text-zinc-600 dark:text-slate-300">
                同一个调号下，两套指法的音域覆盖不同。下面按这首谱的实际音符计算，不是通用说法。
              </p>
            </div>
            <Link
              href="/tools/ocarina-range-checker"
              className="shrink-0 text-sm font-medium text-emerald-800 underline-offset-4 hover:underline dark:text-emerald-300"
            >
              查其他歌的音域 →
            </Link>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {(
              [
                {
                  instrumentType: "6-hole" as const,
                  missing: sixHoleMissing,
                  feature: "组合指法多，需要记孔位；体积小、方便携带。",
                  fit: "儿歌、短旋律、入门练习。",
                },
                {
                  instrumentType: "12-hole" as const,
                  missing: twelveHoleMissing,
                  feature: "孔位更直观，可用音域更宽。",
                  fit: "流行曲、影视配乐、完整旋律。",
                },
              ] as const
            ).map((item) => {
              const variant = findVariantFor(item.instrumentType);
              const isCurrent = active.instrumentType === item.instrumentType;
              const covered = item.missing.length === 0;

              return (
                <div
                  key={item.instrumentType}
                  className={`rounded-xl border p-4 ${
                    isCurrent
                      ? "border-emerald-700/40 bg-emerald-50/50 dark:border-emerald-300/25 dark:bg-emerald-300/10"
                      : "border-zinc-200 bg-white dark:border-white/10 dark:bg-white/[0.04]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-zinc-950 dark:text-white">
                      {getInstrumentShortLabel(item.instrumentType)}陶笛
                    </h3>
                    {isCurrent && (
                      <span className="rounded-full bg-emerald-700 px-2 py-0.5 text-[11px] font-semibold text-white">
                        当前版本
                      </span>
                    )}
                  </div>
                  <p
                    className={`mt-2 text-sm font-medium ${
                      covered
                        ? "text-emerald-800 dark:text-emerald-200"
                        : "text-amber-700 dark:text-amber-300"
                    }`}
                  >
                    {covered
                      ? `完整覆盖本谱音域（${formatFingeringSystemLabel(active.fingeringKey)}调指法）`
                      : `缺 ${item.missing.length} 个音：${item.missing
                          .map((note) => note.label)
                          .join("、")}`}
                  </p>
                  <p className="mt-2 text-xs leading-5 text-zinc-600 dark:text-slate-300">
                    {item.feature}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-zinc-600 dark:text-slate-300">
                    适合：{item.fit}
                  </p>
                  {!isCurrent && variant && variant.supported && (
                    <Link
                      href={variant.href}
                      className="mt-3 inline-flex text-sm font-medium text-emerald-800 underline-offset-4 hover:underline dark:text-emerald-300"
                    >
                      查看{variant.label}
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-card p-5 dark:border-white/10 md:p-6">
          <div className="flex items-center gap-2">
            <MusicIcon className="h-5 w-5 text-emerald-700 dark:text-emerald-300" />
            <h2 className="text-lg font-bold text-zinc-950 dark:text-white">
              来源与校对
            </h2>
          </div>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div className="flex gap-2">
              <dt className="shrink-0 text-zinc-500 dark:text-slate-400">制谱</dt>
              <dd className="text-zinc-900 dark:text-slate-100">
                {score.public_author_label || "匿名用户"}
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="shrink-0 text-zinc-500 dark:text-slate-400">公开时间</dt>
              <dd className="text-zinc-900 dark:text-slate-100">
                {formatDate(score.published_at)}
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="shrink-0 text-zinc-500 dark:text-slate-400">校对状态</dt>
              <dd className="text-amber-700 dark:text-amber-300">
                网友制谱，平台未逐音校对
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="shrink-0 text-zinc-500 dark:text-slate-400">数据版本</dt>
              <dd className="text-zinc-900 dark:text-slate-100">
                {normalizedDocument ? "v2" : "旧版"}
              </dd>
            </div>
          </dl>
          <p className="mt-4 text-xs leading-6 text-zinc-500 dark:text-slate-400">
            发现错音、节奏不对或指法标错？把「曲名 + 第几小节 + 哪个音」发到反馈邮箱，核对后会更新谱面。
          </p>
          <a
            href={`mailto:mehhco@163.com?subject=${encodeURIComponent(
              `【曲谱反馈】${score.title}（${active.label}）`
            )}`}
            className="mt-2 inline-flex text-sm font-medium text-emerald-800 underline-offset-4 hover:underline dark:text-emerald-300"
          >
            提交错音反馈
          </a>
        </section>

        {relatedScores.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-800 dark:text-emerald-300">
                  继续找谱
                </p>
                <h2 className="mt-1 text-2xl font-bold text-zinc-950 dark:text-white">
                  同孔数、同调号的公开乐谱
                </h2>
              </div>
              <Link
                href="/scores"
                className="shrink-0 text-sm text-emerald-800 underline-offset-4 hover:underline dark:text-emerald-300"
              >
                浏览乐谱广场
              </Link>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {relatedScores.map((related) => {
                const relatedSettings = getScoreSettings(related.document);
                const relatedNativeInstrument =
                  relatedSettings.instrumentType === "6-hole" ? "6-hole" : "12-hole";
                const relatedInstrument = getInstrumentShortLabel(
                  relatedNativeInstrument
                );
                const isConvertedRelated =
                  relatedNativeInstrument !== active.instrumentType;

                return (
                  <Link
                    key={related.score_id}
                    href={
                      isConvertedRelated
                        ? `/scores/${related.score_id}/${active.instrumentType}`
                        : `/scores/${related.score_id}`
                    }
                    className="group rounded-xl border border-zinc-200 bg-white p-5 transition-[border-color,transform,box-shadow] hover:-translate-y-0.5 hover:border-emerald-700 hover:shadow-md dark:border-white/10 dark:bg-white/[0.045]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <MusicIcon className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-300" />
                      <ArrowUpRightIcon className="h-4 w-4 text-zinc-400 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-emerald-700" />
                    </div>
                    <h3 className="mt-4 line-clamp-2 text-base font-semibold leading-6 text-zinc-950 group-hover:text-emerald-800 dark:text-white dark:group-hover:text-emerald-300">
                      {related.title}
                    </h3>
                    <p className="mt-3 text-xs text-zinc-500">
                      {relatedInstrument}陶笛 · 1=
                      {relatedSettings.keySignature || "C"}
                      {isConvertedRelated ? ` · 可转${instrumentLabel}` : ""} ·{" "}
                      {relatedSettings.timeSignature || "4/4"}
                    </p>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        <section className="grid gap-5 rounded-2xl border border-zinc-200 bg-[#fffdf6] p-5 md:grid-cols-[1fr_auto] md:items-center md:p-6 dark:border-white/10 dark:bg-white/[0.045]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-800 dark:text-emerald-300">
              把这份谱用起来
            </p>
            <h2 className="mt-2 text-xl font-bold text-zinc-950 dark:text-white">
              切指法图、跟练、导出，也可以自己做一份
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-slate-300">
              先用「逐音指法」核对换指位置，再用「演奏版」隐藏指法图专注看谱。需要讲义时导出图片，打印或投屏都能用。
            </p>
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <Link
                href={`/scores/instrument/${
                  active.instrumentType === "6-hole" ? "6-hole" : "12-hole"
                }`}
                className="rounded-full border border-emerald-900/15 bg-white px-3 py-1.5 font-medium text-emerald-900 transition-colors hover:border-emerald-700 dark:border-white/15 dark:bg-white/10 dark:text-emerald-100"
              >
                更多{instrumentLabel}陶笛谱
              </Link>
              <Link
                href={`/scores/key/${active.keySignature.toLowerCase()}`}
                className="rounded-full border border-emerald-900/15 bg-white px-3 py-1.5 font-medium text-emerald-900 transition-colors hover:border-emerald-700 dark:border-white/15 dark:bg-white/10 dark:text-emerald-100"
              >
                {keyLabel} 陶笛谱
              </Link>
              <Link
                href={`${active.href}?mode=teaching`}
                className="rounded-full border border-emerald-900/15 bg-white px-3 py-1.5 font-medium text-emerald-900 transition-colors hover:border-emerald-700 dark:border-white/15 dark:bg-white/10 dark:text-emerald-100"
              >
                教学版
              </Link>
              <Link
                href={`${active.href}?mode=performance`}
                className="rounded-full border border-emerald-900/15 bg-white px-3 py-1.5 font-medium text-emerald-900 transition-colors hover:border-emerald-700 dark:border-white/15 dark:bg-white/10 dark:text-emerald-100"
              >
                演奏版
              </Link>
            </div>
          </div>
          <Button asChild className="h-11 bg-emerald-700 px-5 text-white hover:bg-emerald-800">
            <Link href="/editor">
              制作我的陶笛谱
              <ArrowUpRightIcon className="h-4 w-4" />
            </Link>
          </Button>
        </section>
      </div>

      <footer className="mt-12 w-full border-t px-5 py-10 text-xs">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-5">
          <SiteOwnerContact align="center" />
          <SolfegeAudioCredit />
          <div className="flex items-center justify-center gap-8 text-center">
            <p>© {new Date().getFullYear()} Ocarinana · 陶笛谱生成器</p>
            <LazyThemeSwitcher />
          </div>
        </div>
      </footer>
    </main>
  );
}
