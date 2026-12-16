# 唱名音频署名 / AI 合成声明

播放器与指法表在「AI 唱名」模式下使用 SightSinger 生成的 AI 人声：

- **声线**：Qixuan / 绮萱（DiffSinger 声库，v2.7.0）
- **合成技术**：DiffSinger
- **生成平台**：SightSinger（https://sightsinger.app/）
- **声库作者**：yqzhishen / 绮萱声库项目
- **声库页面与条款**：https://github.com/yqzhishen/qixuan-diffsinger

## 我们生成的素材

- `public/audio/solfege/qixuan-c4-c5-short.mp3`：C4 与 C5 两个音区，各 7 个唱名（do–si），每个约 0.6 秒，共 18.7 秒。
- `public/audio/solfege/qixuan-c4-c5-long.mp3`：同样两个音区各 7 个唱名，每个约 4 秒，共 70 秒。

运行时只会在浏览器本地：

- 按预设时间点把母带切成单个唱名
- 按峰值统一音量
- 按目标音高选择 C4 / C5 的采样并做小幅变调
- 长音优先使用长音母带，短音优先使用短音母带

原始母带为 MP3，已改名为上述文件；未对母带做其它后期处理。

## 必须保留的署名

Qixuan / 绮萱声库使用条款要求在公开平台发布时：

1. 明确注明内容使用了 AI（人工智能）技术合成；
2. 注明声库名称「Qixuan / 绮萱」；
3. 注明合成技术名称「DiffSinger」。

网站曲谱页与指法表页脚已展示：

> 唱名音源：AI 合成（Qixuan / 绮萱 声库 · DiffSinger 合成技术，经 SightSinger 生成；已剪辑、音量归一与变调）。

该署名不能单独删除。商业使用前应再次以 SightSinger 与 Qixuan 声库的最新条款为准；SightSinger 的付费方案页面把 Full commercial rights 列为 Solo 方案权益。
