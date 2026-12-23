# 调号/指法解耦 Sprint 0 + 1 实施记录

- 日期：2026-12-22
- 状态：已实现，待用户 review / 决定是否提交；未改任何线上数据。
- 对应方案：`docs/kuaiyuepu-blocker-product-review-20261222.md` 的 Sprint 0 + Sprint 1。
- 本地 smoke 截图：`docs/tonality-editor-smoke-20261222.png`

## 已上线到代码的能力

### 1. ScoreDocument 数据模型

- `KeySignature` 从只有 C/F/G 扩展为标准 12 个记谱调号：C, C♯, D, E♭, E, F, F♯, G, A♭, A, B♭, B。
- 新增独立的 `FingeringSystem`（仍为 C/F/G）；`ScoreSettings.fingeringKey?` 与每个 `ScoreTonalityChange.fingeringKey?` 可选。
  - 未提供 fingering 时：C/F/G 记谱调号默认沿用旧行为（指法跟随调号）；
  - 记谱调号不是 C/F/G 时，默认/界面会明确落到 C 指法或保留上一种有效指法，不再靠旧 `normalizeKeySignature` 规则猜测。
- 新增 `ScoreDocument.keyChanges?: ScoreTonalityChange[]`：
  - `id` + `anchor: {measureId, beforeElementId | afterElementId}`（beforeElementId 兼容旧数据；新交互用 afterElementId 锚在选中元素之后）；
  - 自带 `keySignature` 与可选 `fingeringKey`；
  - 旧文档没有 `keyChanges` 时等同于空数组，无需数据库迁移或回填。
- `GET /api/scores/[id]` 已返回 `keyChanges`，`settings.fingeringKey` 随 settings 一并保留。

### 2. 校验与一致性（Sprint 0）

- Zod 的 keySignature / timeSignature 枚举与编辑器共用同一组常量（`lib/editor/types.ts` → `lib/validations/score.ts`、`components/editor/lib/constants.ts`）：
  - 记谱调号 12 个；指法只允许 C/F/G；
  - 拍号只允许 2/4、3/4、4/4、6/8（移除了原先能通过 API 但 UI/运行时无法实现的 9/8、12/8）。
- 新增 keyChanges 的 Zod 校验 + superRefine：重复 id、重复锚点、不存在的小节/元素都返回 400。
- 删除 `normalizeKeySignature` 的“非法值静默回 C”路径；音频 preview / fingering 入口只接受 `KeySignature`/`FingeringSystem` 类型，由边界校验负责。
- 对 12 调记谱音高补齐 tonic：C=0 … B=11；此前只支持 C/F/G 播放。
- `normalizeTonalityChanges` 对本地草稿/旧云端文档做防御性清洗（失效锚点/重复项丢弃）；编辑器新建、保存、undo/redo 都保留新字段。

### 3. 分段调号/指法（Sprint 1）

- 纯逻辑 `lib/editor/tonality.ts`：
  - `getInitialTonality / getEffectiveFingeringKey`
  - `resolveTonalityAtPosition / resolveTonalityAtSelection`
  - `buildElementTonalityMap`
  - `sortTonalityChangesByPosition / normalizeTonalityChanges`
  - `relocateTonalityChangesBeforeElementDelete`
  - `hasTonalityChanges / hasAdvancedTonality`
- 播放时间线逐元素取 active tonality → 每个 note 的 midi 随切换改变；`fingeringKey` 改变但记谱调号不变时，音高不变，仅影响指法图（有单测）。
- 单音试听（编辑器与公开页）按被点元素位置的 active key 计算，不会再用全曲起始调。
- 渲染：
  - 每个音符按所在位置的 `fingeringKey` 取指法图；
  - 切换处在首个受影响音符前显示小号圈号 `①/②`；谱脚给出同话术解释，不遮住歌名/歌词/连音线；
  - 谱面标题区只保留一个 `＋ 切换调号` 按钮（宽的顶部工具栏也在调号旁显示）；不再放第二个“调性提示”入口。谱面只显示小号圈号脚注。
- 导出 PNG 直接走同一 DOM，因此圈号脚注、切换后指法、标题信息会一起导出。

### 4. 编辑器交互：轻量圈号脚注（2026-12-22 深夜最终版）

反馈：常驻的“调性路线”面板太重。已参考快乐谱《大鱼》的轻量脚注思路重做，最终视觉改用中性的圈号，不使用其 ※ 符号：

- **彻底移除常驻调性路线和旧侧栏面板**；调性数据不占任何页面高度。
- **谱面内轻提示**：只有高级调性（有 keyChanges、独立指法、非 C/F/G 记谱调号）时，才在每个段落的起始元素前显示一个小号 `①` / `②`。无边框、无彩色 chip、不会挡住歌词/连音线/指法图。
- **谱脚小注**：在乐谱末尾以 统一格式的普通小字：`① 1=C · C调指法`、`② 1=F♯ · F调指法`（每条只写编号 + 调号 + 指法，不写位置，也不加“起始”）；普通单调性谱完全不显示，页面保持干净。
- **一键切换调号（核心交互）**：宽屏顶部主工具栏、其他宽度谱面标题区常驻一个蓝色 `＋ 切换调号` 按钮。
  1. 点 `＋ 切换调号`：**不要求先选位置**。已有选中音则新切换从它**之后**开始（不会改动选中的音）；没有选中则自动接在谱尾；空谱提示先写一个音。
  2. 新的下一个序号**立即插入**，同时打开已定位到该新节点的编辑框。
  3. 在编辑框里点新的调号（如 `1=G`）**立即生效**：它后面的音符/指法图马上切到新调号，选中的旧音保持原调号；无需保存。
  
  同一位置已有切换时不会重复创建，直接打开原切换编辑。移动端用同一个标题区按钮/同一个对话框。
- **多调号时隐藏初始指法摘要**：标题区不再固定显示“十二孔陶笛C调指法”（那只是第一段，不是全曲），只留下 `＋ 切换调号` 按钮；每段实际调号/指法由谱脚 ①/②… 解释。只有普通单单调性谱才保留初始指法文字。
- **锚点语义**：新切换用 `afterElementId` 锚定在选中元素之后（保留旧 `beforeElementId` 数据兼容）。这样以后从选中音后继续插入的新音符也会继承新调号，而不会被“行末”锚点漏掉。无选中时也锚在最后一个既有元素之后。
- **入口去重**：移除了旧的 `调性提示 · N` 链接。修改已有切换时，直接点谱面的 `①/②` 或谱脚对应行；修改起始指法时，点标题区的“十二孔陶笛C调指法”（小号虚线样式）。这些操作打开同一个按需对话框。对话框内仍保留「在所选音后添加切换」/「在谱尾添加切换」按钮；修改即时生效，支持顶部撤销。
- **按需对话框**：顶部是按顺序的节点（起始 → 切换），下面是 12 调按钮、指法“自动 / C指法 / F指法 / G指法”按钮、移除/完成；关闭/按 Esc/点遮罩即可退出，导出图片不包含对话框。
- **缺指法警告**：只出现在对话框内，避免影响正常谱面。
- **移动端**：谱面标题区同样只有一个 `＋ 切换调号` 按钮与可点击的谱脚脚注；对话框自适应宽度。`ScoreSettingsSheet` 的指法设置与提示文字也已同步。
- 相关实现：`TonalityDialog.tsx`（按需编辑对话框），`getTonalityHints`（若为普通单调性则返回空），`ScoreCanvas` 仅在 `hasAdvancedTonality` 时画 `①②` 脚注；评分/导出/公开页都读同一份 hints。

### 5. 公开页 / 搜索兼容

- `buildScoreVariants` 新增 `allowKeyVariants`，对 `hasAdvancedTonality` 的谱（keyChanges 或独立指法/非 C/F/G 记谱调号）不生成 1-c/1-f/1-g 单键变体，避免生成错调版本；
  - 对普通旧谱仍保持原有 1-c/f/g、六/十二孔 variant 不变。
- `public-score-view`、公开详情页、sitemap、音域检测数据统一传入该保护。
- 公开详情页/广场卡片对含 keyChanges 的谱标“含转调”，标题显示起始调号；音域覆盖计算使用 `fingeringKey` 而非记谱调号。
- 记谱调号 12 调共享 tonic 音高计算；C/F/G 的音高结果不变。
- `lib/scores/score-variants.ts` 的 fingering coverage 使用 fingeringKey；NativeScoreSettings 会带 `fingeringKey`（仅在与记谱调号不同时显式）。
- 未改 `app/scores/key/[key]` 的 C/F/G 落地页结构（仍只做三种常用调号筛选）。

## 验证

- `npm test`：**179 pass / 0 fail**（新增 tonality、schema、播放调性、variant guard 测试）。
- `npx tsc --noEmit`：通过。
- `npm run lint`：无 ESLint warnings/errors。
- `npm run build`：通过（Next 15.5.9, 71 static pages）。
- 浏览器 smoke（本地端口 3000 的免费试用编辑器；只写入本机 guest draft，不写生产数据）：
  1. 新建 3 个中音音符，**点选第 2 个音**（普通选中，不是选锚点）→ 点 `＋ 切换调号` 按钮。
  2. 新序号 `②` 立即出现在第 2 音之后（DOM 锚为 afterElementId=第2音），对话框已定位到新节点；原第 2 音仍显示 `当前段 1=C · C指法`（没被改）。
  3. 在对话框点 `1=G`：第 3 音立即变为 G 指法/1=G，第 1/2 音保持 C；谱脚变为 `① 1=C · C调指法` / `② 1=G · G调指法`（所有行同样话术）。关掉对话框回到轻量谱面。
  4. 新插入到该位置之后的音符（单元测试验证）读新调号；未选中时点按钮锚到最后一个音之后，同样覆盖之后新插入的音。刷新页面 guest draft 正确恢复。
  5. 再选第 1 音点 `＋ 切换调号`：新切换自动编号为 `②`，原 `②` 顺延为 `③`（序号按位置顺序）；同边界已有切换时打开已有项不重复。
- 截图：`docs/tonality-editor-smoke-20261222.png`（轻量圈号脚注版本），`docs/tonality-hint-editor-dialog-20261222.png`（点按钮后已插入新序号并等待选新调号的对话框）。

## 仍属于 Sprint 2+ 的阻塞能力

- bB 调十二孔指法包、通用 #4 等变音（小幸运）。
- 三连音/连音组（美丽的神话）。
- repeat/volta 播放与省略注记/装饰记号（Always With Me、千与千寻、鸿雁、童话、美丽的神话）。
- 这些不在本次 Sprint 0/1 声称完成的范围内。
