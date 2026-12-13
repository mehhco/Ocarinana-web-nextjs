import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicScoreDetail } from "@/components/scores/public-score-detail";
import type { ViewerDisplayPreset } from "@/components/public-score-viewer";
import { getPublicScoreView } from "@/lib/scores/public-score-view";
import { SITE_NAME, absoluteUrl } from "@/lib/seo/site";

interface PublicScorePageProps {
  params: Promise<{
    id: string;
  }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function parseViewerPreset(value: string | string[] | undefined): ViewerDisplayPreset {
  const mode = Array.isArray(value) ? value[0] : value;

  if (mode === "teaching" || mode === "performance") {
    return mode;
  }

  return "native";
}

export async function generateMetadata({
  params,
}: PublicScorePageProps): Promise<Metadata> {
  const { id } = await params;
  const view = await getPublicScoreView(id, "native");

  // 在 generateMetadata 阶段抛 404，避免流式渲染先把 200 状态发出去（软 404）
  if (!view || !view.active) {
    notFound();
  }

  const { score, active } = view;
  const url = absoluteUrl(active.href);
  const ogImage = absoluteUrl(`/scores/${score.score_id}/og`);

  return {
    title: active.seoTitle,
    description: active.seoDescription,
    keywords: active.keywords,
    openGraph: {
      title: active.seoTitle,
      description: active.seoDescription,
      type: "article",
      locale: "zh_CN",
      url,
      siteName: SITE_NAME,
      publishedTime: score.published_at || undefined,
      modifiedTime: score.updated_at || undefined,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: active.seoTitle,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: active.seoTitle,
      description: active.seoDescription,
      images: [ogImage],
    },
    alternates: {
      canonical: url,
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

export default async function PublicScorePage({
  params,
  searchParams,
}: PublicScorePageProps) {
  const { id } = await params;
  const query = await searchParams;
  const view = await getPublicScoreView(id, "native");

  if (!view || !view.active) {
    notFound();
  }

  return (
    <PublicScoreDetail
      score={view.score}
      activeKey="native"
      relatedScores={view.relatedScores}
      displayPreset={parseViewerPreset(query.mode)}
    />
  );
}
