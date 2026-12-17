import type { Metadata } from "next";
import Link from "next/link";
import { AppNav } from "@/components/app-nav";
import { BreadcrumbSchema, FAQPageSchema } from "@/components/seo/structured-data";
import { Metronome } from "@/components/tools/metronome";
import { MoreToolsSection } from "@/components/tools/more-tools-section";
import { OfflineToolWarmer } from "@/components/tools/offline-tool-warmer";
import { ToolFaqList } from "@/components/tools/tool-faq-list";
import { ToolFooter } from "@/components/tools/tool-footer";
import { ToolPracticeScores } from "@/components/tools/tool-practice-scores";
import { getPracticeScores } from "@/lib/tools/practice-scores";
import { METRONOME_PATH, OCARINA_FINGERING_TOOL_PATH } from "@/lib/tools/tool-catalog";
import { absoluteUrl } from "@/lib/seo/site";

export const revalidate = 3600;

const url = absoluteUrl(METRONOME_PATH);

export const metadata: Metadata = {
  title: "在线节拍器：30–240 BPM，支持 2/4、3/4、4/4、6/8 与 Tap Tempo",
  description:
    "免费在线节拍器，速度范围 30–240 BPM，支持 2/4、3/4、4/4、6/8 拍号、首拍重音和点击测速（Tap Tempo）。适合陶笛、竖笛、口琴等乐器练习。",
  keywords: [
    "在线节拍器",
    "节拍器",
    "陶笛节拍器",
    "tap tempo",
    "在线拍子机",
    "6/8 节拍器",
    "节拍器 120 bpm",
    "metronome",
  ],
  openGraph: {
    title: "在线节拍器：30–240 BPM，支持常见拍号",
    description:
      "免费在线节拍器，支持 2/4、3/4、4/4、6/8、首拍重音与 Tap Tempo，适合乐器跟练。",
    type: "website",
    url,
    locale: "zh_CN",
  },
  twitter: {
    card: "summary_large_image",
    title: "在线节拍器：30–240 BPM",
    description:
      "支持 2/4、3/4、4/4、6/8、重音和 Tap Tempo 的免费在线节拍器。",
  },
  alternates: {
    canonical: url,
  },
};

const faqs = [
  {
    question: "在线节拍器怎么用？",
    answer:
      "先设置速度（30–240 BPM）和拍号，再点击「开始」。浏览器会按速度播放节拍声，并用圆圈显示当前拍。速度可以用滑块、数字输入、加减按钮或「点这里测速度」来调整。",
  },
  {
    question: "2/4、3/4、4/4、6/8 有什么区别？",
    answer:
      "拍号表示每小节有几拍以及以什么音符为一拍。本工具按拍号显示每小节的拍数：2/4 每小节 2 拍，3/4 每小节 3 拍，4/4 每小节 4 拍，6/8 按八分音符显示 6 拍，并在第 1、4 拍加强重音。",
  },
  {
    question: "点击测速（Tap Tempo）怎么用？",
    answer:
      "点击「点这里测速度」，按你想要的节奏连续点 4 下。工具会取最近几次点击的平均间隔来算速度，也就是你自己的速度，不是跟着当前 BPM 去点；点得快就快，点得慢就慢。BPM 是每分钟拍数，比如 120 BPM 约每秒 2 拍。两次点击间隔超过 2 秒会重新开始，最多取最近 8 次。",
  },
  {
    question: "为什么节拍器没有声音？",
    answer:
      "有些浏览器会在没有用户操作时阻止播放音频。请先点击页面上的「开始」按钮，并检查系统音量。建议使用 Chrome、Edge 或 Safari，并且不要同时静音标签页。",
  },
  {
    question: "节拍器会把声音或录音上传吗？",
    answer:
      "不会。节拍声由浏览器在本地合成，速度、拍号等设置只存在于当前页面，不会发送到服务器。刷新页面后会恢复默认设置。",
  },
  {
    question: "节拍器可以在没有网络时使用吗？",
    answer:
      "需要先用浏览器联网打开一次本页。页面和所需脚本会缓存到本机，之后断网或本地服务不可用时重载本页，仍可以继续使用（需要浏览器支持 Service Worker）。清除站点数据或使用隐私模式时，需要重新联网加载。",
  },
  {
    question: "节拍器可以用于陶笛练习吗？",
    answer:
      "可以。建议先从 60–80 BPM 开始，把一段旋律吹稳后再逐步加速。页面底部的「用这首歌练手」会提供站内曲谱链接，打开曲谱后可以结合播放器或自己的节拍器一起练习。",
  },
];

export default async function MetronomePage() {
  const practiceScores = await getPracticeScores({ limit: 3 });

  return (
    <main className="min-h-screen bg-[#fbfaf6] text-zinc-950 dark:bg-[#0b120d] dark:text-white">
      <BreadcrumbSchema
        items={[
          { name: "首页", url: absoluteUrl("/") },
          { name: "在线节拍器", url },
        ]}
      />
      <FAQPageSchema faqs={faqs} />
      <AppNav currentPath={METRONOME_PATH} />

      <header className="border-b border-zinc-200 bg-[#eef3dd] dark:border-white/10 dark:bg-[#111908]">
        <div className="mx-auto w-full max-w-6xl px-5 py-10 md:py-14">
          <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">
            免费工具 · 节奏练习
          </p>
          <h1 className="mt-3 max-w-3xl text-3xl font-extrabold leading-tight tracking-normal md:text-5xl">
            在线节拍器：跟练、数拍、稳速度
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-8 text-zinc-700 md:text-lg dark:text-zinc-200">
            30–240 BPM，支持 2/4、3/4、4/4、6/8 拍号、首拍重音和点击测速。节拍声在浏览器本地生成，
            不占用网络，也不会记住你的设置。
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-zinc-600 dark:text-zinc-300">
            <span>30–240 BPM</span>
            <span>4 种拍号</span>
            <span>首拍 / 第 4 拍重音</span>
            <span>点击测速（Tap Tempo）</span>
            <span>首次打开后可离线</span>
          </div>
          <div className="mt-7">
            <Link
              href={OCARINA_FINGERING_TOOL_PATH}
              className="text-sm font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
            >
              练习前先复习指法表 →
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-6xl px-5 py-10 md:py-14">
        <OfflineToolWarmer />
        <section aria-label="在线节拍器工具">
          <Metronome />
        </section>

        <section className="mt-12 print:hidden">
          <h2 className="text-2xl font-bold md:text-3xl">怎样用节拍器练得更稳</h2>
          <div className="mt-5 grid gap-3 md:grid-cols-3">
            {[
              {
                title: "先慢后快",
                desc: "从一个你能够完整吹下来的速度开始，稳定后再每次加 4–8 BPM。不要一开始就跟着谱面原速硬冲。",
              },
              {
                title: "先听强拍",
                desc: "用第一拍的重音找小节感；3/4 可以按「强-弱-弱」理解，6/8 注意第 1、4 拍的支撑。",
              },
              {
                title: "跟歌曲一起练",
                desc: "先听原曲的拍速，再点几下测速按钮找到相近值。页面底部的曲谱链接里有现成旋律可以对照练习。",
              },
            ].map((step) => (
              <div
                key={step.title}
                className="rounded-lg border border-zinc-200 bg-white p-5 dark:border-white/10 dark:bg-white/[0.045]"
              >
                <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                  {step.title}
                </h3>
                <p className="mt-2 text-xs leading-6 text-zinc-500 dark:text-zinc-400">
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        <ToolFaqList faqs={faqs} className="mt-14" />
        <MoreToolsSection currentPath={METRONOME_PATH} />
        <ToolPracticeScores tool="metronome" scores={practiceScores} />
      </div>

      <ToolFooter />
    </main>
  );
}
