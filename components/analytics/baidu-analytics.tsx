"use client";

import Script from "next/script";

interface BaiduAnalyticsProps {
  baiduId: string;
}

/**
 * 百度统计：面向国内访客的匿名访问统计。
 *
 * 不依赖 Cookie 同意横幅：国内访问统计默认开启，用户可通过浏览器设置或隐私模式拒绝。
 * Google Analytics 仍然只在用户接受 Cookie 后加载，见 google-analytics.tsx。
 * 两处策略差异已同步到 Cookie 政策文案。
 */
export function BaiduAnalytics({ baiduId }: BaiduAnalyticsProps) {
  if (!baiduId || process.env.NODE_ENV !== "production") {
    return null;
  }

  return (
    <Script
      id="baidu-analytics"
      strategy="afterInteractive"
      dangerouslySetInnerHTML={{
        __html: `
          var _hmt = _hmt || [];
          (function() {
            var hm = document.createElement("script");
            hm.src = "https://hm.baidu.com/hm.js?${baiduId}";
            var s = document.getElementsByTagName("script")[0]; 
            s.parentNode.insertBefore(hm, s);
          })();
        `,
      }}
    />
  );
}
