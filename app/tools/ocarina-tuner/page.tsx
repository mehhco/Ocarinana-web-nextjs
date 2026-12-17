import type { Metadata } from "next";
import Link from "next/link";
import { AppNav } from "@/components/app-nav";
import { BreadcrumbSchema, FAQPageSchema } from "@/components/seo/structured-data";
import { MoreToolsSection } from "@/components/tools/more-tools-section";
import { OcarinaTuner } from "@/components/tools/ocarina-tuner";
import { OfflineToolWarmer } from "@/components/tools/offline-tool-warmer";
import { ToolFaqList } from "@/components/tools/tool-faq-list";
import { ToolFooter } from "@/components/tools/tool-footer";
import { ToolPracticeScores } from "@/components/tools/tool-practice-scores";
import { getPracticeScores } from "@/lib/tools/practice-scores";
import { OCARINA_FINGERING_TOOL_PATH, OCARINA_TUNER_PATH } from "@/lib/tools/tool-catalog";
import { absoluteUrl } from "@/lib/seo/site";

export const revalidate = 3600;

const url = absoluteUrl(OCARINA_TUNER_PATH);

export const metadata: Metadata = {
  title: "陶笛调音器：在线麦克风测音高，A4=440 与参考音",
  description:
    "免费在线陶笛调音器，允许麦克风后实时显示音名、频率和音分，帮你判断偏高还是偏低；附带 A4=440 Hz、C5、C6 参考音。音频只在浏览器本地处理，不上传。",
  keywords: [
    "陶笛调音器",
    "调音器",
    "在线调音器",
    "陶笛音准",
    "陶笛怎么调音",
    "A4 440",
    "乐器调音器",
    "ocarina tuner",
  ],
  openGraph: {
    title: "陶笛调音器：麦克风实时测音高",
    description:
      "实时显示音名、频率和音分，带 A4 = 440 Hz 参考音。适合陶笛和其它吹管乐器。",
    type: "website",
    url,
    locale: "zh_CN",
  },
  twitter: {
    card: "summary_large_image",
    title: "陶笛调音器：麦克风实时测音高",
    description:
      "免费在线调音器，实时显示音名、频率和音分，附标准参考音。",
  },
  alternates: {
    canonical: url,
  },
};

const faqs = [
  {
    question: "陶笛调音器怎么用？",
    answer:
      "点击「开始检测」，在浏览器弹出权限请求时允许访问麦克风。然后把陶笛吹响并靠近麦克风，保持一个长音，页面会显示音名、八度和音分。指针到中间绿色位置附近、偏差在 ±5 音分内，就说明这个音比较准。",
  },
  {
    question: "需要麦克风权限吗？音频会上传吗？",
    answer:
      "实时测音需要麦克风权限。音频只在你当前浏览器的内存中分析，不会发送到服务器，也不会保存录音。点击「停止监听」或离开页面后，麦克风会被释放。",
  },
  {
    question: "为什么显示的是 A4、C5 这些音名，而不是简谱数字？",
    answer:
      "调音器显示的是实际音高，按国际通用的十二平均律命名（A4 = 440 Hz）。简谱数字只有在确定「1=C」还是「1=F」等调号之后才有意义，所以这里使用绝对音高更不容易混淆。",
  },
  {
    question: "为什么有些音吹起来偏高或偏低？",
    answer:
      "吹管乐器的音高会受气息强弱、口型、温度、指孔漏气和乐器本身调性影响，高音区或特定指法更容易出现偏差。先用稳定气流吹长音，再对照调音器调整气息，不要用忽强忽弱的气流追着指针跑。",
  },
  {
    question: "A4 = 440 Hz 是什么意思？",
    answer:
      "A4 是中央 C 上方那个 A，标准音高为每秒 440 次振动。参考音按钮可以播放 A4、C5、C6 的正弦波，让你用耳朵核对。",
  },
  {
    question: "手机可以用吗？为什么检测不到音高？",
    answer:
      "手机浏览器可以使用，但需要 HTTPS 页面和麦克风权限。检测不到时，先确认浏览器有没有允许麦克风、麦克风是否被其它应用占用，然后靠近麦克风吹一个平稳的长音；环境太吵时也可能无法判断。",
  },
  {
    question: "调音器可以离线使用吗？",
    answer:
      "需要先用浏览器联网打开一次本页。页面和所需脚本会缓存到本机，之后断网或本地服务不可用时重载本页，仍可以继续测音（需要浏览器支持 Service Worker；麦克风权限也需要保留）。清除站点数据或使用隐私模式时，需要重新联网加载。",
  },
];

export default async function OcarinaTunerPage() {
  const practiceScores = await getPracticeScores({ limit: 3 });

  return (
    <main className="min-h-screen bg-[#fbfaf6] text-zinc-950 dark:bg-[#0b120d] dark:text-white">
      <BreadcrumbSchema
        items={[
          { name: "首页", url: absoluteUrl("/") },
          { name: "陶笛调音器", url },
        ]}
      />
      <FAQPageSchema faqs={faqs} />
      <AppNav currentPath={OCARINA_TUNER_PATH} />

      <header className="border-b border-zinc-200 bg-[#eef3dd] dark:border-white/10 dark:bg-[#111908]">
        <div className="mx-auto w-full max-w-6xl px-5 py-10 md:py-14">
          <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">
            免费工具 · 音准校准
          </p>
          <h1 className="mt-3 max-w-3xl text-3xl font-extrabold leading-tight tracking-normal md:text-5xl">
            陶笛调音器：用麦克风，实时看音高和音分
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-8 text-zinc-700 md:text-lg dark:text-zinc-200">
            吹响陶笛，页面会识别当前音高，告诉你偏高、偏低还是准，并显示频率和音分。
            附带 A4 = 440 Hz 参考音；音频只在浏览器本地分析，不会上传。
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-zinc-600 dark:text-zinc-300">
            <span>实时音名 / 音分</span>
            <span>A4 = 440 Hz</span>
            <span>带参考音</span>
            <span>本地处理</span>
            <span>首次打开后可离线</span>
          </div>
          <div className="mt-7 flex flex-wrap gap-4">
            <Link
              href={OCARINA_FINGERING_TOOL_PATH}
              className="text-sm font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
            >
              对照指法表 →
            </Link>
            <Link
              href="/music-classroom"
              className="text-sm font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
            >
              去音乐课堂看发音与气息练习 →
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-6xl px-5 py-10 md:py-14">
        <OfflineToolWarmer />
        <section aria-label="陶笛调音器工具">
          <OcarinaTuner />
        </section>

        <section className="mt-12 print:hidden">
          <h2 className="text-2xl font-bold md:text-3xl">怎样用调音器更准</h2>
          <div className="mt-5 grid gap-3 md:grid-cols-3">
            {[
              {
                title: "吹稳定长音",
                desc: "先用平稳的气流保持一个长音，看指针是否稳定。忽强忽弱的气流会让音高上下摆动，难以判断。",
              },
              {
                title: "麦克风靠近但不要对着吹孔",
                desc: "麦克风离陶笛 10–20 厘米较合适；直接对着吹孔可能产生风噪。安静环境更容易识别。",
              },
              {
                title: "先调标准音，再校其它音",
                desc: "先用 A4 参考音确认设备音量，再检查常用音级。调音器显示的是实际音高，不等于简谱数字。",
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
        <MoreToolsSection currentPath={OCARINA_TUNER_PATH} />
        <ToolPracticeScores tool="ocarina-tuner" scores={practiceScores} />
      </div>

      <ToolFooter />
    </main>
  );
}
