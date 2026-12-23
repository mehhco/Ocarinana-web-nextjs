import type { Metadata } from "next";
import Link from "next/link";
import { AppNav } from "@/components/app-nav";
import { PendingLink } from "@/components/pending-link";
import { PendingSubmitButton } from "@/components/pending-submit-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EyeIcon, MusicIcon, SearchIcon } from "@/components/ui/icons";
import { LazyThemeSwitcher } from "@/components/lazy-components";
import { BreadcrumbSchema } from "@/components/seo/structured-data";
import { createClient } from "@/lib/supabase/server";
import { hasTonalityChanges } from "@/lib/editor/tonality";
import type { ScoreDocument } from "@/lib/editor/types";
import { getInstrumentSearchFilter } from "@/lib/scores/instrument-search";
import { SiteOwnerContact } from "../site-owner-contact";
import {
  SITE_NAME,
  absoluteUrl,
  defaultOpenGraphImage,
  siteUrl,
} from "@/lib/seo/site";

export async function generateMetadata({
  searchParams,
}: ScoresSquarePageProps): Promise<Metadata> {
  const params = await searchParams;
  const query = (params.q || "").trim();
  const instrument = params.instrument;
  const key = params.key;

  // 带筛选条件的广场页是同一份内容的不同视图，把权重归并到对应的落地页。
  let canonical = absoluteUrl("/scores");

  if (!query && (instrument === "6-hole" || instrument === "12-hole")) {
    canonical = absoluteUrl(`/scores/instrument/${instrument}`);
  } else if (!query && key && ["C", "F", "G"].includes(key)) {
    canonical = absoluteUrl(`/scores/key/${key.toLowerCase()}`);
  }

  return {
    title: "乐谱广场 - 陶笛数字简谱分享",
    description: "浏览 Ocarinana 用户公开分享的六孔、十二孔陶笛数字简谱，按曲名、陶笛类型、调号和拍号筛选，在线预览谱面与指法图。",
    keywords: [
      "陶笛谱分享",
      "陶笛乐谱",
      "陶笛数字简谱",
      "六孔陶笛谱",
      "十二孔陶笛谱",
      "陶笛曲谱",
    ],
    openGraph: {
      title: "乐谱广场 - Ocarinana",
      description: "浏览公开分享的陶笛数字简谱，按陶笛类型、调号和拍号快速筛选。",
      type: "website",
      url: canonical,
      siteName: SITE_NAME,
      images: [
        {
          url: absoluteUrl(defaultOpenGraphImage),
          width: 1200,
          height: 630,
          alt: "Ocarinana 乐谱广场",
        },
      ],
    },
    alternates: {
      canonical,
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
  };
}

interface ScoresSquarePageProps {
  searchParams: Promise<{
    q?: string;
    instrument?: string;
    key?: string;
    time?: string;
    sort?: string;
    page?: string;
  }>;
}

const PAGE_SIZE = 12;
const INSTRUMENT_OPTIONS = [
  { value: "12-hole", label: "十二孔" },
  { value: "6-hole", label: "六孔" },
];
const KEY_OPTIONS = ["C", "F", "G"];
const TIME_OPTIONS = ["2/4", "3/4", "4/4", "6/8", "9/8", "12/8"];
const SORT_OPTIONS = [
  { value: "published", label: "最新公开" },
  { value: "updated", label: "最近更新" },
  { value: "title", label: "标题" },
];

function formatDate(value: string | null | undefined): string {
  if (!value) return "未知时间";
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(value));
}

function createPageHref(params: Record<string, string | undefined>, page: number): string {
  const search = new URLSearchParams();

  Object.entries({ ...params, page: String(page) }).forEach(([key, value]) => {
    if (value && value !== "all" && !(key === "page" && value === "1")) {
      search.set(key, value);
    }
  });

  const query = search.toString();
  return query ? `/scores?${query}` : "/scores";
}

export default async function ScoresSquarePage({ searchParams }: ScoresSquarePageProps) {
  const params = await searchParams;
  const q = (params.q || "").trim();
  const instrument = params.instrument || "all";
  const key = params.key || "all";
  const time = params.time || "all";
  const sort = params.sort || "published";
  const page = Math.max(1, Number.parseInt(params.page || "1", 10) || 1);
  const offset = (page - 1) * PAGE_SIZE;
  const matchedInstrument =
    instrument === "6-hole" || instrument === "12-hole" ? instrument : null;
  const matchedInstrumentLabel =
    matchedInstrument === "6-hole" ? "六孔" : matchedInstrument === "12-hole" ? "十二孔" : null;

  const supabase = await createClient();
  const authPromise = supabase.auth.getClaims();
  let query = supabase
    .from("scores")
    .select("score_id, title, document, updated_at, published_at, public_author_label", { count: "exact" })
    .eq("is_public", true);

  if (q) {
    query = query.ilike("title", `%${q}%`);
  }

  if (instrument === "6-hole" || instrument === "12-hole") {
    query = query.or(getInstrumentSearchFilter(instrument));
  }

  if (key !== "all") {
    query = query.eq("document->settings->>keySignature", key);
  }

  if (time !== "all") {
    query = query.eq("document->settings->>timeSignature", time);
  }

  if (sort === "updated") {
    query = query.order("updated_at", { ascending: false });
  } else if (sort === "title") {
    query = query.order("title", { ascending: true });
  } else {
    query = query.order("published_at", { ascending: false, nullsFirst: false });
  }

  const [authResult, scoresResult] = await Promise.all([
    authPromise,
    query.range(offset, offset + PAGE_SIZE - 1),
  ]);
  const { data, error, count } = scoresResult;
  const createScoreHref = authResult.data?.claims?.sub ? "/protected/editor/v2/new" : "/editor";
  const total = count || 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <main className="min-h-screen flex flex-col bg-background">
      <BreadcrumbSchema
        items={[
          { name: "首页", url: siteUrl },
          { name: "乐谱广场", url: absoluteUrl("/scores") },
        ]}
      />
      <AppNav currentPath="/scores" />

      <div className="flex-1 w-full max-w-6xl mx-auto px-5 py-8 space-y-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="text-3xl font-bold">乐谱广场</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              浏览用户主动公开分享的六孔和十二孔陶笛数字简谱。
            </p>
          </div>
          <Button asChild variant="outline">
            <PendingLink href={createScoreHref} pendingText="打开中..." showPendingSpinner>
              创作新乐谱
            </PendingLink>
          </Button>
        </div>

        <form className="grid gap-3 rounded-lg border bg-card p-4 md:grid-cols-[1fr_140px_140px_140px_140px_auto]">
          <div className="relative">
            <SearchIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input name="q" defaultValue={q} placeholder="搜索乐谱标题..." className="pl-9" />
          </div>
          <Select name="instrument" defaultValue={instrument}>
            <SelectTrigger>
              <SelectValue placeholder="全部陶笛" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部陶笛</SelectItem>
              {INSTRUMENT_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select name="key" defaultValue={key}>
            <SelectTrigger>
              <SelectValue placeholder="全部调号" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部调号</SelectItem>
              {KEY_OPTIONS.map((option) => (
                <SelectItem key={option} value={option}>
                  1={option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select name="time" defaultValue={time}>
            <SelectTrigger>
              <SelectValue placeholder="全部拍号" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部拍号</SelectItem>
              {TIME_OPTIONS.map((option) => (
                <SelectItem key={option} value={option}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select name="sort" defaultValue={sort}>
            <SelectTrigger>
              <SelectValue placeholder="排序" />
            </SelectTrigger>
            <SelectContent>
              {SORT_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <PendingSubmitButton loadingText="筛选中...">筛选</PendingSubmitButton>
        </form>

        <nav aria-label="常用分类" className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">常用分类</span>
          {[
            { href: "/scores/instrument/6-hole", label: "六孔陶笛谱" },
            { href: "/scores/instrument/12-hole", label: "十二孔陶笛谱" },
            { href: "/scores/key/c", label: "1=C 陶笛谱" },
            { href: "/scores/key/f", label: "1=F 陶笛谱" },
            { href: "/scores/key/g", label: "1=G 陶笛谱" },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-full border border-zinc-200 bg-white px-3 py-1 text-xs font-medium text-zinc-700 transition-colors hover:border-emerald-600 hover:text-emerald-800 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {error ? (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-6 text-sm text-destructive">
            加载公开乐谱失败，请稍后重试。
          </div>
        ) : total === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border py-20 text-center">
            <div className="rounded-full bg-muted p-6">
              <MusicIcon className="h-12 w-12 text-muted-foreground" />
            </div>
            <h2 className="mt-5 text-xl font-semibold">还没有匹配的公开乐谱</h2>
            <p className="mt-2 text-sm text-muted-foreground">换个关键词或筛选条件试试。</p>
          </div>
        ) : (
          <>
            <div className="text-sm text-muted-foreground">共找到 {total} 首公开乐谱</div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {(data || []).map((score) => {
                const settings = score.document?.settings || {};
                const nativeInstrument = settings.instrumentType === "6-hole" ? "6-hole" : "12-hole";
                const instrumentLabel = nativeInstrument === "6-hole" ? "六孔" : "十二孔";
                const isConverted =
                  matchedInstrument !== null && matchedInstrument !== nativeInstrument;
                const detailHref = isConverted
                  ? `/scores/${score.score_id}/${matchedInstrument}`
                  : `/scores/${score.score_id}`;
                const hasKeyChanges = hasTonalityChanges(score.document as Partial<ScoreDocument> | null);

                return (
                  <Card key={score.score_id} className="transition-shadow hover:shadow-lg">
                    <CardHeader className="pb-3">
                      <CardTitle className="line-clamp-2 text-lg leading-snug">
                        <Link href={detailHref} className="hover:text-emerald-600">
                          {score.title}
                        </Link>
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline">
                          {isConverted ? `${instrumentLabel}原谱` : instrumentLabel}
                        </Badge>
                        {isConverted && matchedInstrumentLabel && (
                          <Badge variant="secondary">可转{matchedInstrumentLabel}</Badge>
                        )}
                        <Badge variant="secondary">1={settings.keySignature || "C"}</Badge>
                        {hasKeyChanges && <Badge variant="outline">含转调</Badge>}
                        <Badge variant="outline">{settings.timeSignature || "4/4"}</Badge>
                      </div>
                      <div className="space-y-1 text-xs text-muted-foreground">
                        <div>作者：{score.public_author_label || "匿名用户"}</div>
                        <div>公开于：{formatDate(score.published_at)}</div>
                      </div>
                      <Button asChild size="sm" className="w-full">
                        <PendingLink href={detailHref} pendingText="打开中..." showPendingSpinner>
                          <EyeIcon className="h-4 w-4" />
                          {isConverted && matchedInstrumentLabel
                            ? `查看${matchedInstrumentLabel}版`
                            : "查看乐谱"}
                        </PendingLink>
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 pt-4">
                {page <= 1 ? (
                  <Button variant="outline" size="sm" disabled>
                    上一页
                  </Button>
                ) : (
                  <Button asChild variant="outline" size="sm">
                    <PendingLink href={createPageHref({ q, instrument, key, time, sort }, page - 1)} pendingText="加载中...">
                      上一页
                    </PendingLink>
                  </Button>
                )}
                <span className="text-sm text-muted-foreground">
                  第 {page} / {totalPages} 页
                </span>
                {page >= totalPages ? (
                  <Button variant="outline" size="sm" disabled>
                    下一页
                  </Button>
                ) : (
                  <Button asChild variant="outline" size="sm">
                    <PendingLink href={createPageHref({ q, instrument, key, time, sort }, page + 1)} pendingText="加载中...">
                      下一页
                    </PendingLink>
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </div>

      <footer className="mt-12 w-full border-t px-5 py-10 text-xs">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-5">
          <SiteOwnerContact align="center" />
          <div className="flex items-center justify-center gap-8 text-center">
            <p>© {new Date().getFullYear()} Ocarinana · 陶笛谱生成器</p>
            <LazyThemeSwitcher />
          </div>
        </div>
      </footer>
    </main>
  );
}
