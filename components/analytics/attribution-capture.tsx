"use client";

import { useEffect } from "react";
import { captureAttribution } from "@/lib/analytics/attribution";

/**
 * 落地时记录一次归因。
 *
 * 挂在根布局上，只在首次挂载（即真实落地页）执行一次。
 * 这里刻意不用 useSearchParams：根布局套 Suspense 会拖累全站首屏，
 * 而 window.location 在 effect 里已经能拿到同一份信息。
 */
export function AttributionCapture() {
  useEffect(() => {
    captureAttribution();
  }, []);

  return null;
}
