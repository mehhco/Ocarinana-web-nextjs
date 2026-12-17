import type { ReactNode } from "react";
import { createClient } from "@/lib/supabase/server";
import { AuthButton } from "@/components/auth-button";
import { AppNavTabs, type AppNavItem } from "@/components/app-nav-tabs";
import { LanguageSwitch } from "@/components/language-switch";
import { isAdminUserId } from "@/lib/admin/access";
import {
  JIANPU_TO_FINGERING_PATH,
  METRONOME_PATH,
  OCARINA_FINGERING_TOOL_PATH,
  OCARINA_RANGE_CHECKER_TOOL_PATH,
  OCARINA_SELECTOR_PATH,
  OCARINA_TUNER_PATH,
  TOOLS_HUB_PATH,
} from "@/lib/tools/tool-catalog";

interface AppNavProps {
  currentPath?: string;
  authSlot?: ReactNode;
  variant?: "default" | "banner" | "classroom" | "shop";
}

export async function AppNav({
  currentPath = "/",
  authSlot,
  variant = "default",
}: AppNavProps) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  const userEmail = typeof data?.claims?.email === "string" ? data.claims.email : null;
  const isAdmin = await isAdminUserId(userId);

  const navItems: AppNavItem[] = [
    ...(userId
      ? [
          {
            href: "/protected/me/scores",
            label: "我的",
            activeWhen: ["/protected/me", "/notes"],
          },
        ]
      : []),
    ...(isAdmin
      ? [
          {
            href: "/protected/admin",
            label: "后台",
            activeWhen: ["/protected/admin"],
          },
        ]
      : []),
    { href: "/scores", label: "乐谱广场" },
    { href: "/music-classroom", label: "音乐课堂" },
    {
      href: TOOLS_HUB_PATH,
      label: "工具",
      exact: true,
      // 「指法表」仍是独立入口；其它工具页用「工具」作为激活态。
      activeWhen: [
        OCARINA_RANGE_CHECKER_TOOL_PATH,
        JIANPU_TO_FINGERING_PATH,
        METRONOME_PATH,
        OCARINA_TUNER_PATH,
        OCARINA_SELECTOR_PATH,
      ],
    },
    { href: OCARINA_FINGERING_TOOL_PATH, label: "指法表" },
    { href: "/shop", label: "陶笛推荐" },
  ];

  return (
    <AppNavTabs
      items={navItems}
      currentPath={currentPath}
      authSlot={
        <div className="flex items-center gap-2">
          <LanguageSwitch
            href="/en"
            hrefLang="en"
            label="EN"
            title="Switch to English"
          />
          {authSlot ?? <AuthButton userEmail={userEmail} />}
        </div>
      }
      variant={variant}
    />
  );
}
