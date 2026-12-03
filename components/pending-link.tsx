"use client";

import Link, { type LinkProps } from "next/link";
import {
  useEffect,
  useState,
  type AnchorHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from "react";
import { LoadingButtonContent } from "@/components/loading-button-content";
import { isSameHrefTarget, toHrefKey } from "@/lib/navigation/href-key";
import { cn } from "@/lib/utils";

type PendingLinkProps = LinkProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof LinkProps | "children"> & {
    children: ReactNode | ((isPending: boolean) => ReactNode);
    pendingClassName?: string;
    pendingText?: string;
    showPendingSpinner?: boolean;
  };

function isModifiedEvent(event: MouseEvent<HTMLAnchorElement>) {
  return event.metaKey || event.altKey || event.ctrlKey || event.shiftKey;
}

function isHashOnlyHref(href: LinkProps["href"]) {
  return typeof href === "string" && href.startsWith("#");
}

export function PendingLink({
  children,
  className,
  href,
  onClick,
  pendingClassName = "pointer-events-none opacity-75",
  pendingText,
  showPendingSpinner = false,
  target,
  ...props
}: PendingLinkProps) {
  /**
   * 记录「点击时那个链接指向哪里」，而不是一个布尔值。
   *
   * 原来用 usePathname 变化来复位，但翻页只改查询串（/scores?page=2），
   * pathname 始终是 /scores，复位永远不触发，按钮就永久停在「加载中...」。
   *
   * 现在导航完成后组件会拿到新的 href（第 3 页的「下一页」已指向 ?page=4），
   * 与点击时记录的 key 不再相等，pending 自然失效，不依赖 pathname。
   */
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const isPending = isSameHrefTarget(pendingHref, href);

  useEffect(() => {
    if (pendingHref !== null && !isSameHrefTarget(pendingHref, href)) {
      setPendingHref(null);
    }
  }, [href, pendingHref]);

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);

    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      isModifiedEvent(event) ||
      target === "_blank" ||
      isHashOnlyHref(href)
    ) {
      return;
    }

    const targetUrl = new URL(event.currentTarget.href);
    const currentUrl = new URL(window.location.href);
    targetUrl.hash = "";
    currentUrl.hash = "";

    if (targetUrl.href === currentUrl.href) {
      return;
    }

    setPendingHref(toHrefKey(href));
  }

  return (
    <Link
      aria-busy={isPending || undefined}
      className={cn(className, isPending && pendingClassName)}
      href={href}
      onClick={handleClick}
      target={target}
      {...props}
    >
      {typeof children === "function" ? (
        children(isPending)
      ) : showPendingSpinner ? (
        <LoadingButtonContent loading={isPending} loadingText={pendingText || "加载中..."}>
          {children}
        </LoadingButtonContent>
      ) : isPending && pendingText ? (
        pendingText
      ) : (
        children
      )}
    </Link>
  );
}
