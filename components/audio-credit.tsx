import { cn } from "@/lib/utils";

interface SolfegeAudioCreditProps {
  className?: string;
}

/**
 * 唱名声库署名与 AI 合成声明。
 * Qixuan / 绮萱声库要求在公开平台注明 AI 合成、声库名与 DiffSinger。
 * 只要页面提供了唱名试听/播放，就应展示这份声明。
 */
export function SolfegeAudioCredit({ className }: SolfegeAudioCreditProps) {
  const linkClassName =
    "underline underline-offset-2 hover:text-zinc-600 dark:hover:text-slate-300";

  return (
    <p
      className={cn(
        "max-w-2xl text-center text-[11px] leading-5 text-zinc-400 dark:text-slate-500",
        className
      )}
    >
      唱名音源：AI 合成（
      <a
        href="https://github.com/yqzhishen/qixuan-diffsinger"
        target="_blank"
        rel="noopener noreferrer nofollow"
        className={linkClassName}
      >
        Qixuan / 绮萱
      </a>
      {" "}声库 · DiffSinger 合成技术，经{" "}
      <a
        href="https://sightsinger.app/"
        target="_blank"
        rel="noopener noreferrer nofollow"
        className={linkClassName}
      >
        SightSinger
      </a>
      {" "}生成；已剪辑、音量归一与变调）。
    </p>
  );
}
