import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowUpRight,
  BookOpen,
  FileText,
  ListChecks,
  Mic,
  Target,
  Timer,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { AppNav } from "@/components/app-nav";
import { Button } from "@/components/ui/button";
import { BreadcrumbSchema, FAQPageSchema } from "@/components/seo/structured-data";
import { ToolFaqList } from "@/components/tools/tool-faq-list";
import { ToolFooter } from "@/components/tools/tool-footer";
import { ToolPracticeScores } from "@/components/tools/tool-practice-scores";
import { getPracticeScores } from "@/lib/tools/practice-scores";
import {
  JIANPU_TO_FINGERING_PATH,
  METRONOME_PATH,
  OCARINA_FINGERING_TOOL_PATH,
  OCARINA_RANGE_CHECKER_TOOL_PATH,
  OCARINA_SELECTOR_PATH,
  OCARINA_TUNER_PATH,
  TOOL_CATALOG,
  TOOLS_HUB_PATH,
} from "@/lib/tools/tool-catalog";
import { absoluteUrl } from "@/lib/seo/site";

export const revalidate = 3600;

const url = absoluteUrl(TOOLS_HUB_PATH);

export const metadata: Metadata = {
  title: "陶笛工具大全：指法表、音域检测、简谱转指法、节拍器、调音器、选笛器",
  description:
    "Ocarinana 免费陶笛工具合集：六孔 / 十二孔指法表、音域检测、简谱转指法图、在线节拍器、麦克风调音器和六孔 / 十二孔选笛器。",
  keywords: [
    "陶笛工具",
    "陶笛在线工具",
    "陶笛指法表",
    "陶笛音域检测",
    "简谱转陶笛谱",
    "陶笛节拍器",
    "陶笛调音器",
    "六孔还是十二孔",
    "ocarina tools",
  ],
  openGraph: {
    title: "陶笛工具大全：6 个免费在线工具",
    description:
      "从选笛、查指法到把简谱转成指法图，再到节拍器和调音器，一页找齐。",
    type: "website",
    url,
    locale: "zh_CN",
  },
  twitter: {
    card: "summary_large_image",
    title: "陶笛工具大全：6 个免费在线工具",
    description:
      "指法表、音域检测、简谱转指法、节拍器、调音器、选笛器一页找齐。",
  },
  alternates: {
    canonical: url,
  },
};

const faqs = [
  {
    question: "这些陶笛工具都免费吗？需要登录吗？",
    answer:
      "目前这些工具都免费开放，使用指法表、音域检测、简谱转指法、节拍器、调音器和选笛器都不需要登录。编辑器、导出和曲谱广场的登录要求以对应页面为准。",
  },
  {
    question: "我是零基础，应该从哪个工具开始？",
    answer:
      "如果还没买陶笛，先用「六孔 / 十二孔选笛器」；已经拿到陶笛，就打开「陶笛指法表」熟悉按孔，再用「音域检测器」核对想吹的歌，最后到乐谱广场挑一首歌练习。",
  },
  {
    question: "工具里的指法和音域数据是从哪里来的？",
    answer:
      "指法表和编辑器共用同一套指法映射，音域检测会读取公开曲谱里实际出现的音高；简谱转换器也用同一套指法表，所以工具之间的结果可以互相对照。",
  },
  {
    question: "手机和电脑都能用吗？",
    answer:
      "可以。指法表、简谱转换、节拍器、音域检测和选笛器都在浏览器里运行；调音器需要使用麦克风，建议在 HTTPS 页面使用最新版手机浏览器，并在弹窗里允许麦克风权限。",
  },
  {
    question: "我粘贴的简谱、选笛答案和麦克风声音会被上传或保存吗？",
    answer:
      "简谱转换和选笛答案都在当前页面本地计算，不会发送到服务器；调音器的麦克风音频只在浏览器内存中分析，不保存、不上传。为了支持节拍器和调音器离线使用，浏览器会在本机缓存这两个工具的页面和静态资源。",
  },
  {
    question: "哪些工具没有网络也能用？",
    answer:
      "节拍器和调音器在首次联网打开后，会尝试把页面和静态资源缓存到本机；之后断网或本地服务不可用时也能重载页面继续使用（需要浏览器支持 Service Worker）。指法表、简谱转换和选笛器仍需要先联网打开页面。",
  },
];

const TOOL_ICONS: Record<string, LucideIcon> = {
  [OCARINA_FINGERING_TOOL_PATH]: BookOpen,
  [OCARINA_RANGE_CHECKER_TOOL_PATH]: Target,
  [JIANPU_TO_FINGERING_PATH]: FileText,
  [METRONOME_PATH]: Timer,
  [OCARINA_TUNER_PATH]: Mic,
  [OCARINA_SELECTOR_PATH]: ListChecks,
};

const workflowLinks = [
  {
    title: "第一次买陶笛",
    description: "先确定孔数，再看音域和指法。",
    links: [
      { href: OCARINA_SELECTOR_PATH, label: "选笛器" },
      { href: OCARINA_FINGERING_TOOL_PATH, label: "指法表" },
      { href: OCARINA_RANGE_CHECKER_TOOL_PATH, label: "音域检测" },
    ],
  },
  {
    title: "想把简谱变成指法图",
    description: "粘贴数字谱，逐音生成并打印。",
    links: [
      { href: JIANPU_TO_FINGERING_PATH, label: "简谱转指法图" },
    ],
  },
  {
    title: "练习和校音",
    description: "先用节拍器稳节奏，再用调音器校音高。",
    links: [
      { href: METRONOME_PATH, label: "节拍器" },
      { href: OCARINA_TUNER_PATH, label: "调音器" },
      { href: "/scores", label: "去挑一首歌" },
    ],
  },
];

export default async function ToolsHubPage() {
  const practiceScores = await getPracticeScores({ limit: 3 });

  return (
    <main className="min-h-screen bg-[#fbfaf6] text-zinc-950 dark:bg-[#0b120d] dark:text-white">
      <BreadcrumbSchema
        items={[
          { name: "首页", url: absoluteUrl("/") },
          { name: "陶笛工具", url },
        ]}
      />
      <FAQPageSchema faqs={faqs} />
      <AppNav currentPath={TOOLS_HUB_PATH} />

      <header className="border-b border-zinc-200 bg-[#eef3dd] dark:border-white/10 dark:bg-[#111908]">
        <div className="mx-auto w-full max-w-6xl px-5 py-10 md:py-14">
          <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">
            免费工具 · 陶笛工具箱
          </p>
          <h1 className="mt-3 max-w-4xl text-3xl font-extrabold leading-tight tracking-normal md:text-5xl">
            陶笛工具大全：从选笛到跟练，一页找齐
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-8 text-zinc-700 md:text-lg dark:text-zinc-200">
            查指法、测音域、把简谱转成指法图、跟节拍器练习、用麦克风校音，或者先帮自己选一支陶笛。
            所有工具都围绕六孔 / 十二孔陶笛，免登录使用。
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-zinc-600 dark:text-zinc-300">
            <span>6 个免费工具</span>
            <span>支持手机浏览器</span>
            <span>与编辑器共用指法数据</span>
            <span>节拍器 / 调音器支持离线</span>
          </div>
          <div className="mt-7 flex flex-wrap gap-3">
            <Button asChild className="h-10 bg-emerald-700 px-4 text-white hover:bg-emerald-800">
              <Link href="/scores">
                去乐谱广场练手
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" className="h-10 px-4">
              <Link href="/editor">打开陶笛谱编辑器</Link>
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-6xl px-5 py-10 md:py-14">
        <section aria-labelledby="tools-list-heading">
          <h2 id="tools-list-heading" className="text-2xl font-bold md:text-3xl">
            选择你要用的工具
          </h2>
          <div className="mt-5 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {TOOL_CATALOG.map((tool) => {
              const Icon = TOOL_ICONS[tool.href] ?? BookOpen;

              return (
                <Link
                  key={tool.href}
                  href={tool.href}
                  aria-label={`${tool.name}：${tool.description}`}
                  className="group flex h-full flex-col rounded-xl border border-zinc-200 bg-white p-5 transition-[border-color,transform] hover:-translate-y-0.5 hover:border-emerald-700 dark:border-white/10 dark:bg-white/[0.045]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="flex h-10 w-10 flex-none items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300">
                      <Icon className="h-5 w-5" />
                    </span>
                    {tool.tag ? (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-200">
                        {tool.tag}
                      </span>
                    ) : null}
                  </div>
                  <h3 className="mt-4 text-base font-bold text-zinc-950 group-hover:text-emerald-800 dark:text-white dark:group-hover:text-emerald-300">
                    {tool.name}
                  </h3>
                  <p className="mt-2 flex-1 text-xs leading-6 text-zinc-500 dark:text-zinc-400">
                    {tool.description}
                  </p>
                  <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                    打开工具
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        <section className="mt-14">
          <h2 className="text-2xl font-bold md:text-3xl">按现在的需要找工具</h2>
          <div className="mt-5 grid gap-3 md:grid-cols-3">
            {workflowLinks.map((workflow) => (
              <div
                key={workflow.title}
                className="rounded-lg border border-zinc-200 bg-white p-5 dark:border-white/10 dark:bg-white/[0.045]"
              >
                <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                  {workflow.title}
                </h3>
                <p className="mt-2 text-xs leading-6 text-zinc-500 dark:text-zinc-400">
                  {workflow.description}
                </p>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
                  {workflow.links.map((link) => (
                    <Link
                      key={link.href}
                      href={link.href}
                      className="text-xs font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
                    >
                      {link.label}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        <ToolFaqList faqs={faqs} className="mt-14" />
        <ToolPracticeScores tool="tools-hub" scores={practiceScores} />
      </div>

      <ToolFooter />
    </main>
  );
}
