/**
 * 百度主动推送的两个入口：
 *
 * - `autoPushRecentScores`：定时任务用，推最近公开的乐谱页（内容一直在增长）
 * - `autoPushSitemap`：手动用，推静态页或指定 URL 列表
 *
 * 两者的结果都收敛成同一份结构，方便路由直接返回。
 */

import { fetchRecentPublicScoreIds } from '@/lib/scores/public-list';
import { getBaiduPushConfig, pushUrlsToBaidu, type BaiduPushResponse } from './baidu-push';
import { getPublicStaticUrls } from './public-routes';
import { buildScoreUrls, getDailyPushLimit } from './push-targets';
import { siteUrl } from './site';

export interface PushResult {
  success: boolean;
  message: string;
  pushed: number;
  failed: number;
  details?: BaiduPushResponse;
}

/**
 * 从与 sitemap 共用的静态路由清单获取待推送 URL。
 *
 * 只用于手动推送：这些页面发布后基本不变，不该占用每天有限的配额。
 */
function getSitemapUrls(): string[] {
  return getPublicStaticUrls(siteUrl);
}

function summarizePush(
  total: number,
  result: { success: boolean; message: string; details?: BaiduPushResponse }
): PushResult {
  if (!result.success) {
    return {
      success: false,
      message: result.message,
      pushed: 0,
      failed: total,
      details: result.details,
    };
  }

  const pushed = result.details?.success ?? 0;

  return {
    success: true,
    message: result.message,
    pushed,
    failed: Math.max(total - pushed, 0),
    details: result.details,
  };
}

/**
 * 推送最近公开的乐谱页到百度。
 *
 * 条数默认取 `BAIDU_PUSH_DAILY_LIMIT`（默认 10），避免超过百度日配额后整批被拒。
 */
export async function autoPushRecentScores(options?: {
  limit?: number;
}): Promise<PushResult> {
  const config = getBaiduPushConfig();

  if (!config) {
    return {
      success: false,
      message: '百度推送配置未设置，请检查环境变量 BAIDU_PUSH_SITE 和 BAIDU_PUSH_TOKEN',
      pushed: 0,
      failed: 0,
    };
  }

  const limit = options?.limit ?? getDailyPushLimit();

  try {
    const scoreIds = await fetchRecentPublicScoreIds(limit);
    const urls = buildScoreUrls(scoreIds, siteUrl);

    if (urls.length === 0) {
      return {
        success: false,
        message: '没有可推送的公开乐谱（曲库为空或读取失败）',
        pushed: 0,
        failed: 0,
      };
    }

    const result = await pushUrlsToBaidu(urls, config);
    return summarizePush(urls.length, result);
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : '未知错误',
      pushed: 0,
      failed: 0,
    };
  }
}

/**
 * 推送静态页 / 指定 URL 到百度（手动调用）。
 *
 * @param options.urls 不提供时推 static routes 全量
 */
export async function autoPushSitemap(options?: {
  urls?: string[];
}): Promise<PushResult> {
  const config = getBaiduPushConfig();

  if (!config) {
    return {
      success: false,
      message: '百度推送配置未设置，请检查环境变量 BAIDU_PUSH_SITE 和 BAIDU_PUSH_TOKEN',
      pushed: 0,
      failed: 0,
    };
  }

  try {
    const urls = options?.urls?.length ? options.urls : getSitemapUrls();

    if (urls.length === 0) {
      return {
        success: false,
        message: '没有找到需要推送的URL',
        pushed: 0,
        failed: 0,
      };
    }

    const result = await pushUrlsToBaidu(urls, config);
    return summarizePush(urls.length, result);
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : '未知错误',
      pushed: 0,
      failed: 0,
    };
  }
}

/**
 * 推送单个URL到百度（带错误处理）
 */
export async function autoPushUrl(url: string): Promise<{
  success: boolean;
  message: string;
}> {
  const config = getBaiduPushConfig();

  if (!config) {
    return {
      success: false,
      message: '百度推送配置未设置',
    };
  }

  try {
    const { pushUrlToBaidu } = await import('./baidu-push');
    return await pushUrlToBaidu(url, config);
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : '推送失败',
    };
  }
}
