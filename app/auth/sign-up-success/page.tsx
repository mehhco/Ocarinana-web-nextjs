import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PendingLink } from "@/components/pending-link";
import { sanitizeNextPath } from "@/lib/auth/safe-next";

interface SignUpSuccessPageProps {
  searchParams: Promise<{ next?: string }>;
}

export default async function Page({ searchParams }: SignUpSuccessPageProps) {
  const params = await searchParams;
  const targetPath = sanitizeNextPath(params.next);
  const loginHref =
    targetPath === "/" ? "/auth/login" : `/auth/login?next=${encodeURIComponent(targetPath)}`;

  return (
    <div className="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
      <div className="w-full max-w-sm">
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-2xl">
                请验证您的邮箱
              </CardTitle>
              <CardDescription>验证邮件已发送</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <p className="text-sm text-muted-foreground">
                注册信息已提交。我们已向您的邮箱发送了一封确认邮件，请打开邮件并点击确认链接完成验证。
              </p>
              <p className="text-sm text-muted-foreground">
                完成验证后，即可使用注册邮箱和密码登录。
              </p>
              {targetPath !== "/" && (
                <p className="text-sm text-muted-foreground">
                  完成验证并登录后，会回到刚才的编辑器，继续保存你正在写的乐谱。
                </p>
              )}
              <p className="text-xs leading-5 text-muted-foreground">
                没收到邮件？请检查垃圾箱、垃圾邮件或广告邮件，稍等片刻再查看。使用 QQ
                邮箱时，可到“邮箱首页 → 自助查询 → 收信查询”确认是否被拦截。
              </p>
              <Button asChild className="w-full">
                <PendingLink href={loginHref} pendingText="打开中..." showPendingSpinner>
                  已完成验证，去登录
                </PendingLink>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
