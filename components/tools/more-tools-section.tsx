import Link from "next/link";
import { getOtherToolItems, TOOLS_HUB_PATH } from "@/lib/tools/tool-catalog";

interface MoreToolsSectionProps {
  currentPath: string;
  className?: string;
}

export function MoreToolsSection({
  currentPath,
  className = "",
}: MoreToolsSectionProps) {
  const items = getOtherToolItems(currentPath);

  return (
    <section className={`mt-14 print:hidden ${className}`.trim()}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-xl font-bold">更多陶笛工具</h2>
        <Link
          href={TOOLS_HUB_PATH}
          className="text-xs font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
        >
          全部工具 →
        </Link>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-3">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-label={`${item.name}：${item.description}`}
            className="group rounded-lg border border-zinc-200 bg-white p-5 transition-[border-color,transform] hover:-translate-y-0.5 hover:border-emerald-700 dark:border-white/10 dark:bg-white/[0.045]"
          >
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-zinc-950 group-hover:text-emerald-800 dark:text-white dark:group-hover:text-emerald-300">
                {item.name}
              </h3>
              {item.tag ? (
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-200">
                  {item.tag}
                </span>
              ) : null}
            </div>
            <p className="mt-2 text-xs leading-6 text-zinc-500 dark:text-slate-400">
              {item.description}
            </p>
          </Link>
        ))}
      </div>
    </section>
  );
}
