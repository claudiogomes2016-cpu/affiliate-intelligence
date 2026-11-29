-- Traffic tracking v0: columns, unique published slug, quality summary and isolation.
-- Runs after the earlier suites (reuses alice / bob).
\set QUIET on
\pset tuples_only on

create temp table t as
select m.workspace_id as ws_a from workspace_members m
where m.user_id = '00000000-0000-0000-0000-00000000000a' and m.role = 'owner';
grant select on t to authenticated, anon;

-- A published slug identifies a public page, so it must be unique; drafts may repeat it.
insert into landing_pages (workspace_id, slug, title, status, content)
select ws_a, 'my-review', 'Review', 'published', '{}' from t;
do $$
begin
  begin
    insert into landing_pages (workspace_id, slug, title, status)
    select ws_a, 'my-review', 'Other', 'published' from t;
    raise exception 'duplicate published slug accepted';
  exception when unique_violation then null;
  end;
  insert into landing_pages (workspace_id, slug, title, status, locale)
  select ws_a, 'my-review', 'Draft in Portuguese', 'draft', 'pt-BR' from t;
end $$;

-- Visits: (country, device, is_bot, offer_clicked)
insert into clicks (workspace_id, country, device, is_suspected_bot, bot_reason, offer_clicked_at)
select ws_a, v.c, v.d::device_type, v.b, case when v.b then 'test' end, case when v.o then now() end
from t, (values
  ('US', 'mobile',  false, true),
  ('US', 'mobile',  false, false),
  ('US', 'mobile',  true,  false),
  ('US', 'desktop', false, false),
  ('BR', 'mobile',  true,  false),
  ('BR', 'mobile',  true,  false)
) v(c, d, b, o);

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
do $$
declare r record; ws uuid := (select ws_a from t);
begin
  select * into r from traffic_quality_summary(ws, current_date - 1, current_date) where country = 'US' and device = 'mobile';
  assert r.visits = 3 and r.bot_visits = 1 and r.human_visits = 2, 'US mobile counts';
  assert r.offer_clicks = 1, 'bots and non-clickers are not offer clicks';
  assert r.offer_click_rate = 0.5, 'offer click rate is over HUMAN visits: ' || r.offer_click_rate;
  assert r.bot_rate = 0.3333, 'bot rate ' || r.bot_rate;

  select * into r from traffic_quality_summary(ws, current_date - 1, current_date) where country = 'US' and device = 'desktop';
  assert r.offer_click_rate = 0, 'zero is not null when there are human visits';

  select * into r from traffic_quality_summary(ws, current_date - 1, current_date) where country = 'BR';
  assert r.human_visits = 0 and r.bot_rate = 1 and r.offer_click_rate is null, 'all-bot segment has no click rate';

  -- Rows come back biggest segment first.
  assert (select country from traffic_quality_summary(ws, current_date - 1, current_date) limit 1) = 'US';
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$
begin
  assert (select count(*) from traffic_quality_summary((select ws_a from t), current_date - 1, current_date)) = 0,
    'another tenant sees nothing';
  assert (select count(*) from clicks) = 0, 'another tenant cannot read visits';
  begin
    insert into clicks (workspace_id) select ws_a from t;
    raise exception 'user wrote a visit';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set role anon;
do $$
begin
  perform * from traffic_quality_summary((select ws_a from t), current_date, current_date);
  raise exception 'anon ran the summary';
exception when insufficient_privilege then null;
end $$;
reset role;

select 'TRAFFIC QUALITY ASSERTIONS PASSED';
