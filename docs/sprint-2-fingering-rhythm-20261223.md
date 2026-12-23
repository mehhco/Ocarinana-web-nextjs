# Sprint 2 实施记录：通用升降音、三连音

- 日期：2026-12-23
- 当前状态：通用升降音与三连音已实现并通过本地验收；**bB 指法支持已按用户决定取消，不再列入后续计划**。未提交、未部署、未改线上数据。
- 范围：对应评审 4.2 中的通用升降音与 4.3（三连音/连音组）；bB 指法部分取消，不纳入本批交付。

## 1. 通用升降音（已完成）

- `NoteValue` 从 `1..7 + #6 + b7` 扩为 **1–7 ×（本位 / # / b）共 21 个音值**，由 `NOTE_VALUES` 统一驱动 Zod 校验。
- 新增 `lib/editor/note-values.ts`：解析音级 + 变音、半音换算、高低音点标签、排序、唱名。`getNoteMidi` 改用半音算法，任意 `#4`、`b3`、`#7` 等都可正确计算。
- 唱名、指法表、音域/版本统计、简谱转指法工具、排序与 accidentalCount 均改为通用判断，不再写死 `#6/b7`；简谱转指法工具接受任意 `#1–#7 / b1–b7`，叠两个高低音点仍判无效。
- 编辑器画布用 `formatNoteValue` 显示 `♯4`、`♭7`。
- 没有对应指法图的音仍不会显示可点击的音符按钮或伪造指法。

## 2. bB 指法（已取消）

- 用户决定：**暂时不做 bB 指法支持**。遇到必须使用 bB 指法的歌曲，直接忽略，不做、不用其它调指法冒充。
- 先前从快乐谱《小幸运》提取的 13 张图、`Bb` 指法映射、音域、UI 选项和素材需求单均已删除；`Bb` 仅保留为 12 个**记谱调号**之一（原本就支持），不代表支持 bB 指法。
- 当前可选指法只有 `C / F / G`。`FINGERING_SYSTEMS`、Zod 校验、图片映射与设置页均回到这三套。

## 3. 三连音 / 连音组（已完成）

- 数据模型：`ScoreDocument.tupletGroups?: TupletGroup[]`，每条：
  `{ id, startMeasureIndex, startNoteIndex, endMeasureIndex, endNoteIndex, actualNotes, normalNotes }`。
- 支持 `3:2`（三连音）与 `2:3`（数据/播放/校验支持）；界面当前按钮为“三连音”。
- 新纯逻辑 `lib/editor/tuplets.ts`：
  - `findTupletGroupAtPosition`、`getTupletGroupsForMeasure`、`getTupletMultiplier`；
  - `normalizeTupletGroups` 清洗失效、重叠、比例/数量错误、非 note/rest/跨小节的组；
  - 插入、删除元素、删除小节后的重索引；删除组内元素则清理该组（与现有 beam/tie 行为一致）。
- 播放：`getDurationBeats` 增加 group multiplier（`normalNotes / actualNotes`）；`buildScorePlaybackTimeline` 按元素位置乘系数，`3个1/8` → 各 `1/3拍`，`4.5拍 → 4.0拍`（见单测）。光标步骤同样继承系数。
- 编辑/渲染：
  - 元素面板“时值”下新增 `三连音` 按钮；选中同一小节连续三个音符/休止符的**第一个**后点击即设置；在已有组内再点一次可移除。
  - 谱面以括号线 + 数字 `3` 标出；编辑器里点击数字可移除，只读/导出仍显示括号但不显示可点按钮。
  - 设置或移除时 toast 报告本小节实际拍数；与拍号不一致（如 4/4 只有 1 拍）会明确提示。为了不破坏旧自由排版数据，目前不把“小节拍数不足”用于阻断保存。
- API GET 已带 `tupletGroups`；Zod 校验组 id、同小节、首尾数量、比例、元素类型与重叠；创建/更新 schema 自动接受该字段。

## 验证

- `npx tsc --noEmit`：通过。
- `npm test`：**192 pass / 0 fail**（含 note-values、tuplets、schema 测试）。
- `npm run lint`：无 ESLint warnings/errors。
- `npm run build`：通过（Next.js production build）。
- 浏览器（127.0.0.1:3000，guest draft）：3 个八分音符选中第一个 → 点“三连音”，出现括线 + `3`，提示本小节 1 拍与 4/4 不符合；点击括线上的 3 可移除。素材撤回并最终取消 bB 后，以 C/F/G 重现验收，截图见 `docs/sprint-2-tuplet-after-rollback-20261223.png`。

## 已知边界

- bB 指法已取消，不计划新增素材；需要 bB 指法的歌曲直接忽略。
- `2:3` 已可入库/播放，但暂未在主面板增加第二个按钮。
- 小节拍数不匹配目前只 toast 提示，不阻断旧谱保存；缺指法提示沿用已有统计。
