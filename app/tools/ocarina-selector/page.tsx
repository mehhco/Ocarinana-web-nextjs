import type { Metadata } from "next";
import Link from "next/link";
import { AppNav } from "@/components/app-nav";
import { BreadcrumbSchema, FAQPageSchema } from "@/components/seo/structured-data";
import { MoreToolsSection } from "@/components/tools/more-tools-section";
import { OcarinaSelector } from "@/components/tools/ocarina-selector";
import { ToolFaqList } from "@/components/tools/tool-faq-list";
import { ToolFooter } from "@/components/tools/tool-footer";
import { ToolPracticeScores } from "@/components/tools/tool-practice-scores";
import { getPracticeScores } from "@/lib/tools/practice-scores";
import {
  OCARINA_FINGERING_TOOL_PATH,
  OCARINA_RANGE_CHECKER_TOOL_PATH,
  OCARINA_SELECTOR_PATH,
} from "@/lib/tools/tool-catalog";
import { absoluteUrl } from "@/lib/seo/site";

export const revalidate = 3600;

const url = absoluteUrl(OCARINA_SELECTOR_PATH);

export const metadata: Metadata = {
  title: "六孔还是十二孔陶笛？3 个问题选出第一支陶笛",
  description:
    "不确定第一支陶笛买六孔还是十二孔？回答 3 个问题，根据常吹曲目、音域需求和学习方式得到建议，并推荐可以先练的站内曲谱。",
  keywords: [
    "六孔还是十二孔",
    "陶笛选哪个",
    "陶笛入门",
    "六孔陶笛和十二孔区别",
    "陶笛选笛器",
    "六孔陶笛音域",
    "十二孔陶笛音域",
    "ocarina 6 vs 12 hole",
  ],
  openGraph: {
    title: "六孔还是十二孔陶笛？3 个问题帮你选",
    description:
      "根据常吹曲目、音域需求和学习方式，给出第一支陶笛的孔数建议与练手曲目。",
    type: "website",
    url,
    locale: "zh_CN",
  },
  twitter: {
    card: "summary_large_image",
    title: "六孔还是十二孔陶笛？3 个问题帮你选",
    description:
      "回答 3 个问题，得到第一支陶笛的孔数建议和可以先练的曲谱。",
  },
  alternates: {
    canonical: url,
  },
};

const faqs = [
  {
    question: "六孔和十二孔陶笛到底怎么选？",
    answer:
      "如果主要吹儿歌、课堂入门曲，希望容易上手、成本低或给孩子用，六孔更合适；如果常吹流行歌、影视 / 游戏配乐，希望低音更完整，或者准备长期系统学习，十二孔更省心。这个页面会按你的曲目、音域和学习方式给出建议。",
  },
  {
    question: "零基础，或者给孩子买，选哪个？",
    answer:
      "零基础、低预算或给孩子先试试，优先考虑六孔：孔位少、容易按，入门曲目覆盖也足够。如果孩子已经明确要吹流行曲、游戏配乐，或有老师带，十二孔的音域和版本选择会更宽。",
  },
  {
    question: "六孔和十二孔的音域差多少？",
    answer:
      "以本站指法表为准：1=C 时六孔是低音7到高音4，十二孔是低音6到高音4（多一个低音6）；1=F 时六孔是低音4到高音1，十二孔是低音3到高音1；1=G 时六孔是低音3到升6，十二孔是低音2到中音7。",
  },
  {
    question: "1=C、1=F、1=G 三个调怎么选？",
    answer:
      "第一支陶笛建议先选 1=C，拿到手能直接对照本站大部分入门谱。确定自己要吹的歌以后，可以用音域检测器检查这首歌在 1=C、1=F、1=G 下分别能不能吹，再决定要不要选别的调。",
  },
  {
    question: "先买六孔，以后能吹流行歌吗？",
    answer:
      "很多流行歌可以用六孔吹，但音域跨度大的歌在六孔上可能需要移调或改写。建议先看你最想吹的那几首歌的谱；本站的音域检测器会显示六种孔数 × 调号组合里哪些能完整覆盖。",
  },
  {
    question: "这个选笛器会收集我的回答吗？",
    answer:
      "不会。三个问题只在你当前页面里计算，刷新页面就清空；不会绑定账号，也不会把答案发给服务器。",
  },
];

const rangeRows = [
  {
    key: "1=C",
    sixHole: "低音7 ～ 高音4",
    twelveHole: "低音6 ～ 高音4",
  },
  {
    key: "1=F",
    sixHole: "低音4 ～ 高音1",
    twelveHole: "低音3 ～ 高音1",
  },
  {
    key: "1=G",
    sixHole: "低音3 ～ #6",
    twelveHole: "低音2 ～ 7",
  },
];

export default async function OcarinaSelectorPage() {
  const practiceScores = await getPracticeScores({ limit: 200 });

  return (
    <main className="min-h-screen bg-[#fbfaf6] text-zinc-950 dark:bg-[#0b120d] dark:text-white">
      <BreadcrumbSchema
        items={[
          { name: "首页", url: absoluteUrl("/") },
          { name: "六孔 / 十二孔选笛器", url },
        ]}
      />
      <FAQPageSchema faqs={faqs} />
      <AppNav currentPath={OCARINA_SELECTOR_PATH} />

      <header className="border-b border-zinc-200 bg-[#eef3dd] dark:border-white/10 dark:bg-[#111908]">
        <div className="mx-auto w-full max-w-6xl px-5 py-10 md:py-14">
          <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">
            免费工具 · 第一支陶笛怎么选
          </p>
          <h1 className="mt-3 max-w-3xl text-3xl font-extrabold leading-tight tracking-normal md:text-5xl">
            六孔还是十二孔？3 个问题选出第一支陶笛
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-8 text-zinc-700 md:text-lg dark:text-zinc-200">
            说说你想吹什么、要多宽的音域、准备怎么学，大约 30
            秒后就能看到孔数建议、选择理由和可以先练的曲谱。
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-zinc-600 dark:text-zinc-300">
            <span>3 个问题</span>
            <span>约 30 秒</span>
            <span>带推荐曲谱</span>
            <span>页面内计算，不收集答案</span>
          </div>
          <div className="mt-7 flex flex-wrap gap-4">
            <Link
              href={OCARINA_FINGERING_TOOL_PATH}
              className="text-sm font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
            >
              先看六孔 / 十二孔指法表 →
            </Link>
            <Link
              href={OCARINA_RANGE_CHECKER_TOOL_PATH}
              className="text-sm font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
            >
              用音域检测器查具体歌曲 →
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-6xl px-5 py-10 md:py-14">
        <section aria-label="六孔 / 十二孔选笛器">
          <OcarinaSelector practiceScores={practiceScores} />
        </section>

        <section className="mt-12 print:hidden">
          <h2 className="text-2xl font-bold md:text-3xl">一张表看懂音域差别</h2>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-zinc-600 dark:text-zinc-300">
            音域会随孔数和调号一起变化。下面按本站指法表的可用音域整理；具体到一首歌是否能吹，还要看歌里实际出现了哪些音。
          </p>
          <div className="mt-4 overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-white/10 dark:bg-white/[0.045]">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50/70 text-xs text-zinc-500 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-3 font-medium">调号</th>
                  <th className="px-4 py-3 font-medium">六孔陶笛</th>
                  <th className="px-4 py-3 font-medium">十二孔陶笛</th>
                </tr>
              </thead>
              <tbody>
                {rangeRows.map((row) => (
                  <tr
                    key={row.key}
                    className="border-b border-zinc-100 last:border-0 dark:border-white/5"
                  >
                    <td className="px-4 py-3 font-semibold text-zinc-950 dark:text-white">
                      {row.key}
                    </td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-300">
                      {row.sixHole}
                    </td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-300">
                      {row.twelveHole}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs leading-6 text-zinc-500 dark:text-zinc-400">
            注意：同一首歌换个调号也能改变可用音域，但实际音高会跟着移调。更完整的判断可以交给{" "}
            <Link
              href={OCARINA_RANGE_CHECKER_TOOL_PATH}
              className="font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
            >
              音域检测器
            </Link>
            ，它会读取站内曲谱的全部音高。
          </p>
        </section>

        <ToolFaqList faqs={faqs} className="mt-14" />
        <MoreToolsSection currentPath={OCARINA_SELECTOR_PATH} />
        <ToolPracticeScores
          tool="ocarina-selector"
          scores={practiceScores.slice(0, 3)}
        />
      </div>

      <ToolFooter />
    </main>
  );
}
