import { SolfegeAudioCredit } from "@/components/audio-credit";
import { LazyThemeSwitcher } from "@/components/lazy-components";
import { SiteOwnerContact } from "@/app/site-owner-contact";

interface ToolFooterProps {
  showAudioCredit?: boolean;
}

export function ToolFooter({ showAudioCredit = false }: ToolFooterProps) {
  return (
    <footer className="border-t border-zinc-200 px-5 py-10 text-xs dark:border-white/10 print:hidden">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-5">
        <SiteOwnerContact align="center" />
        {showAudioCredit ? <SolfegeAudioCredit /> : null}
        <div className="flex items-center justify-center gap-8 text-center">
          <p>© {new Date().getFullYear()} Ocarinana · 陶笛谱生成器</p>
          <LazyThemeSwitcher />
        </div>
      </div>
    </footer>
  );
}
