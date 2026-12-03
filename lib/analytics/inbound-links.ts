/**
 * 站外主页用的短链入口。
 *
 * 小红书 / B 站的个人简介里放不了长链接，也放不了参数，
 * 所以给一个短路径，由服务端补上 utm 再跳到落地页：
 * 用户在 bio 里点得到，我们这边也一定归得上因。
 *
 * 新增渠道时在这里加一条，再建一个同名 route.ts 即可。
 */

export interface InboundLink {
  /** 短链路径，不带斜杠，例如 xhs */
  slug: string;
  /** 归因渠道，会写进 utm_source */
  source: string;
  medium: string;
  campaign: string;
  /** 跳转目标路径 */
  target: string;
}

export const inboundLinks: InboundLink[] = [
  {
    slug: 'xhs',
    source: 'xiaohongshu',
    medium: 'social',
    campaign: 'bio',
    // 小红书来的读者是奔着具体曲子来的，直接给乐谱广场
    target: '/scores',
  },
  {
    slug: 'bilibili',
    source: 'bilibili',
    medium: 'social',
    campaign: 'bio',
    // B 站是演奏/演示内容，落到首页先解释工具是什么
    target: '/',
  },
];

export function getInboundLink(slug: string): InboundLink {
  const link = inboundLinks.find((item) => item.slug === slug);

  if (!link) {
    throw new Error(`未登记的短链 slug: ${slug}`);
  }

  return link;
}

/** 把短链请求解析成带 utm 的绝对地址 */
export function buildInboundRedirectUrl(requestUrl: string, slug: string): URL {
  const link = getInboundLink(slug);
  const source = new URL(requestUrl);
  const destination = new URL(link.target, source.origin);

  destination.searchParams.set('utm_source', link.source);
  destination.searchParams.set('utm_medium', link.medium);
  destination.searchParams.set('utm_campaign', link.campaign);

  return destination;
}
