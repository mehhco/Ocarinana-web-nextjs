# 免费工具矩阵

> 2026-12-17 新增。对应调研报告 5.4「免费工具矩阵」：音域检测之外，补齐简谱转指法图、节拍器、调音器和六孔 / 十二孔选笛器。

## 工具清单

| 工具 | 路径 | 主要搜索意图 |
|---|---|---|
| 陶笛工具中心 | `/tools` | 陶笛工具、在线陶笛工具、工具大全 |
| 陶笛指法表 | `/tools/ocarina-fingering` | 六孔 / 十二孔 C/F/G 指法图、可打印指法表 |
| 陶笛音域检测 | `/tools/ocarina-range-checker` | 这首歌能不能吹、音域够不够 |
| 简谱转指法图 | `/tools/jianpu-to-fingering` | 简谱转陶笛谱、数字谱转六孔 / 十二孔指法 |
| 在线节拍器 | `/tools/metronome` | 在线节拍器、陶笛节拍器、6/8 节拍器 |
| 陶笛调音器 | `/tools/ocarina-tuner` | 陶笛调音、在线调音器、A4=440 |
| 六孔 / 十二孔选笛器 | `/tools/ocarina-selector` | 六孔还是十二孔、陶笛入门选哪个 |

所有新页面都在 `lib/seo/public-routes.ts` 注册，会进入 sitemap 和百度「手动静态推送」清单。计划中的每日定时任务只推送最近公开的乐谱，不会自动推这些静态工具页；需要主动通知百度时，应另行做一次性静态推送。
顶栏保留「指法表」独立入口，同时新增「工具」入口指向 `/tools`；`AppNavItem` 支持 `exact`，避免 `/tools` 在指法表页和「工具」同时高亮。

## 简谱转指法图

- 输入数字简谱，选择六孔 / 十二孔和 1=C/F/G，生成逐音指法图。
- 支持高音 `1'`、低音 `6,`、Unicode 高低音点、`#6`、`b7`；空格、`|`、中文标点、增时线、歌词和节奏符号会被忽略。
- 只处理音高，不保留时值；休止符 `0` 统计后忽略；单次最多 200 个音。
- 点击指法卡可试听；可以合并重复指法，也可以打印（打印前会等待懒加载图片）。
- 纯解析逻辑在 `lib/tools/jianpu-to-fingering.ts`，测试在 `lib/tools/jianpu-to-fingering.test.ts`。

## 节拍器

- 30–240 BPM；2/4、3/4、4/4、6/8 拍号；6/8 按八分音符显示 6 拍，第 1、4 拍重音。
- 支持滑块、数字输入、加减按钮、常用速度快捷按钮和点击测速（Tap Tempo）。
- 点击测速：按自己的节奏连续点 4 下，工具取最近最多 8 次点击的平均间隔；界面显示已点次数和测得 BPM，停 2 秒后重新开始；手动改速度会清空测速结果。
- 使用 Web Audio 做 120 ms 的提前调度，避免长音时钟飘移。
- 纯逻辑在 `lib/tools/metronome.ts`，测试在 `lib/tools/metronome.test.ts`。

## 陶笛调音器

- 麦克风实时测音：显示音名、八度、频率、音分和直观的偏高 / 偏低条。
- YIN 音高检测逻辑在 `lib/tools/pitch-detection.ts`，测试在 `lib/tools/pitch-detection.test.ts`。
- 附带 A4 = 440 Hz、C5、C6 参考音，每次约 1.5 秒。
- 音频只在浏览器本地分析，不保存录音、不上传。
- `next.config.ts` 的全局 `Permissions-Policy` 已从 `microphone=()` 调整为 `microphone=(self)`，只允许同源页面在用户点击后申请麦克风；没有新增第三方麦克风权限。

## 六孔 / 十二孔选笛器

- 三个问题：常吹曲目、音域需求、学习方式；回答后给出孔数建议、理由、调号建议和推荐曲谱。
- 规则：流行 / 影视 / 游戏曲、更宽音域或长期学习 → 优先十二孔；儿歌入门、低预算或便携 → 优先六孔；不确定时默认十二孔。
- 推荐曲谱来自站内公开曲谱，按推荐孔数过滤；选笛器本身不收集答案。
- 纯逻辑在 `lib/tools/ocarina-selector.ts`，测试在 `lib/tools/ocarina-selector.test.ts`。

## 页面共同结构

- 每页都有 `FAQPageSchema`、`BreadcrumbSchema`、可见 FAQ 和独立 metadata / canonical。
- 底部统一放置「更多陶笛工具」（`components/tools/more-tools-section.tsx`）和「用这首歌练手」（`components/tools/tool-practice-scores.tsx`）。
- 旧的指法表、音域检测页也补了统一的「更多陶笛工具」和「用这首歌练手」区。
- 通用曲谱推荐来自 `lib/tools/practice-scores.ts`，优先高需求曲目；数据库不可用时自动回退为空列表。
- `/tools` 工具中心用 `TOOL_CATALOG` 渲染 6 个工具卡片，另有按场景找工具的入口和 FAQ。

## 统计埋点

统一使用 `lib/analytics/track.ts`（GA4 + 百度统计）：

| 事件 | 触发 |
|---|---|
| `tool_print` | 工具页打印按钮（converter / 指法表） |
| `tool_score_click` | 工具页或选笛器点击站内曲谱链接 |
| `tool_library_click` | 工具页点击「全部曲谱」 |
| `metronome_start` | 节拍器开始 |
| `tuner_start` | 调音器开始监听麦克风 |
| `tuner_reference_play` | 调音器播放参考音 |
| `selector_result` | 选笛器完成三个问题 |

对应验收口径：工具页 GA4 / 百度自然流量、`tool_score_click` / 页面浏览量，以及 `/scores/*` 跳转点击率。

## PWA 与离线

- 站点原本已有 `public/manifest.json`、图标和全局 `ServiceWorkerRegister`；但 `/sw.js` 之前被登录中间件重定向，浏览器会以「脚本资源位于重定向之后」拒绝注册。`/sw.js` 现在已在 `middleware.ts` matcher 和 `PUBLIC_PATHS` 中公开。
- Service Worker 升级到 v1.2.0：
  - 移除不存在的 `.webp` 预缓存和受登录保护的 `/webfile/*` 入口，改为可容忍单资源失败的公开静态预缓存。
  - 只对公开静态资源和 `/tools/metronome`、`/tools/ocarina-tuner` 两个页面做缓存；不缓存 API、账号页或其它私有页面。
  - 静态资源 cache-first；工具页导航网络优先，离线时回退到工具缓存。
- 两个工具页通过 `components/tools/offline-tool-warmer.tsx` 在首次联网加载后把匿名页面 HTML 和已加载的静态资源交给 Service Worker 缓存。
- 浏览器实测：两个页面首次在线打开并缓存后，停止本地服务并重载，页面和交互仍可用；调音器在断网状态下仍能完成麦克风合成音检测（A4 / 440.0 Hz / 0 音分）。
- `manifest.json` 新增「在线节拍器」「陶笛调音器」快捷方式。

## 已知限制 / 后续

- 离线能力目前只覆盖节拍器和调音器，且需要首次联网打开；其它工具页和站点页面仍需联网。客户端路由（站内点击）在断网时也不保证可用，断网重载当前工具页才是支持的路径。
- 已安装 PWA 的 `start_url` 是 `/`，首页本身没有做离线预热；如果后续要求完整离线外壳，需要给首页和其它公共页面补离线页缓存策略。
- 简谱转换器不处理节奏和时值，只支持本编辑器现有的 `#6`、`b7` 和单层高低音点。
- 选笛器是启发式建议，不替代实际试吹；具体歌曲仍建议用音域检测器核对。
