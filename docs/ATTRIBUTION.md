# 渠道归因与主页推广链接

## 1. 主页简介里放短链

| 渠道 | 放进主页简介的链接 | 落地页 |
|---|---|---|
| 小红书 | `https://www.ocarinana.com/xhs` | `/scores` |
| 哔哩哔哩 | `https://www.ocarinana.com/bilibili` | `/` |

短链会 307 到落地页，并自动补上：

```
utm_source=xiaohongshu   (或 bilibili)
utm_medium=social
utm_campaign=bio
```

例：打开 `https://www.ocarinana.com/xhs`，地址栏最终是
`https://www.ocarinana.com/scores?utm_source=xiaohongshu&utm_medium=social&utm_campaign=bio`

**不要再把带 `?utm_...` 的长链接放进 bio**：小红书/B 站简介对长度和参数不友好，短链更稳，换落地页时只改 `lib/analytics/inbound-links.ts` 一处。

## 2. 归因是怎么落地的

1. 访客落地时 `AttributionCapture`（挂在根布局）解析 `utm_*` / 广告点击 id / 站外 referrer。
2. 首次归因写入 `oc_attr` cookie（90 天，只记首次，不被后续站内跳转覆盖）。
3. 注册时把归因写进 `user_metadata`，后台可按渠道统计注册数。
4. GA4 / 百度统计只负责流量侧；即使访客拒绝 Cookie，`oc_attr` 归因仍然可用（功能性数据，不生成用户标识）。

## 3. 验收步骤

1. 打开 `https://www.ocarinana.com/xhs`，确认地址栏带 `utm_source=xiaohongshu`。
2. 用无痕窗口走一遍「短链 → 注册」，到 Supabase 看该用户的 `raw_user_meta_data` 是否带 `source: xiaohongshu`。
3. GA4 → 报告 → 获取 → 流量获取，看会话来源/媒介是否出现 `xiaohongshu / social`。
4. 百度统计 → 来源分析 → 搜索词/外部链接，看来源域名。

## 4. 新增渠道时

1. 在 `lib/analytics/inbound-links.ts` 的 `inboundLinks` 里加一条（slug、source、medium、campaign、target）。
2. 在 `app/<slug>/route.ts` 建一个同构的 307 跳转路由。
3. 在浏览器打开短链，确认 `utm_*` 齐全后，再把短链放进对应主页简介。
