interface ToolFaq {
  question: string;
  answer: string;
}

interface ToolFaqListProps {
  faqs: ToolFaq[];
  title?: string;
  className?: string;
}

export function ToolFaqList({
  faqs,
  title = "常见问题",
  className = "",
}: ToolFaqListProps) {
  return (
    <section className={`print:hidden ${className}`.trim()}>
      <h2 className="text-2xl font-bold md:text-3xl">{title}</h2>
      <div className="mt-5 grid gap-3 md:grid-cols-2">
        {faqs.map((faq) => (
          <details
            key={faq.question}
            className="group rounded-lg border border-zinc-200 bg-white p-4 open:shadow-sm dark:border-white/10 dark:bg-white/[0.045]"
          >
            <summary className="cursor-pointer list-none pr-6 text-sm font-semibold text-zinc-950 marker:hidden dark:text-white">
              {faq.question}
            </summary>
            <p className="mt-2 text-sm leading-7 text-zinc-600 dark:text-zinc-300">
              {faq.answer}
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}
