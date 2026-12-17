import { updateSession } from "@/lib/supabase/middleware";
import { type NextRequest } from "next/server";

export async function middleware(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - images - .svg, .png, .jpg, .jpeg, .gif, .webp
     * - audio - .mp3, .ogg, .wav, .m4a, .aac, .flac
     * - baidu verification files - baidu_verify_*.html
     * - service worker - sw.js
     * Feel free to modify this pattern to include more paths.
     */
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js$|baidu_verify_.*\\.html|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp3|ogg|wav|m4a|aac|flac)$).*)",
  ],
};
