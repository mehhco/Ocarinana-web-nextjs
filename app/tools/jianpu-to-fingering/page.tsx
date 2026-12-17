import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { AppNav } from "@/components/app-nav";
import { Button } from "@/components/ui/button";
import { BreadcrumbSchema, FAQPageSchema } from "@/components/seo/structured-data";
import { JianpuToFingeringConverter } from "@/components/tools/jianpu-to-fingering";
import { MoreToolsSection } from "@/components/tools/more-tools-section";
import { ToolFaqList } from "@/components/tools/tool-faq-list";
import { ToolFooter } from "@/components/tools/tool-footer";
import { ToolPracticeScores } from "@/components/tools/tool-practice-scores";
import { getPracticeScores } from "@/lib/tools/practice-scores";
import { JIANPU_TO_FINGERING_PATH, OCARINA_FINGERING_TOOL_PATH } from "@/lib/tools/tool-catalog";
import { absoluteUrl } from "@/lib/seo/site";

export const revalidate = 3600;

const url = absoluteUrl(JIANPU_TO_FINGERING_PATH);

export const metadata: Metadata = {
  title: "简谱转陶笛指法图：六孔 / 十二孔，一键生成可打印指法",
  description:
    "粘贴数字简谱，选择六孔或十二孔陶笛和 1=C/F/G 调号，立即生成逐音指法图。支持高低音点、#6、b7，点击指法卡试听，也可以直接打印练习。",
  keywords: [
    "简谱转陶笛谱",
    "简谱转指法图",
    "陶笛指法图生成器",
    "数字简谱转指法",
    "六孔陶笛简谱",
    "十二孔陶笛指法",
    "陶笛简谱",
    "ocarina fingering converter",
  ],
  openGraph: {
    title: "简谱转陶笛指法图：六孔 / 十二孔一键生成",
    description:
      "粘贴数字简谱，自动生成六孔 / 十二孔、1=C/F/G 的逐音指法图，支持试听和打印。",
    type: "website",
    url,
    locale: "zh_CN",
  },
  twitter: {
    card: "summary_large_image",
    title: "简谱转陶笛指法图：六孔 / 十二孔一键生成",
    description:
      "粘贴数字简谱，自动生成逐音指法图，支持高低音点、#6 和 b7。",
  },
  alternates: {
    canonical: url,
  },
};

const faqs = [
  {
    question: "简谱转指法图怎么用？",
    answer:
      "把数字简谱粘贴到输入框，选择陶笛孔数（六孔或十二孔）和调号（1=C、1=F、1=G），页面会按顺序生成每个音的指法图。点击任意一张指法卡可以试听，也可以打印整张练习条。",
  },
  {
    question: "高音、低音和升降音怎么输入？",
    answer:
      "高音在数字后面加英文单引号，例如 1'；低音加英文逗号，例如 6,。本工具支持本编辑器使用的两种升降音：#6 和 b7。叠两个高音点、叠两个低音点，以及其它升降音暂不支持。",
  },
  {
    question: "为什么有些音没有指法图？",
    answer:
      "每个「孔数 + 调号」组合都有固定的可用音域，超出范围的音没有对应指法。工具会在结果上方列出缺少哪些音，并给出能完整覆盖这段旋律的孔数 / 调号组合；也可以打开音域检测器检查更完整的歌曲。",
  },
  {
    question: "节奏、小节线、休止符和歌词会保留吗？",
    answer:
      "不会。这个工具只转换音高与指法：空格、|、中文逗号、增时线 - 都会被当作分隔或忽略，休止符 0 会统计后忽略，节奏时值和歌词不会显示。如果你要把指法图做成完整曲谱，建议直接使用陶笛谱编辑器。",
  },
  {
    question: "生成的指法图可以打印吗？",
    answer:
      "可以。点击结果上方的「打印这张指法图」，页面会先等候结果里的指法图加载完成，再打开打印预览。打印时会自动隐藏输入框、常见问题和其它网页内容。",
  },
  {
    question: "粘贴的简谱会上传到服务器吗？",
    answer:
      "不会。简谱解析和指法图生成都在你的浏览器里完成，输入框的内容不会发送到服务器。",
  },
];

export default async function JianpuToFingeringPage() {
  const practiceScores = await getPracticeScores({ limit: 3 });

  return (
    <main className="min-h-screen bg-[#fbfaf6] text-zinc-950 dark:bg-[#0b120d] dark:text-white">
      <BreadcrumbSchema
        items={[
          { name: "首页", url: absoluteUrl("/") },
          { name: "简谱转指法图", url },
        ]}
      />
      <FAQPageSchema faqs={faqs} />
      <AppNav currentPath={JIANPU_TO_FINGERING_PATH} />

      <header className="border-b border-zinc-200 bg-[#eef3dd] dark:border-white/10 dark:bg-[#111908]">
        <div className="mx-auto w-full max-w-6xl px-5 py-10 md:py-14">
          <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">
            免费工具 · 简谱转指法
          </p>
          <h1 className="mt-3 max-w-3xl text-3xl font-extrabold leading-tight tracking-normal md:text-5xl">
            简谱转陶笛指法图：粘贴数字谱，生成六孔 / 十二孔指法
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-8 text-zinc-700 md:text-lg dark:text-zinc-200">
            输入一段数字简谱，选择孔数和调号，立刻得到逐音指法图。支持高音点、低音点和
            #6 / b7，点击指法卡可以试听，也可以打印出来贴在手边练习。
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-zinc-600 dark:text-zinc-300">
            <span>2 种孔数 × 3 个调号</span>
            <span>最多 200 个音</span>
            <span>浏览器内完成转换</span>
            <span>可打印</span>
          </div>
          <div className="mt-7 flex flex-wrap gap-3">
            <Button asChild variant="outline" className="h-10 px-4">
              <Link href={OCARINA_FINGERING_TOOL_PATH}>查看完整指法表</Link>
            </Button>
            <Button asChild className="h-10 bg-emerald-700 px-4 text-white hover:bg-emerald-800">
              <Link href="/editor">
                去编辑器做谱
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-6xl px-5 py-10 md:py-14">
        <section aria-label="简谱转指法图工具">
          <JianpuToFingeringConverter />
        </section>

        <section className="mt-12 print:hidden">
          <h2 className="text-2xl font-bold md:text-3xl">怎么用</h2>
          <div className="mt-5 grid gap-3 md:grid-cols-3">
            {[
              {
                title: "1. 粘贴音高",
                desc: "把只想学习的旋律音高粘贴进来，例如 1 2 3 5 6；小节线、节奏符号和歌词会自动忽略。",
              },
              {
                title: "2. 选择孔数与调号",
                desc: "不同孔数、调号的音域与按孔不同。工具会检查你的旋律是否完整覆盖，并提示可切换的组合。",
              },
              {
                title: "3. 试听与打印",
                desc: "点击指法卡试听音高，确认按孔；点击打印，把整条指法图保存成纸质练习条。",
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
        <MoreToolsSection currentPath={JIANPU_TO_FINGERING_PATH} />
        <ToolPracticeScores tool="jianpu-to-fingering" scores={practiceScores} />
      </div>

      <ToolFooter showAudioCredit />
    </main>
  );
}
