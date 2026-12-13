import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicScoreDetail } from "@/components/scores/public-score-detail";
import type { ViewerDisplayPreset } from "@/components/public-score-viewer";
import { getPublicScoreView } from "@/lib/scores/public-score-view";
import {
  SCORE_VARIANT_SLUGS,
  isNativeVariantSlug,
  type ScoreVariantSlug,
} from "@/lib/scores/score-variants";
import { SITE_NAME, absoluteUrl } from "@/lib/seo/site";

interface PublicScoreVariantPageProps {
  params: Promise<{
    id: string;
    variant: string;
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

function isScoreVariantSlug(value: string): value is ScoreVariantSlug {
  return (SCORE_VARIANT_SLUGS as readonly string[]).includes(value);
}

export async function generateMetadata({
  params,
}: PublicScoreVariantPageProps): Promise<Metadata> {
  const { id, variant } = await params;

  if (!isScoreVariantSlug(variant)) {
    notFound();
  }

  const view = await getPublicScoreView(id, variant);

  // 在 generateMetadata 阶段收敛状态码，避免流式渲染导致的软 404
  if (!view) {
    notFound();
  }

  // 与原生孔数/调号相同的 slug 作为别名页渲染，canonical 收敛到基础页
  if (!view.active && !isNativeVariantSlug(variant, view.native)) {
    notFound();
  }

  const active = view.active ?? view.variants[0];
  const { score, profile } = view;
  const url = absoluteUrl(active.href);
  const indexable = active.supported && profile.noteCount > 0;
  const canonical = indexable ? url : absoluteUrl(`/scores/${score.score_id}`);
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
      canonical,
    },
    robots: indexable
      ? {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            "max-image-preview": "large",
            "max-snippet": -1,
          },
        }
      : {
          index: false,
          follow: true,
        },
  };
}

export default async function PublicScoreVariantPage({
  params,
  searchParams,
}: PublicScoreVariantPageProps) {
  const { id, variant } = await params;
  const query = await searchParams;

  if (!isScoreVariantSlug(variant)) {
    notFound();
  }

  const view = await getPublicScoreView(id, variant);

  if (!view) {
    notFound();
  }

  if (!view.active && !isNativeVariantSlug(variant, view.native)) {
    notFound();
  }

  const active = view.active ?? view.variants[0];

  return (
    <PublicScoreDetail
      score={view.score}
      activeKey={active.key}
      relatedScores={view.relatedScores}
      displayPreset={parseViewerPreset(query.mode)}
    />
  );
}
