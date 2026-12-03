/**
 * 首触归因（attribution）。
 *
 * 目标：让每一次注册都能回答「这个人是从哪来的」。
 *
 * 为什么不只依赖 GA4：本站的统计脚本受 Cookie 同意横幅约束，
 * 拒绝或无视横幅的用户在所有第三方统计里都是不可见的。
 * 归因只记录用户落地时带的营销参数（utm_* / 广告点击 id / 站外来源域名），
 * 不生成任何用户标识，属于功能性数据，注册时随账号一起写入 user_metadata。
 */

export const ATTRIBUTION_COOKIE = 'oc_attr';
export const ATTRIBUTION_MAX_AGE_SECONDS = 60 * 60 * 24 * 90; // 90 天

const MAX_SOURCE_LENGTH = 80;
const MAX_CAMPAIGN_LENGTH = 120;
const MAX_REFERRER_LENGTH = 200;
const MAX_PATH_LENGTH = 200;

export interface Attribution {
  /** 渠道：xiaohongshu / baidu / google / wechat ... */
  source: string;
  /** 媒介：social / organic / cpc / referral ... */
  medium?: string;
  campaign?: string;
  content?: string;
  /** 站外来源页地址，仅保留域名级别的信息量 */
  referrer?: string;
  /** 归因命中的落地路径 */
  landing?: string;
  /** 归因时间（ISO 8601） */
  at: string;
}

export interface ParseAttributionInput {
  /** location.search，含前导 ?；也接受不带 ? 的裸串 */
  search: string;
  /** document.referrer */
  referrer?: string;
  /** 落地页路径，如 /scores/abc */
  landingPath?: string;
  /** 站点自身 host，用于排除站内跳转 */
  siteHost?: string;
  /** 注入时间戳，便于测试 */
  now?: Date;
}

/** 广告平台点击 id：命中时即使没有 utm_* 也要记一次付费流量 */
const CLICK_ID_SOURCES: Array<{ param: string; source: string; medium: string }> = [
  { param: 'gclid', source: 'google', medium: 'cpc' },
  { param: 'msclkid', source: 'bing', medium: 'cpc' },
  { param: 'bd_vid', source: 'baidu', medium: 'cpc' },
  { param: 'yclid', source: 'yandex', medium: 'cpc' },
];

function clean(value: string | null | undefined, maxLength: number): string | undefined {
  if (!value) return undefined;
  // 去掉控制字符与换行，避免污染 cookie 和 SQL 查询
  const normalized = value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
  if (!normalized) return undefined;
  return normalized.slice(0, maxLength);
}

function readParam(params: URLSearchParams, key: string, maxLength: number): string | undefined {
  return clean(params.get(key), maxLength);
}

/** 去掉 www. 前缀，让来源域名更好聚合 */
export function normalizeReferrerHost(referrer: string | undefined): string | undefined {
  const cleaned = clean(referrer, MAX_REFERRER_LENGTH);
  if (!cleaned) return undefined;

  try {
    const url = new URL(cleaned);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
    return url.hostname.replace(/^www\./, '').toLowerCase() || undefined;
  } catch {
    return undefined;
  }
}

function isSameHost(referrerHost: string | undefined, siteHost: string | undefined): boolean {
  if (!referrerHost || !siteHost) return false;
  const normalizedSiteHost = siteHost.replace(/^www\./, '').toLowerCase();
  return referrerHost === normalizedSiteHost;
}

/**
 * 从落地信息推导一次归因。
 *
 * 优先级：utm_* > 广告点击 id > 站外来源域名。
 * 三者都没有（直接访问、站内跳转）时返回 null——不写 cookie，也不覆盖已有归因。
 */
export function parseAttribution(input: ParseAttributionInput): Attribution | null {
  const rawSearch = input.search.startsWith('?') ? input.search.slice(1) : input.search;
  const params = new URLSearchParams(rawSearch);

  const source = readParam(params, 'utm_source', MAX_SOURCE_LENGTH);
  const medium = readParam(params, 'utm_medium', MAX_SOURCE_LENGTH);
  const campaign = readParam(params, 'utm_campaign', MAX_CAMPAIGN_LENGTH);
  const content = readParam(params, 'utm_content', MAX_CAMPAIGN_LENGTH);

  const referrerHost = normalizeReferrerHost(input.referrer);
  const externalReferrer = isSameHost(referrerHost, input.siteHost) ? undefined : referrerHost;

  const landing = clean(input.landingPath, MAX_PATH_LENGTH);
  const at = (input.now ?? new Date()).toISOString();

  if (source) {
    return {
      source,
      medium: medium ?? 'unknown',
      campaign,
      content,
      referrer: externalReferrer,
      landing,
      at,
    };
  }

  const clickId = CLICK_ID_SOURCES.find((item) => params.has(item.param));
  if (clickId) {
    return {
      source: clickId.source,
      medium: medium ?? clickId.medium,
      campaign,
      content,
      referrer: externalReferrer,
      landing,
      at,
    };
  }

  if (externalReferrer) {
    return {
      source: externalReferrer,
      medium: medium ?? 'referral',
      campaign,
      content,
      referrer: externalReferrer,
      landing,
      at,
    };
  }

  return null;
}

/** 序列化成可直接放进 cookie 的值 */
export function serializeAttribution(attribution: Attribution): string {
  return encodeURIComponent(JSON.stringify(attribution));
}

/** 从 cookie 值还原，解析失败一律返回 null，不让脏数据打断注册流程 */
export function deserializeAttribution(value: string | null | undefined): Attribution | null {
  if (!value) return null;

  try {
    const parsed: unknown = JSON.parse(decodeURIComponent(value));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;

    const record = parsed as Record<string, unknown>;
    const source = typeof record.source === 'string' ? record.source : undefined;
    if (!source) return null;

    const optional = (key: string) =>
      typeof record[key] === 'string' ? (record[key] as string) : undefined;

    // 只写入真实存在的字段，避免产出 content: undefined 这种半空对象
    const attribution: Attribution = {
      source,
      at: optional('at') ?? new Date(0).toISOString(),
    };

    const medium = optional('medium');
    if (medium) attribution.medium = medium;

    const campaign = optional('campaign');
    if (campaign) attribution.campaign = campaign;

    const content = optional('content');
    if (content) attribution.content = content;

    const referrer = optional('referrer');
    if (referrer) attribution.referrer = referrer;

    const landing = optional('landing');
    if (landing) attribution.landing = landing;

    return attribution;
  } catch {
    return null;
  }
}

/** 从 document.cookie 字符串里取出归因 cookie 的原始值 */
export function readCookieValue(cookieString: string, name = ATTRIBUTION_COOKIE): string | null {
  if (!cookieString) return null;

  for (const part of cookieString.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;

    const separatorIndex = trimmed.indexOf('=');
    if (separatorIndex === -1) continue;
    if (trimmed.slice(0, separatorIndex) !== name) continue;

    return trimmed.slice(separatorIndex + 1);
  }

  return null;
}

/**
 * 写入注册信息用的 metadata。
 *
 * 展平成 `acquisition_*` 前缀，方便在 Supabase 里直接按
 * `raw_user_meta_data->>'acquisition_source'` 分组统计。
 */
export function buildAcquisitionMetadata(
  attribution: Attribution | null
): Record<string, string> {
  if (!attribution) return {};

  const metadata: Record<string, string> = {
    acquisition_source: attribution.source,
  };

  if (attribution.medium) metadata.acquisition_medium = attribution.medium;
  if (attribution.campaign) metadata.acquisition_campaign = attribution.campaign;
  if (attribution.content) metadata.acquisition_content = attribution.content;
  if (attribution.referrer) metadata.acquisition_referrer = attribution.referrer;
  if (attribution.landing) metadata.acquisition_landing = attribution.landing;
  if (attribution.at) metadata.acquisition_at = attribution.at;

  return metadata;
}

// ---------------------------------------------------------------------------
// 浏览器端读写（服务端渲染时全部安全返回 null）
// ---------------------------------------------------------------------------

export function readStoredAttribution(): Attribution | null {
  if (typeof document === 'undefined') return null;
  return deserializeAttribution(readCookieValue(document.cookie));
}

function persistAttribution(attribution: Attribution): void {
  if (typeof document === 'undefined') return;

  const attributes = [
    `path=/`,
    `max-age=${ATTRIBUTION_MAX_AGE_SECONDS}`,
    'SameSite=Lax',
  ];

  if (typeof window !== 'undefined' && window.location.protocol === 'https:') {
    attributes.push('Secure');
  }

  document.cookie = `${ATTRIBUTION_COOKIE}=${serializeAttribution(attribution)}; ${attributes.join('; ')}`;
}

/**
 * 落地时调用：命中营销参数就刷新归因，否则保留已有归因。
 *
 * 采用「最后一次非直接点击」口径，和 GA4 默认归因一致，
 * 避免用户第二次直接访问把真正的来源覆盖成 direct。
 */
export function captureAttribution(): Attribution | null {
  if (typeof window === 'undefined') return null;

  const next = parseAttribution({
    search: window.location.search,
    referrer: document.referrer,
    landingPath: window.location.pathname,
    siteHost: window.location.host,
  });

  if (!next) return readStoredAttribution();

  persistAttribution(next);
  return next;
}
