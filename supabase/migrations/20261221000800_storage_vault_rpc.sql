-- =============================================================================
-- Storage (private bucket + policies), Vault-backed integration secrets, and
-- server-side RPCs. Spec refs: §6 (storage layout), §7 (credential storage).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Private storage bucket. Object names follow:
--   <organization-id>/projects/<project-id>/<tasks|creatives|reports|documents>/<file>
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('project-files', 'project-files', false)
on conflict (id) do nothing;

-- Returns the project id encoded in an object path, or null if the path is
-- malformed or the org segment does not match the project's organization.
create or replace function private.storage_object_project(p_name text)
returns uuid
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_parts   text[] := string_to_array(p_name, '/');
  v_project uuid;
begin
  if array_length(v_parts, 1) < 5
     or v_parts[2] <> 'projects'
     or v_parts[4] not in ('tasks', 'creatives', 'reports', 'documents')
     or v_parts[1] !~ '^[0-9a-f-]{36}$'
     or v_parts[3] !~ '^[0-9a-f-]{36}$' then
    return null;
  end if;
  select p.id into v_project
  from public.projects p
  where p.id = v_parts[3]::uuid and p.organization_id = v_parts[1]::uuid;
  return v_project;
end;
$$;
grant execute on function private.storage_object_project(text) to authenticated, service_role;

create policy "project members read project files" on storage.objects
  for select to authenticated using (
    bucket_id = 'project-files'
    and private.can_access_project(private.storage_object_project(name))
  );
create policy "contributors upload project files" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'project-files'
    and private.can_contribute_project(private.storage_object_project(name))
  );
create policy "uploaders and managers delete project files" on storage.objects
  for delete to authenticated using (
    bucket_id = 'project-files'
    and (owner_id = auth.uid()::text or private.can_manage_project(private.storage_object_project(name)))
  );

-- ---------------------------------------------------------------------------
-- Integration secrets in Supabase Vault. Callable by the service role only:
-- the Next.js server stores tokens after OAuth and reads them for syncs.
-- ---------------------------------------------------------------------------
create or replace function public.set_integration_secret(p_integration_id uuid, p_secret text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ref uuid;
begin
  select secret_ref into v_ref from public.integrations where id = p_integration_id for update;
  if not found then
    raise exception 'integration % not found', p_integration_id;
  end if;

  if v_ref is null then
    v_ref := vault.create_secret(p_secret, 'integration:' || p_integration_id::text,
                                 'OAuth credentials for integration ' || p_integration_id::text);
    update public.integrations set secret_ref = v_ref where id = p_integration_id;
  else
    perform vault.update_secret(v_ref, p_secret);
  end if;
end;
$$;

create or replace function public.get_integration_secret(p_integration_id uuid)
returns text
language sql
security definer
set search_path = ''
as $$
  select ds.decrypted_secret
  from public.integrations i
  join vault.decrypted_secrets ds on ds.id = i.secret_ref
  where i.id = p_integration_id;
$$;

create or replace function public.delete_integration_secret(p_integration_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ref uuid;
begin
  select secret_ref into v_ref from public.integrations where id = p_integration_id for update;
  update public.integrations set secret_ref = null, connection_status = 'disconnected'
  where id = p_integration_id;
  if v_ref is not null then
    delete from vault.secrets where id = v_ref;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Bootstrap the first organization and its owner (service role / CLI only).
-- ---------------------------------------------------------------------------
create or replace function public.bootstrap_organization(
  p_owner_user_id uuid,
  p_name text,
  p_slug text,
  p_timezone text default 'UTC',
  p_currency text default 'USD'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  insert into public.organizations (name, slug, timezone, currency)
  values (p_name, p_slug, p_timezone, p_currency)
  returning id into v_org;

  insert into public.organization_members (organization_id, user_id, role, status, joined_at)
  values (v_org, p_owner_user_id, 'owner', 'active', now());

  return v_org;
end;
$$;

-- ---------------------------------------------------------------------------
-- An invited user activates their pending memberships on first sign-in.
-- ---------------------------------------------------------------------------
create or replace function public.accept_pending_invitations()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if auth.uid() is null then
    return 0;
  end if;
  update public.organization_members
  set status = 'active', joined_at = coalesce(joined_at, now())
  where user_id = auth.uid() and status = 'invited';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.set_integration_secret(uuid, text) from public, anon, authenticated;
revoke all on function public.get_integration_secret(uuid) from public, anon, authenticated;
revoke all on function public.delete_integration_secret(uuid) from public, anon, authenticated;
revoke all on function public.bootstrap_organization(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.set_integration_secret(uuid, text) to service_role;
grant execute on function public.get_integration_secret(uuid) to service_role;
grant execute on function public.delete_integration_secret(uuid) to service_role;
grant execute on function public.bootstrap_organization(uuid, text, text, text, text) to service_role;

revoke all on function public.accept_pending_invitations() from public, anon;
grant execute on function public.accept_pending_invitations() to authenticated;
