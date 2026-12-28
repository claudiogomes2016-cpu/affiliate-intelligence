-- Product Radar: market signals stored on the product catalogue.
-- Values entered by hand (source = 'manual') or later filled by integrations
-- (source = 'api'). Nothing here is invented: NULL means "not known yet".

alter table public.products
  add column if not exists monthly_searches integer check (monthly_searches >= 0),
  add column if not exists cpc_usd numeric(10, 2) check (cpc_usd >= 0),
  add column if not exists gravity numeric(8, 2) check (gravity >= 0),
  -- Monthly search interest, oldest first (e.g. 12 values). Any scale; only the shape is used.
  add column if not exists trend_series jsonb,
  add column if not exists market_source public.data_source,
  add column if not exists market_updated_at timestamptz;

alter table public.products
  drop constraint if exists products_trend_series_valid;
alter table public.products
  add constraint products_trend_series_valid check (
    trend_series is null
    or (jsonb_typeof(trend_series) = 'array' and jsonb_array_length(trend_series) between 1 and 36)
  );

create index if not exists products_ws_active_idx on public.products (workspace_id, is_active);
