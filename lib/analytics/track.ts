/**
 * 统一的事件上报入口。
 *
 * 同时打两份：GA4（gtag）与百度统计（_hmt）。
 * 中文流量以百度为主，只埋 GA4 会丢掉最大的那块数据。
 *
 * 两个脚本都受 Cookie 同意横幅约束：用户没同意时 window 上没有对应函数，
 * 这里全部静默跳过，不抛错、不影响交互。
 */

type EventParamValue = string | number | boolean | undefined;

export type EventParams = Record<string, EventParamValue>;

interface AnalyticsWindow extends Window {
  gtag?: (...args: unknown[]) => void;
  _hmt?: Array<unknown[]> | { push: (payload: unknown[]) => number };
}

function getAnalyticsWindow(): AnalyticsWindow | null {
  if (typeof window === 'undefined') return null;
  return window as AnalyticsWindow;
}

function toBaiduValue(value: EventParamValue): string {
  if (value === undefined) return '';
  return String(value).slice(0, 100);
}

/**
 * 上报一个业务事件。
 *
 * @param name  事件名，用下划线小写，例如 sign_up / score_export
 * @param params 事件参数；GA4 直接透传，百度统计取 label/value 两栏
 * @param baiduCategory 百度统计的事件分类，默认为 conversion
 */
export function trackEvent(
  name: string,
  params: EventParams = {},
  baiduCategory = 'conversion'
): void {
  const w = getAnalyticsWindow();
  if (!w) return;

  // GA4
  if (typeof w.gtag === 'function') {
    w.gtag('event', name, params);
  }

  // 百度统计：_hmt.push(['_trackEvent', category, action, label, value])
  if (w._hmt) {
    const label = toBaiduValue(params.channel ?? params.method ?? params.label);
    const value = params.value;
    const payload: unknown[] = [
      '_trackEvent',
      baiduCategory,
      name,
      label,
      typeof value === 'number' ? value : 0,
    ];

    w._hmt.push(payload);
  }
}
