import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { applyDevelopmentDocumentCacheReset } from "@/lib/cache/static-asset-cache";
import { inboundLinks } from "@/lib/analytics/inbound-links";
import { hasEnvVars } from "../utils";

const PUBLIC_PATH_PREFIXES = [
  "/auth",
  "/editor",
  "/en",
  "/legal",
  "/music-classroom",
  "/scores",
  "/shop",
  "/tools",
];

const PUBLIC_PATHS = new Set([
  "/",
  "/robots.txt",
  "/sitemap.xml",
  "/manifest.json",
  "/sw.js",
  "/baidu-site-verification",
  // 站外主页短链必须匿名可访问：登录墙会直接把新访客挡在门外，
  // 顺带把 utm 也丢掉。这里从 inboundLinks 派生，新增渠道不用再改中间件。
  ...inboundLinks.map((link) => `/${link.slug}`),
]);

function isPublicPath(pathname: string) {
  return (
    PUBLIC_PATHS.has(pathname) ||
    PUBLIC_PATH_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
  );
}

export async function updateSession(request: NextRequest) {
  const isApiPath = request.nextUrl.pathname.startsWith("/api/");

  if (request.nextUrl.pathname.includes("baidu_verify_") && request.nextUrl.pathname.endsWith(".html")) {
    const response = NextResponse.next({
      request,
    });
    applyDevelopmentDocumentCacheReset(
      response.headers,
      process.env.NODE_ENV === "production",
      request.headers.get("accept")
    );
    return response;
  }

  let supabaseResponse = NextResponse.next({
    request,
  });

  if (!hasEnvVars) {
    applyDevelopmentDocumentCacheReset(
      supabaseResponse.headers,
      process.env.NODE_ENV === "production",
      request.headers.get("accept")
    );
    return supabaseResponse;
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_OR_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Keep this call immediately after client creation so Supabase can refresh
  // stale cookies before Server Components or API handlers read auth state.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims;

  if (!isApiPath && !isPublicPath(request.nextUrl.pathname) && !user) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/login";
    return NextResponse.redirect(url);
  }

  applyDevelopmentDocumentCacheReset(
    supabaseResponse.headers,
    process.env.NODE_ENV === "production",
    request.headers.get("accept")
  );
  return supabaseResponse;
}
