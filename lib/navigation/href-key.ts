/**
 * 把 Link 的 href 归一化成可比较的字符串。
 *
 * 用途：PendingLink 需要判断「这次 pending 是不是还指向当前这个链接」。
 * href 既可能是字符串，也可能是 UrlObject（带 query 对象），
 * 直接比较会漏判，所以统一序列化一次。
 */

interface HrefObject {
  pathname?: string | null;
  search?: string | null;
  query?: string | Record<string, unknown> | null;
  hash?: string | null;
}

function serializeQuery(query: HrefObject['query']): string {
  if (!query) {
    return '';
  }

  if (typeof query === 'string') {
    if (!query) return '';
    return query.startsWith('?') ? query : `?${query}`;
  }

  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) {
      continue;
    }

    if (Array.isArray(value)) {
      value.forEach((item) => {
        if (item !== undefined && item !== null) {
          params.append(key, String(item));
        }
      });
      continue;
    }

    params.append(key, String(value));
  }

  const serialized = params.toString();
  return serialized ? `?${serialized}` : '';
}

export function toHrefKey(href: unknown): string {
  if (typeof href === 'string') {
    return href;
  }

  if (!href || typeof href !== 'object') {
    return '';
  }

  const url = href as HrefObject;
  // search 优先：UrlObject 的 search 已经是 "?a=1" 形态
  const search = url.search || serializeQuery(url.query);

  return `${url.pathname ?? ''}${search}${url.hash ?? ''}`;
}

/**
 * 判断一次挂起的跳转是否还指向当前链接。
 *
 * 导航完成后组件会拿到新的 href（例如翻页后「下一页」指向第 N+2 页），
 * 与点击时记录的 key 不再相等，pending 状态自动失效。
 */
export function isSameHrefTarget(pendingKey: string | null, href: unknown): boolean {
  if (pendingKey === null) {
    return false;
  }

  return pendingKey === toHrefKey(href);
}
