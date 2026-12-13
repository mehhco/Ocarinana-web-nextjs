# 曲谱版本页（Variant）实现说明

> 2026-12 新增。对应增长动作「一曲多版本」：同一首公开曲谱，按孔数与调号拆成多个可收录页面。

## 1. URL 结构

| URL | 含义 | 索引策略 |
|---|---|---|
| `/scores/{id}` | 原生版本（作者创建时的孔数 + 调号） | 可收录，canonical 指向自己 |
| `/scores/{id}/6-hole` | 六孔版（保持原生调号） | 可收录；与原版重复时渲染同一内容，canonical 收敛到基础页 |
| `/scores/{id}/12-hole` | 十二孔版（保持原生调号） | 同上 |
| `/scores/{id}/1-c` `/1-f` `/1-g` | 调号版（保持原生孔数） | 同上 |
| `/scores/{id}?mode=teaching` | 教学版（默认显示指法图） | 仅交互预设，canonical 指向无参数 URL |
| `/scores/{id}?mode=performance` | 演奏版（默认隐藏指法图/歌词） | 同上 |

规则：

- slug 与原生组合相同（例如六孔 C 调曲谱访问 `/6-hole` 或 `/1-c`）→ 作为基础页的别名渲染，canonical 指向 `/scores/{id}`。不做 302/308，是因为 App Router 在 `app/scores/loading.tsx` 的流式边界下会把重定向降级成 200 + meta refresh，反而不如 canonical 干净。
- 目标指法表缺失任意一个音 → 页面照常渲染并给出缺音提示，但 `robots: noindex`、canonical 指向基础页，且**不出现在版本切换行里**（只保留直链访问能力）。
- 旧版/空谱（`noteCount = 0`）的版本页不进入 sitemap。
- 不存在的曲谱 ID 会返回带 `noindex` 的 404 内容，但受流式边界影响 HTTP 状态仍可能是 200（软 404），后续可移除 `/scores` 的 loading 边界来换回真实 404。

## 2. 数据与渲染

数字简谱不随孔数/调号变化，变的是 `document.settings`：

```ts
{
  instrumentType: '6-hole' | '12-hole',
  keySignature: 'C' | 'F' | 'G',
}
```

版本页把 settings 覆盖后交给 `PublicScoreViewer`，谱面音符、歌词、段落原样保留，指法图与音高按新 settings 渲染。

核心模块：

- `lib/scores/score-variants.ts`：纯函数。解析 slug、统计音域/音符/歌词、检查指法覆盖、生成 SEO 文案。
- `lib/scores/public-score.ts`：公开曲谱与相关曲目查询；相关曲目按「同孔数同调号 → 同孔数 → 最新」三级回退，并按标题去重。
- `lib/scores/public-score-view.ts`：页面共享数据视图（React `cache`）。
- `components/scores/public-score-detail.tsx`：详情页模板（版本切换、练习要点、逐音指法速查、六孔/十二孔对比、来源与校对、相关曲目）。
- `app/scores/[id]/page.tsx`：基础页。
- `app/scores/[id]/[variant]/page.tsx`：版本页。

## 3. 模板包含的 8 个模块

1. 曲目速览（孔数、调号、拍号、速度、音符数、小节数、音域）
2. 版本切换（可收录组合 + 缺音提示）
3. 谱面（支持教学/演奏预设）
4. 练习要点（最高音所在小节、调号指法提醒、附点/短时值提醒）
5. 逐音指法速查（本谱实际出现的音，从低到高，含出现次数）
6. 六孔/十二孔对比（按本谱实际音符计算覆盖情况，而不是通用说法）
7. 来源与校对（制谱人、公开时间、校对状态、反馈邮箱）
8. 相关曲目 + 行动区（更多同类、导出、教学/演奏版、制作我的谱）

## 4. 已知待办

- OG 图目前复用 `/scores/{id}/og`，版本页的图片文案仍是原生孔数/调号。
- 百度主动推送（`lib/seo/auto-push.ts`）只推基础曲谱页，暂未覆盖版本页。
- 教学版/演奏版只做 `?mode=` 预设，没有独立可收录 URL；若后续要抢「教学版」搜索词，可再拆成 `/teaching`、`/performance` 两个 slug。
- 版本页目前按请求动态渲染；曲库到千级后建议评估 ISR/缓存策略。

## 5. 扩展新版本轴

在 `SCORE_VARIANT_SLUGS` 里加 slug，并在 `resolveVariantTarget` 中把它映射到 `{ instrumentType, keySignature }` 即可；页面、sitemap、canonical 与缺音校验会自动生效。
