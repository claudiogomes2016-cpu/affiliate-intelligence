-- Google Ads results ingestion: idempotent, auditable, feeds the dashboard, service role only.
\set QUIET on
\pset tuples_only on

create temp table t as
select m.workspace_id as ws_a from workspace_members m
where m.user_id = '00000000-0000-0000-0000-00000000000a' and m.role = 'owner';
grant select on t to authenticated, service_role, anon;

set role service_role;
do $$
declare
  ws uuid := (select ws_a from t);
  acct jsonb := '{"customer_id":"8944664721","name":"Conta 1","currency":"BRL","status":"ENABLED"}';
  d1 text := to_char(current_date - 1, 'YYYY-MM-DD');
  d2 text := to_char(current_date, 'YYYY-MM-DD');
  rows1 jsonb;
  n int;
  base int := (select count(*) from daily_metrics where workspace_id = (select ws_a from t));
begin
  rows1 := jsonb_build_array(
    jsonb_build_object('campaign_id','111','campaign_name','US Search','campaign_status','ENABLED','date',d1,'device','mobile',
      'impressions',1000,'clicks',50,'conversions',1,'cost_local',55,'currency','BRL','fx_rate',5.5,'cost_usd',10),
    jsonb_build_object('campaign_id','111','campaign_name','US Search','campaign_status','ENABLED','date',d1,'device','desktop',
      'impressions',400,'clicks',10,'conversions',0,'cost_local',22,'currency','BRL','fx_rate',5.5,'cost_usd',4),
    jsonb_build_object('campaign_id','111','campaign_name','US Search','campaign_status','ENABLED','date',d2,'device','mobile',
      'impressions',900,'clicks',30,'conversions',0,'cost_local',27.5,'currency','BRL','fx_rate',5.5,'cost_usd',5)
  );

  n := ingest_google_ads_metrics(ws, acct, rows1);
  assert n = 3, 'three rows ingested';
  assert (select count(*) from daily_metrics where workspace_id = ws) = base + 3, 'three new metric rows';
  assert (select count(*) from campaigns where workspace_id = ws and external_id = '111') = 1, 'campaign created once';
  assert (select count(*) from ads_accounts where workspace_id = ws and customer_id = '8944664721') = 1, 'account created once';
  assert (select cost_local from daily_metrics where workspace_id = ws and metric_date = current_date - 1 and device = 'mobile') = 55, 'original currency kept';
  assert (select fx_rate from daily_metrics where workspace_id = ws and metric_date = current_date - 1 and device = 'mobile') = 5.5, 'rate used is kept';

  -- Idempotent: the same payload again changes nothing and writes no audit noise.
  perform ingest_google_ads_metrics(ws, acct, rows1);
  perform ingest_google_ads_metrics(ws, acct, rows1);
  assert (select count(*) from daily_metrics where workspace_id = ws) = base + 3, 're-sync does not duplicate';
  assert (select count(*) from audit_log where workspace_id = ws and entity = 'campaigns') = 1, 'no audit spam for unchanged campaigns: ' || (select count(*) from audit_log where workspace_id = ws and entity = 'campaigns');
  assert (select count(*) from audit_log where workspace_id = ws and entity = 'ads_accounts') = 1, 'no audit spam for unchanged accounts';

  -- A later sync replaces the day's numbers (Google revises recent days) and updates names / status.
  perform ingest_google_ads_metrics(ws, acct, jsonb_build_array(
    jsonb_build_object('campaign_id','111','campaign_name','US Search v2','campaign_status','PAUSED','date',d1,'device','mobile',
      'impressions',1100,'clicks',55,'conversions',2,'cost_local',66,'currency','BRL','fx_rate',5.5,'cost_usd',12)));
  assert (select cost_usd from daily_metrics where workspace_id = ws and metric_date = current_date - 1 and device = 'mobile') = 12, 'revised cost replaces old';
  assert (select clicks from daily_metrics where workspace_id = ws and metric_date = current_date - 1 and device = 'mobile') = 55;
  assert (select count(*) from daily_metrics where workspace_id = ws) = base + 3, 'revision updates in place';
  assert (select name || '/' || status from campaigns where workspace_id = ws and external_id = '111') = 'US Search v2/paused', 'campaign renamed and paused';

  -- A second campaign and a second account stay separate.
  perform ingest_google_ads_metrics(ws, '{"customer_id":"4372220748","name":"Conta 2","currency":"USD","status":"ENABLED"}',
    jsonb_build_array(jsonb_build_object('campaign_id','111','campaign_name','Same id other account','campaign_status','ENABLED','date',d1,'device','tablet',
      'impressions',10,'clicks',1,'conversions',0,'cost_local',3,'currency','USD','fx_rate',1,'cost_usd',3)));
  assert (select count(*) from campaigns where workspace_id = ws and external_id = '111') = 2, 'same campaign id in another account is a different campaign';

  begin
    perform ingest_google_ads_metrics('00000000-0000-0000-0000-0000000000ff', acct, '[]');
    raise exception 'unknown workspace accepted';
  exception when no_data_found then null;
  end;
  begin
    perform ingest_google_ads_metrics(ws, acct, '{"not":"an array"}');
    raise exception 'non-array accepted';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;

-- The dashboard now has real spend: 12 (d1 mobile revised) + 4 (d1 desktop) + 5 (d2 mobile) + 3 (other account) = 24.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
do $$
declare ws uuid := (select ws_a from t); s record;
begin
  select * into s from dashboard_totals(ws, current_date - 1, current_date);
  assert s.spend_usd = 24, 'dashboard spend ' || s.spend_usd;
  assert s.clicks = 55 + 10 + 30 + 1, 'dashboard clicks ' || s.clicks;
  assert (select spend_usd from dashboard_breakdown(ws, current_date - 1, current_date, 'device') where key = 'mobile') = 17, 'by device';
  assert (select label from dashboard_breakdown(ws, current_date - 1, current_date, 'campaign') where label = 'US Search v2') = 'US Search v2', 'campaign label from Google';
end $$;

-- Members cannot call the ingestion, and other tenants see none of it.
do $$
begin
  perform ingest_google_ads_metrics((select ws_a from t), '{}', '[]');
  raise exception 'a signed-in user ran the ingestion';
exception when insufficient_privilege then null;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$
begin
  assert (select count(*) from daily_metrics) = 0, 'other tenant sees no metrics';
  assert (select count(*) from campaigns) = 0, 'other tenant sees no campaigns';
end $$;
reset role;
set role anon;
do $$
begin
  perform ingest_google_ads_metrics('00000000-0000-0000-0000-000000000000', '{}', '[]');
  raise exception 'anon ran the ingestion';
exception when insufficient_privilege then null;
end $$;
reset role;

select 'GOOGLE ADS SYNC ASSERTIONS PASSED';
