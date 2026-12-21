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
import { useState } from "react";
import { PendingLink } from "@/components/pending-link";

export function ForgotPasswordForm({
  className,
  ...props
}: React.ComponentPropsWithoutRef<"div">) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    setIsLoading(true);
    setError(null);

    try {
      // The url which will be included in the email. This URL needs to be configured in your redirect URLs in the Supabase dashboard at https://supabase.com/dashboard/project/_/auth/url-configuration
      // NEXT_PUBLIC_APP_URL is preferred so preview deployments never leak their
      // origin into the email; if the URL is not allowlisted Supabase falls back
      // to the project "Site URL" instead.
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: getAuthRedirectUrl("/auth/update-password", window.location.origin),
      });
      if (error) throw error;
      setSuccess(true);
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : "发生错误");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      {success ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">请查收邮件</CardTitle>
            <CardDescription>密码重置说明已发送</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              如果您使用邮箱和密码注册，您将收到一封密码重置邮件。
            </p>
            <p className="mt-3 text-sm text-muted-foreground">
              没有收到？请检查垃圾箱、垃圾邮件或广告邮件，稍等片刻再查看。使用 QQ
              邮箱时，可到“邮箱首页 → 自助查询 → 收信查询”确认是否被拦截。
            </p>
            <p className="mt-3 text-sm text-muted-foreground">
              如果邮件里的按钮打不开，请长按复制链接，粘贴到浏览器地址栏中打开。
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">重置密码</CardTitle>
            <CardDescription>
              请输入您的邮箱，我们将发送密码重置链接
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleForgotPassword}>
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
                {error && <p className="text-sm text-red-500">{error}</p>}
                <Button type="submit" className="w-full" disabled={isLoading}>
                  <LoadingButtonContent loading={isLoading} loadingText="发送中...">
                    发送重置邮件
                  </LoadingButtonContent>
                </Button>
              </div>
              <div className="mt-4 text-center text-sm">
                已有账户？{" "}
                <PendingLink
                  href="/auth/login"
                  className="underline underline-offset-4"
                  pendingText="打开中..."
                >
                  立即登录
                </PendingLink>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
