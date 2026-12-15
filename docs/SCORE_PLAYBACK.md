# 曲谱播放 / 试听（Web Audio）

> 2026-12 新增。对应增长动作「播放与试听」：点音符试听、整曲按拍播放、光标高亮、0.5×–1.5× 变速。

## 1. 用户能用什么

- **曲谱页工具栏**：播放 / 暂停 / 继续、停止、速度选择（0.5×、0.75×、1×、1.25×、1.5×）。
- **点谱面音符**：立即试听该音，并在谱面上闪一下绿色高亮。
- **指法表页**：每张指法卡变成按钮，点击（或键盘 Enter/Space）试听该音高。
- **播放顺序**：如果曲谱定义了段落和 `playbackOrder`，按 A-B-A 之类顺序播放；否则从第一小节顺播到最后。

## 2. 文件与职责

| 文件 | 职责 |
|---|---|
| `lib/audio/score-playback.ts` | 纯逻辑：时值换算、音高换算、时间线构建、段落顺序展开。不碰 DOM，可单测 |
| `lib/audio/ocarina-audio.ts` | Web Audio：陶笛音色合成、试听、整曲调度、暂停/恢复/停止 |
| `lib/audio/useScorePlayback.ts` | React Hook：状态机、光标位置、变速、试听转发 |
| `components/public-score-viewer.tsx` | 工具栏按钮 + 点击音符试听 + 高亮 |
| `components/editor/core/ScoreCanvas.tsx` | 新增 `playingPosition`（高亮）与 `onNotePreview`（点击交给外层试听） |
| `components/tools/fingering-sound-button.tsx` | 指法表卡片试听按钮 |
| `app/tools/ocarina-fingering/page.tsx` | 指法表卡片接入试听 |

## 3. 音高规则

- 数字 1 的八度固定在中音区：`1=C → C5`、`1=F → F5`、`1=G → G5`（MIDI 72/77/79）。
  这和 12 孔中音 C 陶笛 A4–F6 的实际音域对得上。
- 高音点 +12 半音，低音点 −12 半音；`b7` 与 `#6` 按 10 个半音处理。
- 音高换算与指法表共用同一套音级偏移，曲谱和指法卡听到的音是一致的。

## 4. 时间线规则

- 以四分音符为一拍：`1/4=1`、`1/2=2`、`1=4`、`1/8=0.5`，附点 ×1.5。
- `-`（增时线）并入前一个音符的时值，不单独发声；光标停在那个音上。
- 休止符占据时间，不发声。
- 段落锚点 `beforeElementId=null` 表示从该小节末尾（下一小节开头）开始；
  使用 `sections` + `playbackOrder` 时，按播放顺序重复/跳过段落。

## 5. 播放实现要点

- 每次整曲播放创建一个独立 `AudioContext`，在用户点击后创建并 `resume()`，一次调度所有音符（短曲足够）。
- 暂停用 `context.suspend()`，恢复用 `context.resume()`；`currentTime` 冻结，时间线天然不漂移。
- 光标用 `requestAnimationFrame` 读取 `AudioContext.currentTime`，而不是 `performance.now()`，保证暂停时准确。
- 变速：播放中切速度会从当前拍重新调度；暂停中切速度会回到停止状态。
- 试听共用一个 `AudioContext`，避免每次点击都新建。
- 音色：单个振荡器使用自定义周期波（基频 + 少量 2/3/4 次谐波，接近正弦但带一点笛的亮度），低通滤波，22ms 起音 / ≤110ms 释放，峰值音量 0.12；长音（>0.6s）叠加 4.8Hz、±6 音分的延迟颤音；每个音头加 110ms 的带通气息噪声。

## 6. 测试

```bash
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON lib/audio/score-playback.test.ts
```

覆盖：时值、C/F/G 与高低音点音高、指法卡音高、休止/增时线、A-B-A 播放顺序、空谱面。

## 7. 已知限制 / 后续

- 整曲采用「一次性调度所有音符」，超长曲谱（上千音符）可能需要改成滚动调度（lookahead）。
- 页面切到后台时 `requestAnimationFrame` 会停，音频继续；回到页面后光标按真实时间对齐。
- 暂不支持从指定小节起播、循环区间、音量控制、节拍器；编辑器页面还未接入播放按钮（可复用同一 Hook）。
- 移动端首次发声需要用户手势（点播放/点音符即满足）。
