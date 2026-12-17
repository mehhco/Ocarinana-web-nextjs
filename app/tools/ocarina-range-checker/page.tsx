import type { Metadata } from "next";
import Link from "next/link";
import { AppNav } from "@/components/app-nav";
import { LazyThemeSwitcher } from "@/components/lazy-components";
import { BreadcrumbSchema, FAQPageSchema } from "@/components/seo/structured-data";
import { MoreToolsSection } from "@/components/tools/more-tools-section";
import { ToolPracticeScores } from "@/components/tools/tool-practice-scores";
import { RangeChecker } from "@/components/tools/range-checker";
import { getPracticeScores } from "@/lib/tools/practice-scores";
import { getRangeCheckScores } from "@/lib/tools/range-checker-data";
import { OCARINA_RANGE_CHECKER_TOOL_PATH as RANGE_CHECKER_PATH } from "@/lib/tools/tool-catalog";
import { absoluteUrl } from "@/lib/seo/site";
import { SiteOwnerContact } from "../../site-owner-contact";

export const revalidate = 3600;

const url = absoluteUrl(RANGE_CHECKER_PATH);

export const metadata: Metadata = {
  title: "陶笛音域检测：六孔/十二孔能吹吗？C/F/G 调适配查询",
  description:
    "输入一首歌的最高音和最低音，或直接选择站内曲谱，检查六孔、十二孔陶笛在 1=C、1=F、1=G 三套指法下能不能完整吹奏、缺哪些音，并给出可吹的版本。",
  keywords: [
    "陶笛音域检测",
    "六孔陶笛能吹什么歌",
    "十二孔陶笛音域",
    "陶笛能不能吹",
    "陶笛音域查询",
    "陶笛换调",
    "陶笛指法表",
    "ocarina range checker",
  ],
  openGraph: {
    title: "陶笛音域检测：这首歌六孔/十二孔能吹吗？",
    description:
      "按最高音和最低音判断六孔、十二孔陶笛在 C / F / G 调下能否完整吹奏，缺哪个音一目了然。",
    type: "website",
    url,
    locale: "zh_CN",
  },
  twitter: {
    card: "summary_large_image",
    title: "陶笛音域检测：六孔/十二孔能吹吗？",
    description:
      "输入歌名或最高/最低音，检查六孔、十二孔陶笛在 1=C / 1=F / 1=G 下是否完整覆盖。",
  },
  alternates: {
    canonical: url,
  },
};

const faqs = [
  {
    question: "陶笛音域检测器能做什么？",
    answer:
      "输入一首歌的最高音和最低音，或者直接选择站内公开曲谱，就能看到六孔、十二孔陶笛在 1=C、1=F、1=G 三套指法下是否完整覆盖这首曲子；不能覆盖时会列出缺哪些音，并给出能吹的组合。",
  },
  {
    question: "为什么同一首歌换个调号就能吹了？",
    answer:
      "不同调号的指法表覆盖的音不同。例如六孔 1=C 能从低音7吹到高音4，六孔 1=F 则从低音4到高音1。把 1=C 换成 1=F 相当于整体移调，实际音高也会跟着变，所以要先确认能不能接受移调。",
  },
  {
    question: "六孔和十二孔陶笛的音域差多少？",
    answer:
      "以 1=C 为例，六孔可用音域是低音7到高音4，十二孔是低音6到高音4；十二孔多了一个低音6，高音相同。1=F 时六孔是低音4到高音1，十二孔是低音3到高音1；1=G 的可用音也不同。",
  },
  {
    question: "检测结果说缺音，怎么办？",
    answer:
      "先看能不能换孔数或换调号；六种组合都不行，就需要移调、改写旋律，或者换音域更大的多管陶笛。也可以在编辑器里把超出音域的音改到可用范围内。",
  },
  {
    question: "手动输入的音域为什么不算升降音？",
    answer:
      "手动输入只填最高音和最低音时，页面按区间内的自然音级（1 到 7）估算，不包含 #6 和 b7。选择站内曲谱时会读取谱面实际出现的所有音，包括升降音，再逐个对照指法表判断。",
  },
];

const rangeRows = [
  { instrument: "六孔", C: "低音7 ～ 高音4", F: "低音4 ～ 高音1", G: "低音3 ～ #6" },
  { instrument: "十二孔", C: "低音6 ～ 高音4", F: "低音3 ～ 高音1", G: "低音2 ～ 7" },
];

export default async function OcarinaRangeCheckerPage() {
  const [scores, practiceScores] = await Promise.all([
    getRangeCheckScores(),
    getPracticeScores({ limit: 3 }),
  ]);

  return (
    <main className="min-h-screen bg-[#fbfaf6] text-zinc-950 dark:bg-[#0b120d] dark:text-white">
      <BreadcrumbSchema
        items={[
          { name: "首页", url: absoluteUrl("/") },
          { name: "陶笛音域检测", url },
        ]}
      />
      <FAQPageSchema faqs={faqs} />
      <AppNav currentPath={RANGE_CHECKER_PATH} />

      <header className="border-b border-zinc-200 bg-[#eef3dd] dark:border-white/10 dark:bg-[#111908]">
        <div className="mx-auto w-full max-w-6xl px-5 py-10 md:py-14">
          <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">
            免费工具 · 音域匹配
          </p>
          <h1 className="mt-3 max-w-3xl text-3xl font-extrabold leading-tight tracking-normal md:text-5xl">
            陶笛音域检测：这首歌六孔 / 十二孔能吹吗？
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-8 text-zinc-700 md:text-lg dark:text-zinc-200">
            输入歌名或最高 / 最低音，立刻看到六孔、十二孔陶笛在 1=C、1=F、1=G 三套指法下是否完整覆盖，
            缺哪个音，以及站内能直接打开的版本。
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-zinc-600 dark:text-zinc-300">
            <span>6 种孔数 × 调号组合</span>
            <span>按谱面实际音符判断</span>
            <span>免费、免登录</span>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-6xl px-5 py-8 space-y-8">
        <RangeChecker scores={scores} />

        <section className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-white/10 dark:bg-white/[0.045] md:p-6">
          <h2 className="text-lg font-bold">音域对照表</h2>
          <p className="mt-1 text-sm leading-6 text-zinc-600 dark:text-slate-300">
            判断依据是编辑器与指法表实际使用的同一套指法数据。下面这张表可以直接当作速查：
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-xs text-zinc-500 dark:border-white/10 dark:text-slate-400">
                  <th className="py-2 pr-3 font-medium">孔数</th>
                  <th className="py-2 pr-3 font-medium">1=C</th>
                  <th className="py-2 pr-3 font-medium">1=F</th>
                  <th className="py-2 font-medium">1=G</th>
                </tr>
              </thead>
              <tbody>
                {rangeRows.map((row) => (
                  <tr key={row.instrument} className="border-b border-zinc-100 last:border-0 dark:border-white/5">
                    <th className="py-2.5 pr-3 font-semibold text-zinc-900 dark:text-white">{row.instrument}</th>
                    <td className="py-2.5 pr-3 text-zinc-700 dark:text-slate-300">{row.C}</td>
                    <td className="py-2.5 pr-3 text-zinc-700 dark:text-slate-300">{row.F}</td>
                    <td className="py-2.5 text-zinc-700 dark:text-slate-300">{row.G}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs leading-5 text-zinc-500 dark:text-slate-400">
            “可吹”只表示所有音在该孔数、该调号的指法表里都有对应按法，不代表谱面一定没有错音或节奏问题。
          </p>
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-white/10 dark:bg-white/[0.045] md:p-6">
          <h2 className="text-lg font-bold">常见问题</h2>
          <div className="mt-4 space-y-4">
            {faqs.map((faq) => (
              <div key={faq.question}>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">{faq.question}</h3>
                <p className="mt-1 text-sm leading-7 text-zinc-600 dark:text-slate-300">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-white/10 dark:bg-white/[0.045] md:p-6">
          <h2 className="text-lg font-bold">接着做点什么</h2>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {[
              {
                href: "/tools/ocarina-fingering",
                title: "陶笛指法表",
                desc: "六孔 / 十二孔 × C / F / G 的完整按孔图，可打印、可点音试听。",
              },
              {
                href: "/scores",
                title: "乐谱广场",
                desc: "看看站内已经有哪些公开曲谱，直接对照音域练。",
              },
              {
                href: "/editor",
                title: "做一个自己的谱",
                desc: "在编辑器里改调号、改音，边做边检查是否超出音域。",
              },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group rounded-lg border border-zinc-200 bg-white p-5 transition-[border-color,transform] hover:-translate-y-0.5 hover:border-emerald-700 dark:border-white/10 dark:bg-white/[0.045]"
              >
                <h3 className="text-sm font-semibold text-zinc-950 group-hover:text-emerald-800 dark:text-white dark:group-hover:text-emerald-300">
                  {item.title}
                </h3>
                <p className="mt-2 text-xs leading-6 text-zinc-500 dark:text-zinc-400">{item.desc}</p>
              </Link>
            ))}
          </div>
        </section>

        <MoreToolsSection currentPath={RANGE_CHECKER_PATH} />
        <ToolPracticeScores tool="ocarina-range-checker" scores={practiceScores} />
      </div>

      <footer className="border-t border-zinc-200 px-5 py-10 text-xs dark:border-white/10">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-5">
          <SiteOwnerContact align="center" />
          <div className="flex items-center justify-center gap-8 text-center">
            <p>© {new Date().getFullYear()} Ocarinana · 陶笛谱生成器</p>
            <LazyThemeSwitcher />
          </div>
        </div>
      </footer>
    </main>
  );
}
