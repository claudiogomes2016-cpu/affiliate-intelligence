-- =============================================================================
-- Google Ads connection through a service account.
-- The key (a JSON document) is stored in the server-only secrets table; the UI only
-- ever sees the service account e-mail (not a secret) as the "hint".
-- =============================================================================

do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.integration_secrets'::regclass and contype = 'c' loop
    execute format('alter table public.integration_secrets drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.integration_secrets
  add constraint integration_secrets_name_check
    check (name in ('ins_secret_key', 'api_key', 'google_service_account')),
  add constraint integration_secrets_value_check check (
    (name = 'google_service_account' and char_length(value) between 200 and 12000)
    or (name <> 'google_service_account' and char_length(value) between 8 and 200)
  );

create or replace function public.set_integration_secret(
  p_workspace uuid, p_platform public.affiliate_platform, p_name text, p_value text
)
returns void
language plpgsql security definer set search_path = public
as $$
declare v_hint text;
begin
  if not public.has_workspace_role(p_workspace, 'admin') then
    raise exception 'Only workspace admins can manage integration secrets'
      using errcode = 'insufficient_privilege';
  end if;
  if p_name not in ('ins_secret_key', 'api_key', 'google_service_account') then
    raise exception 'Unknown secret %', p_name using errcode = 'invalid_parameter_value';
  end if;
  if (p_name = 'google_service_account') <> (p_platform = 'google_ads') then
    raise exception 'Secret % does not belong to platform %', p_name, p_platform
      using errcode = 'invalid_parameter_value';
  end if;

  if p_name = 'google_service_account' then
    -- The service account e-mail identifies the key without revealing it.
    v_hint := coalesce(p_value::jsonb ->> 'client_email', 'service account');
  else
    v_hint := right(p_value, 4);
  end if;

  insert into public.integration_secrets (workspace_id, platform, name, value, hint, updated_by)
  values (p_workspace, p_platform, p_name, p_value, v_hint, auth.uid())
  on conflict (workspace_id, platform, name) do update
    set value = excluded.value, hint = excluded.hint,
        updated_by = excluded.updated_by, updated_at = now();

  -- Audit WITHOUT the value.
  insert into public.audit_log (workspace_id, actor_id, action, entity, entity_id, new_data)
  values (p_workspace, auth.uid(), 'secret_set', 'integration_secrets', p_platform::text || ':' || p_name,
          jsonb_build_object('platform', p_platform, 'name', p_name, 'hint', v_hint));
end $$;

-- Every workspace gets a Google Ads slot (existing ones are backfilled).
insert into public.platform_connections (workspace_id, platform)
select id, 'google_ads' from public.workspaces
on conflict (workspace_id, platform) do nothing;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
declare ws_id uuid;
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(new.raw_user_meta_data ->> 'full_name', ''));

  insert into public.workspaces (name, created_by)
  values ('My Workspace', new.id)
  returning id into ws_id;

  insert into public.workspace_members (workspace_id, user_id, role) values (ws_id, new.id, 'owner');
  insert into public.financial_limits (workspace_id) values (ws_id);
  insert into public.platform_connections (workspace_id, platform)
  values (ws_id, 'clickbank'), (ws_id, 'digistore24'), (ws_id, 'smartadv'), (ws_id, 'google_ads');
  return new;
end $$;
