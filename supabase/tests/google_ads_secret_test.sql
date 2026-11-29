-- Google Ads key storage: JSON key as a server-only secret; the UI only learns the account e-mail.
\set QUIET on
\pset tuples_only on

create temp table t as
select m.workspace_id as ws_a from workspace_members m
where m.user_id = '00000000-0000-0000-0000-00000000000a' and m.role = 'owner';
grant select on t to authenticated;

do $$
begin
  assert (select count(*) from platform_connections where platform = 'google_ads' and workspace_id = (select ws_a from t)) = 1,
    'every workspace has a Google Ads slot';
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);

select set_integration_secret(
  (select ws_a from t), 'google_ads', 'google_service_account',
  '{"type":"service_account","project_id":"p1","client_email":"robot@p1.iam.gserviceaccount.com","private_key":"-----BEGIN PRIVATE KEY-----' || repeat('A', 300) || '-----END PRIVATE KEY-----"}'
);

do $$
begin
  assert (select hint from integration_secret_status((select ws_a from t)) where name = 'google_service_account') = 'robot@p1.iam.gserviceaccount.com',
    'the UI only sees the service account e-mail';
  assert (select count(*) from audit_log where action = 'secret_set' and new_data::text like '%PRIVATE KEY%') = 0,
    'the key never reaches the audit log';
  begin
    perform value from integration_secrets;
    raise exception 'user read the key';
  exception when insufficient_privilege then null;
  end;
  begin
    perform set_integration_secret((select ws_a from t), 'clickbank', 'google_service_account', repeat('x', 400));
    raise exception 'google key accepted for another platform';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform set_integration_secret((select ws_a from t), 'google_ads', 'api_key', 'ABCDEFGH12345');
    raise exception 'clickbank-style secret accepted for google';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform set_integration_secret((select ws_a from t), 'google_ads', 'google_service_account', '{"client_email":"a@b.iam.gserviceaccount.com"}');
    raise exception 'tiny JSON accepted as key';
  exception when check_violation then null;
  end;
  begin
    perform set_integration_secret((select ws_a from t), 'google_ads', 'google_service_account', 'too short');
    raise exception 'tiny non-JSON accepted as key';
  exception when invalid_text_representation then null;
  end;
  begin
    perform set_integration_secret((select ws_a from t), 'google_ads', 'google_service_account', repeat('x', 400));
    raise exception 'non-JSON accepted as key';
  exception when invalid_text_representation then null;
  end;
end $$;

-- A viewer cannot store it; another tenant cannot see it.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
do $$
begin
  perform set_integration_secret((select ws_a from t), 'google_ads', 'google_service_account', repeat('x', 400));
  raise exception 'viewer stored a key';
exception when insufficient_privilege then null;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$
begin
  assert (select count(*) from integration_secret_status((select ws_a from t))) = 0, 'other tenant sees nothing';
end $$;
reset role;

select 'GOOGLE ADS SECRET ASSERTIONS PASSED';
