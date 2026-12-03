# 百度主动推送指南

> 2026-11-27 更新：推送目标改成「最近公开的乐谱页」，并给所有推送接口加了鉴权。

## 为什么改

原来的定时任务每天推 `lib/seo/public-routes.ts` 里那 20 个**固定静态页**。两个问题：

1. **推错了对象**：静态页发布后不再变动，反复推是纯浪费；而真正对应「歌名 + 陶笛谱」搜索需求的乐谱页（当时 30 个，还在增长）从来没被主动推送过。
2. **可能一直是推了个寂寞**：百度普通收录的日配额很低（旧文档里实测推完剩 `remain: 9`，即约 10 条/天）。一次推 20 个超过配额时百度会整批拒绝，等于每天推 0 条。

现在改成：**每天推最近公开的乐谱页，条数不超过配额。**

## 环境变量

| 变量 | 类型 | 说明 |
|---|---|---|
| `BAIDU_PUSH_SITE` | Config | 站点地址，如 `https://www.ocarinana.com` |
| `BAIDU_PUSH_TOKEN` | **Secret** | 百度站长平台「普通收录 → API 提交」里的 token |
| `BAIDU_PUSH_DAILY_LIMIT` | Config | 每天最多推几条，默认 `10`，上限 100 |
| `CRON_SECRET` | **Secret** | 定时任务鉴权，**必填**，32 位以上随机串 |

> `CRON_SECRET` 没配时，推送接口会返回 503 并拒绝所有请求——这是故意的。宁可停一天，也不要在线上留一个谁都能调、一调就烧配额的公开接口。

## 定时任务

`vercel.json`：

```json
{
  "crons": [{ "path": "/api/seo/auto-push", "schedule": "0 2 * * *" }]
}
```

`0 2 * * *` 是 **UTC 02:00 = 北京时间 10:00**。

Vercel 触发 cron 时会自动带上 `Authorization: Bearer $CRON_SECRET`，不需要额外配置。

改了 `vercel.json` 的 crons 必须重新部署才生效。

## 手动推送

所有接口都要带 `Authorization` 头。

**推最近公开的乐谱（每天定时任务跑的就是这个，GET）**

```bash
curl -H "Authorization: Bearer $CRON_SECRET" \
  https://www.ocarinana.com/api/seo/auto-push
```

**推全量静态页（POST，不带 body）**——首次建站或新增专题页时用一次即可

```bash
curl -X POST -H "Authorization: Bearer $CRON_SECRET" \
  https://www.ocarinana.com/api/seo/auto-push
```

> 一句话记法：**GET 推乐谱，POST 推静态页。**

```bash
curl -X POST -H "Authorization: Bearer $CRON_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"urls":["https://www.ocarinana.com/music-classroom/basic-music-theory"]}' \
  https://www.ocarinana.com/api/seo/auto-push
```

**推单个 URL**

```bash
curl -X POST -H "Authorization: Bearer $CRON_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"url":"https://www.ocarinana.com/shop"}' \
  https://www.ocarinana.com/api/seo/auto-push-single
```

## 响应格式

成功：

```json
{
  "success": true,
  "message": "成功推送 8 个URL，剩余配额：1",
  "pushed": 8,
  "failed": 0,
  "details": { "success": 8, "remain": 1 }
}
```

失败：

```json
{ "success": false, "message": "错误信息", "pushed": 0, "failed": 8 }
```

## 怎么确认它真的在跑

1. Vercel → 项目 → **Logs**，筛 `/api/seo/auto-push`
2. 看每天北京时间 10:00 左右那条记录的返回内容
3. 重点看两个数字：`成功推送 N 个URL` 和 `剩余配额 M`

如果看到 `over quota` 或 `HTTP error! status: 4xx`，说明 `BAIDU_PUSH_DAILY_LIMIT` 设大了，往下调。

如果看到 `CRON_SECRET 未配置`，回 Vercel 补这个环境变量再重新部署。

## 常见问题

**503 —— CRON_SECRET 未配置**
在 Vercel 新增 `CRON_SECRET`（Secret 类型）后重新部署。

**401 —— 未授权的推送请求**
手动调用时没带 `Authorization: Bearer <CRON_SECRET>`，或值不匹配。

**返回 over quota / 4xx**
当天配额用完了。等第二天，或把 `BAIDU_PUSH_DAILY_LIMIT` 调小。

**推送成功但没收录**
主动推送只加速发现，不保证收录。收录看的是页面质量——这也是为什么接下来要把曲库从 30 个页面做上去。

## 相关文件

| 文件 | 作用 |
|---|---|
| `vercel.json` | cron 定义 |
| `lib/seo/auto-push.ts` | 推送编排（推乐谱 / 推静态页） |
| `lib/seo/push-targets.ts` | 推多少条、URL 怎么拼 |
| `lib/seo/cron-auth.ts` | 定时任务鉴权 |
| `lib/seo/baidu-push.ts` | 调百度接口 |
| `lib/scores/public-list.ts` | 取最近公开乐谱的 id |
