# 乐谱广场按可用孔数筛选实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让满足完整指法覆盖条件的十二孔原谱也能被六孔筛选搜到，并让符合条件的六孔原谱同样进入十二孔筛选。

**Architecture:** 用逐音、分段生效指法的纯函数产出统一的版本可用性；把可转换到的孔数和规则版本写到 `scores` 的派生列，搜索直接按派生列与原生孔数取并集。广场、分类页、相关曲目和版本详情共享同一资格结论；原谱不会被复制或改写。

**Tech Stack:** Next.js 15 App Router、TypeScript、Supabase Postgres/PostgREST、Node 内置 `node:test`。

**Design:** `docs/superpowers/specs/2026-12-23-playable-instrument-search-design.md`

## Global Constraints

- 保留原谱 `settings.instrumentType`；不新建重复的 score 行。
- 原生孔数始终属于该谱自己的分类；目标孔数只有在逐音完整覆盖时才加入。
- 六孔与十二孔双向生效；一份原谱在一个列表里只出现一次、只计一次。
- 标题、调号、拍号筛选仍按原谱；本次不把换调版本纳入搜索。
- 当前工作区有其他人的未提交修改；每条任务只暂存本任务文件，绝不提交整份工作区。
- 新表字段与规则版本必须能安全降级：旧行/未回填行只走原生孔数，不能产生虚假的转换结果。

---

### Task 1: 用逐音生效指法统一版本资格

**Files:**
- Modify: `lib/scores/score-variants.ts`
- Modify: `lib/scores/score-variants.test.ts`

**Interfaces:**
- Consumes: `buildElementTonalityMap()` / `getTonalityChangePosition()` from `lib/editor/tonality.ts`，以及注入的 `FingeringChecker`。
- Produces: `analyzeScoreInstruments(document, hasFingering): ScoreInstrumentCoverage`；`getConvertedInstrumentTypes(document, hasFingering): InstrumentType[]`；`buildScoreVariants` 新增必填 `document` 输入，`supported` 与 `missingNotes` 对乐器版本改用上述逐音结论。

**Steps:**

- [ ] **Step 1: 在 `score-variants.test.ts` 写失败用例。**
  - 用 `makeDocument()` 的十二孔 C 调谱（包含 `1`、低音 `6`）调用真实 `hasFingering`，断言 `getConvertedInstrumentTypes` 不含 `6-hole`。
  - 把低音 `6` 改为普通 `1` 后断言含 `6-hole`，且六孔原谱的 `1` 会得到转换目标 `12-hole`。
  - 增加转调文档：初始十二孔 `1=C`，在第二个音前切到 `1=F`，第二个音是高音 `4`。逐音检查应判六孔不支持（六孔 F 无高音 `4`），而只看开头 C 指的旧检查会误判支持。
  - 增加反向转调文档：初始 `1=C`，切到 `1=F` 后出现低音 `4`。六孔 F 有低音 `4`，应判定可转六孔。
  - 空谱、没有音符、`keyChanges` 锚点不存在的文档不授予转换资格。
  - 给所有 `buildScoreVariants(...)` 调用传 `document: makeDocument()`。

- [ ] **Step 2: 运行该测试确认失败。**
  - `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test lib/scores/score-variants.test.ts`
  - 预期：因 `getConvertedInstrumentTypes` 尚不存在或断言不成立而失败。

- [ ] **Step 3: 修改 `score-variants.ts`。**
  - 给 `ScoreProfile` 增加 `notePositions: ScoreNotePosition[]`；`ScoreNotePosition` 增加 `measureIndex`、`elementId`，在 `buildScoreProfile` 中记录。
  - 定义并导出：
    ```ts
    export interface ScoreInstrumentCoverage {
      supported: Record<InstrumentType, boolean>;
      missingNotes: Record<InstrumentType, ScoreNoteRef[]>;
    }
    ```
  - `analyzeScoreInstruments` 的安全路径：无 `document`、非结构化 `measures`、无音符、或任一 `keyChanges` 无法解析位置时，两个孔数都为 `supported: false`。
  - 用 `buildElementTonalityMap(document)` 取每个音所在位置的 `fingeringKey`，针对两个 `InstrumentType` 逐音调用注入的 `hasFingering`；按“音值 + 高低音点”去重缺指法列表。
  - `getConvertedInstrumentTypes` 返回与原生孔数不同、且 `supported` 为真的目标。
  - `buildVariantDescriptor` 接受显式 `resolvedMissingNotes` / `resolvedSupported`；`buildScoreVariants` 的原生版本与 `6-hole`/`12-hole` 版本使用 `analysis` 的结果，`1-c`/`1-f`/`1-g` 继续用现有 `findMissingFingering`。空谱的乐器版本不得标为支持。

- [ ] **Step 4: 运行测试并确认通过。**
  - 同一命令，预期全部通过；再运行 `npm test` 观察已有用例是否需随签名更新。

- [ ] **Step 5: 仅暂存并提交本任务。**
  - `git add -- lib/scores/score-variants.ts lib/scores/score-variants.test.ts`
  - `git commit -m "统一乐谱孔数版本可用性判定"`

---

### Task 2: 保存搜索派生信息并提供回填程序

**Files:**
- Create: `lib/scores/instrument-search.ts`
- Create: `supabase/migrations/0018_score_instrument_search.sql`
- Create: `scripts/backfill-score-instrument-search.ts`
- Modify: `app/api/scores/route.ts`
- Modify: `app/api/scores/[id]/route.ts`
- Modify: `app/api/scores/[id]/visibility/route.ts`
- Modify: `package.json`

**Interfaces:**
- Consumes: `getConvertedInstrumentTypes` 与真实的 `hasFingering`。
- Produces: `INSTRUMENT_SEARCH_RULE_VERSION = 1`；`buildInstrumentSearchMetadata(document)` 返回 `{ converted_instrument_types, instrument_search_rule_version }`；`getInstrumentSearchFilter(instrumentType)` 返回 PostgREST `or` 过滤串。

**Steps:**

- [ ] **Step 1: 写数据库迁移。**
  - 向 `public.scores` 增加 `converted_instrument_types text[] not null default '{}'` 与 `instrument_search_rule_version integer not null default 0`。
  - 为转换目标数组增加只允许 `6-hole` / `12-hole` 的检查约束，以及 `where is_public = true` 的数组 GIN 索引。

- [ ] **Step 2: 新建纯辅助模块。**
  - `buildInstrumentSearchMetadata(document)` 调用 `getConvertedInstrumentTypes(document, hasFingering)`，返回上面的两个字段。
  - `getInstrumentSearchFilter(type)` 返回：
    ```ts
    `document->settings->>instrumentType.eq.${type},and(instrument_search_rule_version.eq.${INSTRUMENT_SEARCH_RULE_VERSION},converted_instrument_types.cs.{${type}})`
    ```
  - 常量放在该模块；初始规则版本为 `1`。

- [ ] **Step 3: 所有写入路径同步派生字段。**
  - 创建（`POST /api/scores`）和更新（`PUT /api/scores/[id]`）将 `buildInstrumentSearchMetadata(document)` 与文档同一行写入。
  - 公开路由在 `isPublic === true` 时用当前文档重新计算并写入；取消公开不用清理，现有 `is_public` 过滤已排除；重新公开会重算。
  - 不改 `document`，也不信任客户端提交的新字段。

- [ ] **Step 4: 写可重复执行的回填脚本。**
  - 用 `SUPABASE_URL`（可接受 `NEXT_PUBLIC_SUPABASE_URL`）和 `SUPABASE_SERVICE_ROLE_KEY` 创建服务端 Supabase client。
  - 按 `score_id` 分页读取 `score_id, document, converted_instrument_types, instrument_search_rule_version`；对每行调用 `buildInstrumentSearchMetadata`；数组和版本相同则跳过，不同则按 `score_id` 更新两项。
  - 支持 `--dry-run`，汇总总数、待更新数、失败数；遇到失败返回非零退出码。脚本不打印密钥或完整文档。
  - 在 `package.json` 加 `"backfill:score-instruments": "node --env-file=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/backfill-score-instrument-search.ts"`。

- [ ] **Step 5: 验证再落库。**
  - 对修改文件运行 `npx tsc --noEmit`。`--dry-run` 回填应显示候选变更数而不是执行写入。
  - 通过可用的 Supabase 连接应用迁移并运行真实回填；用服务端 client 调一次带 `getInstrumentSearchFilter('6-hole')` 的只读查询，确认 PostgREST 能执行嵌套 `and`/`cs` 语法。若语法有差异，以实测结果修正过滤串并补测试。
  - 若本机无法连接数据库，不能声称已迁移；明确记录仍需执行的迁移和回填命令。

- [ ] **Step 6: 暂存并提交本任务。**
  - 仅 `git add` 本任务文件；提交信息：`增加乐谱可用孔数搜索索引`。

---

### Task 3: 广场、分类页和相关曲目接入可用孔数

**Files:**
- Modify: `app/scores/page.tsx`
- Modify: `lib/scores/public-list.ts`
- Modify: `lib/scores/public-score.ts`
- Modify: `lib/scores/landing-policy.ts`
- Modify: `lib/scores/landing-policy.test.ts`

**Interfaces:**
- Consumes: Task 2 的 `getInstrumentSearchFilter`、`INSTRUMENT_SEARCH_RULE_VERSION` 和派生列。
- Produces: 主广场、孔数落地页、相关曲目都使用同一孔数命中条件；落地页数量阈值也计入有效转换。

**Steps:**

- [ ] **Step 1: 把主广场孔数条件换成 `or(原生, 当前版本转换)`。**
  - `app/scores/page.tsx` 的 `instrument === "6-hole"` / `"12-hole"` 分支使用 `query.or(getInstrumentSearchFilter(instrument))`，不再只 `.eq` 原生字段。
  - 保留标题、调号、拍号、排序和 `count: "exact"`；计数仍是 `scores` 行数。

- [ ] **Step 2: 更新两处复用查询。**
  - `fetchPublicScores` 的孔数分支同样改用 `getInstrumentSearchFilter`。
  - `getRelatedScores` 的 exact/instrument 两条查询同样改用该过滤串，保留最后的时间兜底。

- [ ] **Step 3: 让落地页阈值计入有效转换。**
  - `fetchPublicScoreSettingsSamples` 选 `document->settings` 以及两个派生列，映射成 `convertedInstrumentTypes` 与 `instrumentSearchRuleVersion`。
  - `countLandingScores` 在原生计数外，仅当样本规则版本等于 `INSTRUMENT_SEARCH_RULE_VERSION` 时，把去重后的有效目标孔数各加一；不要重复计算原生。
  - 在 `landing-policy.test.ts` 增加过期版本不计、当前版本计入、六孔/十二孔双向转换的断言。

- [ ] **Step 4: 运行相关测试和类型检查。**
  - `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test lib/scores/landing-policy.test.ts lib/scores/score-variants.test.ts`
  - `npx tsc --noEmit`
  - 预期：类型与断言通过；若当前数据库尚未迁移，运行时查询失败的验证放到 Task 5。

- [ ] **Step 5: 暂存并提交本任务。**
  - 仅提交这些文件；提交信息：`按可用孔数筛选公开乐谱`。

---

### Task 4: 卡片说明来源并直达匹配版本

**Files:**
- Modify: `app/scores/page.tsx`
- Modify: `components/scores/public-score-card.tsx`
- Modify: `components/scores/score-landing-view.tsx`
- Modify: `app/scores/instrument/[type]/page.tsx`

**Interfaces:**
- Consumes: 当前筛选孔数、原谱的 `instrumentType`。
- Produces: 转换结果卡片带来源与目标徽标，标题和按钮都指向匹配孔数的版本地址。

**Steps:**

- [ ] **Step 1: 在广场卡片中判断“转换命中”。**
  - 仅当 `instrument` 是 `6-hole`/`12-hole` 且不同于原生孔数时，链接改成 `/scores/{id}/{instrument}`。
  - 原谱徽标在转换卡片里写「十二孔原谱」（或相反），另加「可转六孔」徽标；按钮写「查看六孔版」。原生命中保持原链接和「查看乐谱」。
  - 「全部」列表不改成转换版本链接，也不出现转换徽标。

- [ ] **Step 2: 分类页传入当前孔数上下文。**
  - 给 `PublicScoreCard` 和 `ScoreLandingView` 增加可选的 `instrumentContext`；仅孔数落地页传入。
  - 同一套逻辑生成转换徽标与直达链接；标题链接和按钮保持一致。

- [ ] **Step 3: 检查原生和转换两类卡片的显示。**
  - 运行 `npx tsc --noEmit` 和 `npm run lint`。
  - 运行页面验证：六孔筛选页面中，符合条件的十二孔原谱卡片显示「十二孔原谱 · 可转六孔」，按钮打开六孔版本；不符合条件的原谱不出现；全部/十二孔下该谱只出现一次；十二孔对原生六孔的转换卡片同理。

- [ ] **Step 4: 暂存并提交本任务。**
  - 仅提交 UI 文件；提交信息：`在乐谱卡片展示并打开匹配孔数版本`。

---

### Task 5: 数据与端到端验证、记录

**Files:**
- Modify: `docs/sprint-2-fingering-rhythm-20261223.md` 或另建当次实施记录（仅当需要）
- No production code changes

**Steps:**

- [ ] 运行 `npm test`、`npx tsc --noEmit`、`npm run lint`、`npm run build`，记录结果。
- [ ] 确认迁移后的对象存在、回填完成，并检查至少一首可转六孔的十二孔原谱在两个筛选结果中各出现一次、总数一致。
- [ ] 检查一篇不可转的十二孔原谱不会进入六孔结果；编辑后派生字段随保存更新（可用测试数据或事务内验证）。
- [ ] 核对最终 `git diff` 只包含需求相关文件，提交未包含其他任务改动，并向用户说明数据库迁移与回填是否已实际执行。
