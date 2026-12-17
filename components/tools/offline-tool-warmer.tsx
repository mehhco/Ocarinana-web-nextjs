"use client";

import { useEffect } from "react";

const CACHEABLE_PATH_PREFIXES = ["/_next/static/", "/webfile/static/"];
const PUBLIC_STATIC_FILES = new Set([
  "/favicon.ico",
  "/manifest.json",
  "/icon.png",
  "/icon-192.png",
  "/icon-maskable-512.png",
]);

function isPublicStaticPath(pathname: string): boolean {
  return (
    CACHEABLE_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix)) ||
    PUBLIC_STATIC_FILES.has(pathname)
  );
}

function getCacheableAssetPath(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl, window.location.origin);

    if (url.origin !== window.location.origin) return null;
    if (!isPublicStaticPath(url.pathname)) return null;

    return url.pathname + url.search;
  } catch {
    return null;
  }
}

function collectPageAssets(): string[] {
  const assets = new Set<string>();

  for (const entry of performance.getEntriesByType("resource")) {
    if (!("name" in entry)) continue;

    const asset = getCacheableAssetPath(String(entry.name));

    if (asset) assets.add(asset);
  }

  document
    .querySelectorAll<HTMLScriptElement>("script[src], link[href]")
    .forEach((element) => {
      const rawUrl = element.getAttribute("src") ?? element.getAttribute("href");

      if (!rawUrl) return;

      const asset = getCacheableAssetPath(rawUrl);

      if (asset) assets.add(asset);
    });

  return [...assets];
}

function waitForWindowLoad(): Promise<void> {
  if (document.readyState === "complete") return Promise.resolve();

  return new Promise((resolve) => {
    const timer = window.setTimeout(resolve, 2500);

    window.addEventListener(
      "load",
      () => {
        window.clearTimeout(timer);
        resolve();
      },
      { once: true }
    );
  });
}

/**
 * 在节拍器 / 调音器首次联网打开后，把当前页面 HTML 和已加载的静态资源
 * 交给 Service Worker 缓存，之后即使断网也能重载本页。
 *
 * 这个组件不渲染任何内容；Service Worker 注册由全局 ServiceWorkerRegister 负责。
 */
export function OfflineToolWarmer() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    let cancelled = false;

    const prepare = async () => {
      try {
        const timeout = new Promise<null>((resolve) => {
          window.setTimeout(() => resolve(null), 20000);
        });
        const registration = await Promise.race([
          navigator.serviceWorker.ready,
          timeout,
        ]);

        if (!registration || cancelled) return;

        await waitForWindowLoad();

        if (cancelled) return;

        // 等一小段时间，让 Next.js 的页面 chunk 和字体请求完成后再收集。
        await new Promise((resolve) => window.setTimeout(resolve, 500));

        if (cancelled) return;

        const worker = registration.active;

        if (!worker) return;

        worker.postMessage({
          type: "WARM_TOOL_CACHE",
          payload: {
            page: window.location.pathname,
            assets: collectPageAssets(),
          },
        });
      } catch {
        // 离线缓存失败不影响工具本身。
      }
    };

    void prepare();

    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}
