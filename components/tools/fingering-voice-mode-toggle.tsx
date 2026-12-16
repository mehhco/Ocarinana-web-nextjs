"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { PlaybackVoiceMode } from "@/lib/audio/solfege";
import {
  readVoiceModePreference,
  writeVoiceModePreference,
} from "@/lib/audio/voice-mode-preference";
import { loadSolfegeSamples } from "@/lib/audio/solfege-samples";

export function FingeringVoiceModeToggle() {
  const [voiceMode, setVoiceMode] = useState<PlaybackVoiceMode>("tone");

  useEffect(() => {
    const stored = readVoiceModePreference();

    setVoiceMode(stored);

    if (stored === "solfege") {
      void loadSolfegeSamples();
    }
  }, []);

  const toggle = () => {
    const next: PlaybackVoiceMode = voiceMode === "solfege" ? "tone" : "solfege";

    setVoiceMode(next);
    writeVoiceModePreference(next);

    if (next === "solfege") {
      void loadSolfegeSamples();
    }
  };

  const isSolfege = voiceMode === "solfege";

  return (
    <Button
      type="button"
      variant="outline"
      aria-pressed={isSolfege}
      onClick={toggle}
      title="点击指法卡时用 AI 唱名（Qixuan / 绮萱童声）唱出音高（比陶笛低八度）"
      className={cn(
        "h-11 px-5",
        isSolfege &&
          "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-200"
      )}
    >
      {isSolfege ? "AI 唱名：开" : "AI 唱名：关"}
    </Button>
  );
}
