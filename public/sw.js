// Ocarinana service worker
// Version: 1.2.0
//
// 说明：
// - /sw.js 必须保持公开，登录中间件不能重定向它，否则浏览器会拒绝注册。
// - 只缓存公开静态资源和节拍器 / 调音器页面，不缓存 API 响应和账号私有页面。
// - 页面缓存由工具页的 OfflineToolWarmer 主动触发，并且用匿名请求获取，
//   避免把登录态导航写入离线缓存。

const VERSION = 'v1.2.0';
const STATIC_CACHE = `ocarinana-static-${VERSION}`;
const TOOL_CACHE = `ocarinana-tools-${VERSION}`;

const STATIC_ASSETS = [
  '/favicon.ico',
  '/manifest.json',
  '/icon.png',
  '/icon-192.png',
  '/icon-maskable-512.png',
];

const OFFLINE_TOOL_PAGES = new Set([
  '/tools/metronome',
  '/tools/ocarina-tuner',
]);

const PUBLIC_STATIC_PREFIXES = ['/_next/static/', '/webfile/static/'];
const PUBLIC_STATIC_FILES = new Set(STATIC_ASSETS);

function isPublicStaticPath(pathname) {
  return (
    PUBLIC_STATIC_PREFIXES.some((prefix) => pathname.startsWith(prefix)) ||
    PUBLIC_STATIC_FILES.has(pathname)
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);

      // 单个资源 404 或暂时不可用不应该让整个 Service Worker 安装失败。
      await Promise.allSettled(STATIC_ASSETS.map((asset) => cache.add(asset)));
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();

      await Promise.all(
        keys
          .filter(
            (name) =>
              name.startsWith('ocarinana-') &&
              name !== STATIC_CACHE &&
              name !== TOOL_CACHE
          )
          .map((name) => caches.delete(name))
      );

      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  if (url.origin !== self.location.origin) return;

  if (isPublicStaticPath(url.pathname)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (request.mode === 'navigate' && OFFLINE_TOOL_PAGES.has(url.pathname)) {
    event.respondWith(networkFirstToolPage(request));
  }
});

async function cacheFirst(request) {
  const cachedResponse = await caches.match(request);

  if (cachedResponse) return cachedResponse;

  try {
    const networkResponse = await fetch(request);

    if (networkResponse.ok && !networkResponse.redirected) {
      const cache = await caches.open(STATIC_CACHE);
      await cache.put(request, networkResponse.clone());
    }

    return networkResponse;
  } catch {
    return new Response('Offline', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}

async function networkFirstToolPage(request) {
  try {
    // 在线时始终取最新页面；离线时回退到 OfflineToolWarmer 缓存的匿名 HTML。
    return await fetch(request);
  } catch {
    const cache = await caches.open(TOOL_CACHE);
    const cached = await cache.match(request, { ignoreVary: true });

    if (cached) return cached;

    return new Response('Offline', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}

async function warmToolCache(pagePath, assetUrls) {
  const result = {
    page: typeof pagePath === 'string' ? pagePath : null,
    pageCached: false,
    assetsCached: 0,
    assetsFailed: 0,
  };

  const pageUrl =
    typeof pagePath === 'string'
      ? new URL(pagePath, self.location.origin)
      : null;

  if (pageUrl && OFFLINE_TOOL_PAGES.has(pageUrl.pathname)) {
    try {
      const response = await fetch(pageUrl.href, {
        credentials: 'omit',
        headers: { Accept: 'text/html' },
      });

      if (response.ok && !response.redirected) {
        const cache = await caches.open(TOOL_CACHE);
        await cache.put(pageUrl.pathname, response.clone());
        result.pageCached = true;
      }
    } catch {
      // 首次访问网络抖动时不阻塞工具本身；下次联网访问会再尝试。
    }
  }

  const assets = Array.isArray(assetUrls) ? [...new Set(assetUrls)] : [];
  const staticCache = await caches.open(STATIC_CACHE);

  await Promise.allSettled(
    assets.map(async (assetUrl) => {
      try {
        const url = new URL(assetUrl, self.location.origin);

        if (
          url.origin !== self.location.origin ||
          !isPublicStaticPath(url.pathname)
        ) {
          return;
        }

        const response = await fetch(url.href, { credentials: 'omit' });

        if (!response.ok || response.redirected) {
          throw new Error(`HTTP ${response.status}`);
        }

        await staticCache.put(url.pathname + url.search, response.clone());
        result.assetsCached += 1;
      } catch {
        result.assetsFailed += 1;
      }
    })
  );

  return result;
}

self.addEventListener('message', (event) => {
  const data = event.data;

  if (!data) return;

  if (data.type === 'SKIP_WAITING') {
    void self.skipWaiting();
    return;
  }

  if (data.type === 'WARM_TOOL_CACHE') {
    const { page, assets } = data.payload ?? {};

    event.waitUntil(
      warmToolCache(page, assets)
        .then((result) => {
          event.source?.postMessage({
            type: 'TOOL_CACHE_READY',
            payload: result,
          });
        })
        .catch(() => {
          event.source?.postMessage({
            type: 'TOOL_CACHE_READY',
            payload: {
              page,
              pageCached: false,
              assetsCached: 0,
              assetsFailed: 0,
            },
          });
        })
    );
    return;
  }

  // 兼容旧的工具函数 cacheUrls()，只接受公开静态资源。
  if (data.type === 'CACHE_URLS' && Array.isArray(data.payload)) {
    event.waitUntil(cacheUrls(data.payload));
  }
});

async function cacheUrls(urls) {
  const cache = await caches.open(STATIC_CACHE);

  await Promise.allSettled(
    urls.map(async (url) => {
      try {
        const target = new URL(url, self.location.origin);

        if (
          target.origin !== self.location.origin ||
          !isPublicStaticPath(target.pathname)
        ) {
          return;
        }

        const response = await fetch(target.href, { credentials: 'omit' });

        if (response.ok && !response.redirected) {
          await cache.put(target.pathname + target.search, response.clone());
        }
      } catch {
        // 忽略单个资源失败。
      }
    })
  );
}
