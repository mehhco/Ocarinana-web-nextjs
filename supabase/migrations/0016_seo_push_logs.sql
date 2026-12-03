-- 百度主动推送的运行记录。
--
-- 目的：把「推送到底有没有成功」这个问题从 Vercel 平台日志里搬回自己的后台，
-- 每次定时任务或手动推送都落一条记录，在 /protected/admin 直接看。
--
-- 只允许 service_role 读写，浏览器角色完全不可见。

CREATE TABLE IF NOT EXISTS public.seo_push_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ran_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  -- cron = 定时任务，manual = 手动调用接口
  trigger_source TEXT NOT NULL DEFAULT 'unknown',
  -- scores = 推最近公开乐谱，static = 推静态页，custom = 推指定列表
  target TEXT NOT NULL DEFAULT 'unknown',
  success BOOLEAN NOT NULL DEFAULT FALSE,
  pushed INTEGER NOT NULL DEFAULT 0,
  failed INTEGER NOT NULL DEFAULT 0,
  -- 百度返回的当日剩余配额；没拿到响应时为空
  remain INTEGER,
  message TEXT,
  details JSONB
);

CREATE INDEX IF NOT EXISTS idx_seo_push_logs_ran_at
  ON public.seo_push_logs(ran_at DESC);

ALTER TABLE public.seo_push_logs ENABLE ROW LEVEL SECURITY;

-- 不向浏览器角色开放；服务端用 service_role 写入和读取。
REVOKE ALL ON TABLE public.seo_push_logs FROM anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.seo_push_logs TO service_role;

COMMENT ON TABLE public.seo_push_logs
  IS '百度主动推送运行记录，仅 service_role 可读写，用于后台确认推送是否执行。';

-- 清理旧记录，避免表无限增长。默认保留 90 天。
CREATE OR REPLACE FUNCTION public.prune_seo_push_logs(p_keep_days INTEGER DEFAULT 90)
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM public.seo_push_logs
  WHERE ran_at < NOW() - make_interval(days => GREATEST(p_keep_days, 1));

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.prune_seo_push_logs(INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.prune_seo_push_logs(INTEGER) TO service_role;

COMMENT ON FUNCTION public.prune_seo_push_logs(INTEGER)
  IS '删除超过保留天数的百度推送记录，仅允许 service_role 调用。';

ANALYZE public.seo_push_logs;
