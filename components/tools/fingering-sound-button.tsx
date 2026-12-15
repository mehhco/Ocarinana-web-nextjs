"use client";

import type { ReactNode } from "react";
import { playFingeringNotePreview } from "@/lib/audio/ocarina-audio";
import type { FingeringRegister } from "@/lib/tools/fingering-chart";
import type { KeySignature } from "@/lib/editor/types";

interface FingeringSoundButtonProps {
  degree: string;
  register: FingeringRegister;
  keySignature: KeySignature;
  ariaLabel: string;
  className?: string;
  children: ReactNode;
}

/**
 * 指法表卡片：点击（或键盘 Enter/Space）试听该音。
 * 打印时仍然是普通的卡片内容。
 */
export function FingeringSoundButton({
  degree,
  register,
  keySignature,
  ariaLabel,
  className,
  children,
}: FingeringSoundButtonProps) {
  return (
    <button
      type="button"
      data-fingering-card
      aria-label={ariaLabel}
      title="点击试听"
      onClick={() => playFingeringNotePreview(degree, register, keySignature)}
      className={className}
    >
      {children}
    </button>
  );
}
