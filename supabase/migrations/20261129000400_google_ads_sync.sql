-- =============================================================================
-- Google Ads daily results -> daily_metrics.
-- Original currency and the rate used are kept next to the USD value, so every
-- converted number can be audited.
-- =============================================================================

alter table public.daily_metrics
  add column cost_local numeric(14, 4),
  add column cost_currency char(3),
  add column fx_rate numeric(14, 6);

-- Called only by the sync job (service role). Idempotent: re-running a day replaces its numbers.
-- p_account: {customer_id, name, currency, status}
-- p_rows:    [{campaign_id, campaign_name, campaign_status, date, device, impressions, clicks,
--              conversions, cost_local, currency, fx_rate, cost_usd}]
create or replace function public.ingest_google_ads_metrics(p_workspace uuid, p_account jsonb, p_rows jsonb)
returns integer
language plpgsql
set search_path = public
as $$
declare
  v_account uuid;
  v_campaign uuid;
  v_n integer := 0;
  r jsonb;
begin
  if not exists (select 1 from public.workspaces where id = p_workspace) then
    raise exception 'Unknown workspace' using errcode = 'no_data_found';
  end if;
  if jsonb_typeof(p_rows) <> 'array' then
    raise exception 'p_rows must be an array' using errcode = 'invalid_parameter_value';
  end if;

  insert into public.ads_accounts (workspace_id, customer_id, descriptive_name, currency, status, last_sync_at, last_error)
  values (
    p_workspace, p_account ->> 'customer_id', p_account ->> 'name', p_account ->> 'currency',
    (case when p_account ->> 'status' = 'ENABLED' then 'connected' else 'pending' end)::public.connection_status,
    now(), null
  )
  on conflict (workspace_id, customer_id) do update
    set descriptive_name = excluded.descriptive_name, currency = excluded.currency, status = excluded.status
    -- Only touch (and therefore audit) the row when something really changed.
    where public.ads_accounts.descriptive_name is distinct from excluded.descriptive_name
       or public.ads_accounts.currency is distinct from excluded.currency
       or public.ads_accounts.status is distinct from excluded.status;
  select id into v_account from public.ads_accounts
  where workspace_id = p_workspace and customer_id = p_account ->> 'customer_id';

  for r in select * from jsonb_array_elements(p_rows) loop
    insert into public.campaigns (workspace_id, ads_account_id, external_id, name, status)
    values (
      p_workspace, v_account, r ->> 'campaign_id', coalesce(nullif(r ->> 'campaign_name', ''), 'Campaign ' || (r ->> 'campaign_id')),
      (case r ->> 'campaign_status'
         when 'ENABLED' then 'enabled' when 'PAUSED' then 'paused' when 'REMOVED' then 'removed' else 'draft' end)::public.campaign_status
    )
    on conflict (workspace_id, ads_account_id, external_id) where external_id is not null do update
      set name = excluded.name, status = excluded.status
      where public.campaigns.name is distinct from excluded.name
         or public.campaigns.status is distinct from excluded.status;
    select id into v_campaign from public.campaigns
    where workspace_id = p_workspace and ads_account_id = v_account and external_id = r ->> 'campaign_id';

    insert into public.daily_metrics (
      workspace_id, metric_date, campaign_id, device, impressions, clicks, cost_usd, ad_conversions,
      cost_local, cost_currency, fx_rate, source, synced_at
    ) values (
      p_workspace, (r ->> 'date')::date, v_campaign, (r ->> 'device')::public.device_type,
      (r ->> 'impressions')::bigint, (r ->> 'clicks')::bigint, (r ->> 'cost_usd')::numeric,
      coalesce((r ->> 'conversions')::numeric, 0),
      (r ->> 'cost_local')::numeric, r ->> 'currency', (r ->> 'fx_rate')::numeric, 'api', now()
    )
    on conflict on constraint daily_metrics_grain do update
      set impressions = excluded.impressions, clicks = excluded.clicks, cost_usd = excluded.cost_usd,
          ad_conversions = excluded.ad_conversions, cost_local = excluded.cost_local,
          cost_currency = excluded.cost_currency, fx_rate = excluded.fx_rate, synced_at = now();
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

revoke execute on function public.ingest_google_ads_metrics(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.ingest_google_ads_metrics(uuid, jsonb, jsonb) to service_role;
