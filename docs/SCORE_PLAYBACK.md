# 曲谱播放 / 试听（Web Audio）

> 2026-12 新增。对应增长动作「播放与试听」：点音符试听、整曲按拍播放、光标高亮、0.25×–2× 变速。

## 1. 用户能用什么

- **曲谱页工具栏**：播放 / 暂停 / 继续、停止、速度选择（0.25×、0.5×、0.75×、1×、1.25×、1.5×、2×）；选项里显示实际 BPM（谱面速度 × 倍率），1× 表示制谱者设置的谱面原速。
- **点谱面音符**：立即试听该音，并在谱面上闪一下绿色高亮。
- **唱名模式**：曲谱工具栏的「唱名」按钮可切换为 do / re / mi 唱名（默认关闭，记住偏好）；开启后整曲播放和点音符都会用唱名。指法表页也有同样的「AI 唱名」开关。唱名使用 SightSinger 的 Qixuan / 绮萱 AI 声线，比陶笛音低八度播放。
- **指法表页**：每张指法卡变成按钮，点击（或键盘 Enter/Space）试听该音高。
- **播放顺序**：如果曲谱定义了段落和 `playbackOrder`，按 A-B-A 之类顺序播放；否则从第一小节顺播到最后。

## 2. 文件与职责

| 文件 | 职责 |
|---|---|
| `lib/audio/score-playback.ts` | 纯逻辑：时值换算、音高换算、时间线构建、段落顺序展开。不碰 DOM，可单测 |
| `lib/audio/ocarina-audio.ts` | Web Audio：陶笛音色合成、唱名采样播放、共振峰回退、试听、整曲调度、暂停/恢复/停止 |
| `lib/audio/solfege.ts` | 纯逻辑：数字音级到唱名的映射、各唱名的元音共振峰与辅音定义（回退用） |
| `lib/audio/solfege-samples.ts` | AI 唱名母带的加载、切分、C4/C5 锚点选择与音量归一化 |
| `lib/audio/voice-mode-preference.ts` | 唱名模式偏好（localStorage），曲谱页和指法表共用 |
| `lib/audio/useScorePlayback.ts` | React Hook：状态机、光标位置、变速、唱名切换、试听转发 |
| `components/audio-credit.tsx` | AI 唱名声库署名与 AI 合成声明 |
| `components/public-score-viewer.tsx` | 工具栏按钮 + 唱名开关 + 点击音符试听 + 高亮 |
| `components/editor/core/ScoreCanvas.tsx` | 新增 `playingPosition`（高亮）与 `onNotePreview`（点击交给外层试听） |
| `components/tools/fingering-sound-button.tsx` | 指法表卡片试听按钮（跟随唱名偏好） |
| `components/tools/fingering-voice-mode-toggle.tsx` | 指法表页唱名开关 |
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
- 唱名（AI 采样）：使用 SightSinger 的 Qixuan / 绮萱（DiffSinger）声线，生成 C4 和 C5 两个音区的 do–si 母带，分短音、长音两组（见 `docs/AUDIO_CREDITS.md`）。加载时在浏览器内切成 28 个采样，按目标音高选择最近的 C4/C5 锚点；唱名模式整体比陶笛低八度播放，目标音高一般只需要 ±6 半音以内的变调。短音优先使用短音母带，超过短音自然长度时切到长音；超过采样长度时自然收尾。样本不再叠加合成陶笛音色。
- 唱名（共振峰回退）：采样未加载或加载失败时，使用锯齿波声门源 + 三组 bandpass 共振峰（do/sol→/o/、re→/e/、mi/si→/i/、fa/la→/a/），音头加极短带通噪声区分辅音，长音加 5Hz 颤音；数字 1–7 映射 do–si，b7/#6 暂按 si/la 的音高唱。
- 唱名开关：曲谱页和指法表共用 `ocarinana.playback.voiceMode` 偏好；切换时如果正在播放会从当前音重新调度，暂停中切换则回到停止状态。

## 6. 测试

```bash
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON lib/audio/score-playback.test.ts
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON lib/audio/solfege.test.ts
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON lib/audio/solfege-samples.test.ts
```

覆盖：时值、C/F/G 与高低音点音高、指法卡音高、休止/增时线、A-B-A 播放顺序、空谱面；唱名映射、共振峰/辅音配置、偏好默认值；C4/C5 锚点选择。

## 7. 已知限制 / 后续

- 整曲采用「一次性调度所有音符」，超长曲谱（上千音符）可能需要改成滚动调度（lookahead）。
- 页面切到后台时 `requestAnimationFrame` 会停，音频继续；回到页面后光标按真实时间对齐。
- 暂不支持从指定小节起播、循环区间、音量控制、节拍器；编辑器页面还未接入播放按钮（可复用同一 Hook）。
- 移动端首次发声需要用户手势（点播放/点音符即满足）。
- AI 唱名音色仍是合成人声；正常八度需要唱到 C6 以上，实测 Qixuan 的这个音区听感刺耳，所以唱名模式整体比陶笛低八度，并且不提供 C6 采样。
- 长音母带中 C5 的 la 只取前约 1.8 秒（生成时被分成两段），更长的音会自然收尾；如后续需要更长的持续音，需要补充长音素材。
- 唱名模式的音符速度由「谱面速度 × 播放倍率」决定；极慢倍速（如 0.25×）下，特别长的音可能超过现有 AI 采样长度而提前收尾。
- b7/#6 在唱名模式下仍唱本位唱名（si/la），靠音高区分；没有单独的“升/降”唱名采样。
