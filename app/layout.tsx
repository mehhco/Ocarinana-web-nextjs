import type { Metadata } from "next";
import { ThemeProvider } from "next-themes";
import { ToastProvider } from "@/components/providers/toast-provider";
import { CookieConsent } from "@/components/cookie-consent";
import { ErrorBoundary } from "@/components/error-boundary";
import { GoogleAnalytics } from "@/components/analytics/google-analytics";
import { BaiduAnalytics } from "@/components/analytics/baidu-analytics";
import { AttributionCapture } from "@/components/analytics/attribution-capture";
import { ServiceWorkerRegister } from "@/components/service-worker-register";
import { ResourceHints, COMMON_RESOURCE_HINTS } from "@/components/resource-hints";
import {
  SITE_NAME,
  absoluteUrl,
  defaultKeywords,
  defaultOpenGraphImage,
  defaultSocialImageHeight,
  defaultSocialImageWidth,
  defaultTwitterImage,
  siteDescription,
  siteUrl,
} from "@/lib/seo/site";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  applicationName: SITE_NAME,
  title: {
    default: "Ocarinana - 在线陶笛谱生成器与数字简谱编辑器",
    template: `%s | ${SITE_NAME}`,
  },
  description: siteDescription,
  keywords: defaultKeywords,
  authors: [{ name: `${SITE_NAME} Team` }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  category: "music",
  classification: "MusicApplication",
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  openGraph: {
    type: "website",
    locale: "zh_CN",
    url: siteUrl,
    title: "Ocarinana - 在线陶笛谱生成器与数字简谱编辑器",
    description: siteDescription,
    siteName: SITE_NAME,
    images: [
      {
        url: absoluteUrl(defaultOpenGraphImage),
        width: defaultSocialImageWidth,
        height: defaultSocialImageHeight,
        alt: "Ocarinana 在线陶笛谱生成器",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Ocarinana - 在线陶笛谱生成器",
    description: siteDescription,
    images: [absoluteUrl(defaultTwitterImage)],
    creator: "@ocarinana",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    // /favicon.ico 由 app/ 目录的文件约定自动输出（内含 16/32/48/64 多尺寸），
    // 这里补一张高分屏 PNG 与 iOS 主屏图标，避免重复声明 favicon。
    icon: [{ url: "/icon.png", type: "image/png", sizes: "512x512" }],
    shortcut: "/favicon.ico",
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  manifest: "/manifest.json",
  alternates: {
    canonical: siteUrl,
  },
  other: {
    // 搜索引擎站长平台验证。两个都是可选的，没配环境变量就不输出 meta。
    ...(process.env.NEXT_PUBLIC_BAIDU_SITE_VERIFICATION
      ? { "baidu-site-verification": process.env.NEXT_PUBLIC_BAIDU_SITE_VERIFICATION }
      : {}),
    ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
      ? { "google-site-verification": process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION }
      : {}),
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className="antialiased">
        <ErrorBoundary>
          <ThemeProvider
            attribute="class"
            defaultTheme="light"
            disableTransitionOnChange
          >
            {children}
            <ToastProvider />
            <CookieConsent />
            <AttributionCapture />
          </ThemeProvider>
        </ErrorBoundary>

        {process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID && (
          <GoogleAnalytics gaId={process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID} />
        )}
        {process.env.NEXT_PUBLIC_BAIDU_ANALYTICS_ID && (
          <BaiduAnalytics baiduId={process.env.NEXT_PUBLIC_BAIDU_ANALYTICS_ID} />
        )}

        <ServiceWorkerRegister />
        <ResourceHints {...COMMON_RESOURCE_HINTS} />
      </body>
    </html>
  );
}
