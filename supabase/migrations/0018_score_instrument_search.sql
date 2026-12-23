-- 乐谱广场的孔数筛选：原谱孔数之外，再记录已验证可用的转换目标孔数。
-- 规则版本用于让规则/指法表更新前的派生结果自动退回“只展示原生孔数”。

alter table public.scores
  add column if not exists converted_instrument_types text[] not null default '{}'::text[],
  add column if not exists instrument_search_rule_version integer not null default 0;

alter table public.scores
  drop constraint if exists scores_converted_instrument_types_valid;

alter table public.scores
  add constraint scores_converted_instrument_types_valid
  check (converted_instrument_types <@ array['6-hole', '12-hole']::text[]);

create index if not exists idx_scores_public_converted_instruments
  on public.scores using gin (converted_instrument_types)
  where is_public = true;

comment on column public.scores.converted_instrument_types is
  '经逐音指法验证、可作为另一孔数展示的目标孔数；不包含原生孔数';

comment on column public.scores.instrument_search_rule_version is
  '生成 converted_instrument_types 时使用的搜索规则版本；0 表示尚未计算';
