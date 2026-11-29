-- =============================================================================
-- Traffic tracking v0: one row per visit to a public pre-sell page, with the
-- signals needed to tell real people from robots. No raw IP is stored: only a
-- keyed hash, enough to count repeats without identifying anyone.
-- =============================================================================

alter table public.clicks
  add column ip_hash text,
  add column user_agent text check (char_length(user_agent) <= 400),
  add column referrer text check (char_length(referrer) <= 400),
  add column is_suspected_bot boolean not null default false,
  add column bot_reason text,
  add column offer_clicked_at timestamptz;

create index clicks_ip_hash_recent_idx on public.clicks (ip_hash, created_at) where ip_hash is not null;

-- A public pre-sell is addressed by its slug, so a published slug must be unique.
create unique index landing_pages_published_slug_uq on public.landing_pages (slug) where status = 'published';

-- Quality of the traffic that reached the pre-sell pages, by country and device.
-- SECURITY INVOKER: runs under the caller's RLS (members of the workspace only).
create or replace function public.traffic_quality_summary(p_workspace uuid, p_from date, p_to date)
returns table (
  country text,
  device text,
  visits bigint,
  bot_visits bigint,
  human_visits bigint,
  offer_clicks bigint,
  offer_click_rate numeric,
  bot_rate numeric
)
language sql stable security invoker set search_path = public
as $$
  select coalesce(c.country::text, 'unknown'),
         c.device::text,
         count(*)::bigint,
         count(*) filter (where c.is_suspected_bot)::bigint,
         count(*) filter (where not c.is_suspected_bot)::bigint,
         count(*) filter (where not c.is_suspected_bot and c.offer_clicked_at is not null)::bigint,
         case when count(*) filter (where not c.is_suspected_bot) = 0 then null
              else round(count(*) filter (where not c.is_suspected_bot and c.offer_clicked_at is not null)::numeric
                         / count(*) filter (where not c.is_suspected_bot), 4) end,
         round(count(*) filter (where c.is_suspected_bot)::numeric / nullif(count(*), 0), 4)
  from clicks c
  where c.workspace_id = p_workspace
    and c.created_at >= p_from::timestamptz
    and c.created_at < (p_to + 1)::timestamptz
  group by 1, 2
  order by 3 desc;
$$;

revoke execute on function public.traffic_quality_summary(uuid, date, date) from public, anon;
grant execute on function public.traffic_quality_summary(uuid, date, date) to authenticated;
