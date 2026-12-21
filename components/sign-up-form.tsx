"use client";

import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { getAuthRedirectUrl } from "@/lib/auth/redirect-url";
import { Button } from "@/components/ui/button";
import { LoadingButtonContent } from "@/components/loading-button-content";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PendingLink } from "@/components/pending-link";
import { sanitizeNextPath } from "@/lib/auth/safe-next";
import {
  buildAcquisitionMetadata,
  readStoredAttribution,
} from "@/lib/analytics/attribution";
import { trackEvent } from "@/lib/analytics/track";

export function SignUpForm({
  className,
  nextPath,
  ...props
}: React.ComponentPropsWithoutRef<"div"> & { nextPath?: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();
  const targetPath = sanitizeNextPath(nextPath);
  const nextQuery = targetPath === "/" ? "" : `?next=${encodeURIComponent(targetPath)}`;

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    setIsLoading(true);
    setError(null);

    if (password !== repeatPassword) {
      setError("两次输入的密码不一致");
      setIsLoading(false);
      return;
    }

    try {
      // 归因随注册一起落库：写进 user_metadata 的 acquisition_* 字段，
      // 这样即使第三方统计没同意 Cookie，也能按渠道切分注册数。
      const attribution = readStoredAttribution();
      const acquisitionMetadata = buildAcquisitionMetadata(attribution);

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: getAuthRedirectUrl("/protected", window.location.origin),
          ...(Object.keys(acquisitionMetadata).length > 0
            ? { data: acquisitionMetadata }
            : {}),
        },
      });
      if (error) throw error;

      trackEvent("sign_up", {
        method: "email",
        channel: attribution?.source,
      });
      
      // 如果用户已经自动登录，先登出，确保用户需要手动登录
      if (data.user && data.session) {
        await supabase.auth.signOut();
      }
      
      // 无论是否自动登录，都跳转到成功页面，让用户手动登录
      router.replace(`/auth/sign-up-success${nextQuery}`);
      router.refresh();
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : "发生错误");
      setIsLoading(false);
    }
  };

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">注册</CardTitle>
          <CardDescription>创建新账户，注册后需要验证邮箱</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSignUp}>
            <div className="flex flex-col gap-6">
              <div className="grid gap-2">
                <Label htmlFor="email">邮箱</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="m@example.com"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <div className="flex items-center">
                  <Label htmlFor="password">密码</Label>
                </div>
                <Input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <div className="flex items-center">
                  <Label htmlFor="repeat-password">确认密码</Label>
                </div>
                <Input
                  id="repeat-password"
                  type="password"
                  required
                  value={repeatPassword}
                  onChange={(e) => setRepeatPassword(e.target.value)}
                />
              </div>
              <p className="text-xs leading-5 text-muted-foreground">
                注册后我们会向您的邮箱发送确认邮件，请点击邮件中的链接完成验证，然后再登录。
              </p>
              {error && <p className="text-sm text-red-500">{error}</p>}
              <Button type="submit" className="w-full" disabled={isLoading}>
                <LoadingButtonContent loading={isLoading} loadingText="创建账户中...">
                  注册
                </LoadingButtonContent>
              </Button>
            </div>
            <div className="mt-4 text-center text-sm">
              已有账户？{" "}
              <PendingLink
                href={`/auth/login${nextQuery}`}
                className="underline underline-offset-4"
                pendingText="打开中..."
              >
                立即登录
              </PendingLink>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
