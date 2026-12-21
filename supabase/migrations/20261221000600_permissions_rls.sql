-- =============================================================================
-- Authorization: permission helpers, RLS policies, guard triggers, grants.
-- Spec refs: §1 (project-scoped visibility), §3.1 (roles), §4 (restrictive
-- defaults, ads access opt-in), §6 (immutable activity log), §7 (secrets).
--
-- Access model
--   * Agency-level access  = active org member with role owner | admin | operations_manager.
--     They see every project in the organization and its ads data.
--   * Org admin            = owner | admin. Manages membership, deletes records.
--   * Everyone else sees only projects they are a member of (project_members),
--     and sees ads data only where can_view_ads = true on that membership.
--   * A deactivated profile (is_active = false) or non-active membership has no access.
--   * Ads sync, integrations and secrets are written only by the service role.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Permission helpers (SECURITY DEFINER so they can read membership tables
-- without recursing into RLS). All take an explicit user so triggers can check
-- other users (e.g. task assignees); *_me wrappers use auth.uid().
-- ---------------------------------------------------------------------------

create or replace function private.user_org_role(p_user uuid, p_org uuid)
returns public.org_role
language sql stable security definer
set search_path = ''
as $$
  select m.role
  from public.organization_members m
  join public.profiles pr on pr.id = m.user_id
  where m.organization_id = p_org
    and m.user_id = p_user
    and m.status = 'active'
    and pr.is_active;
$$;

create or replace function private.is_org_member(p_org uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select private.user_org_role(auth.uid(), p_org) is not null;
$$;

create or replace function private.has_agency_access(p_org uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(private.user_org_role(auth.uid(), p_org) in ('owner', 'admin', 'operations_manager'), false);
$$;

create or replace function private.is_org_admin(p_org uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(private.user_org_role(auth.uid(), p_org) in ('owner', 'admin'), false);
$$;

create or replace function private.project_org(p_project uuid)
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select organization_id from public.projects where id = p_project;
$$;

-- The user's effective access to a project:
--   'agency' for agency-level staff, else their project role, else null.
create or replace function private.user_project_access(p_user uuid, p_project uuid)
returns text
language sql stable security definer
set search_path = ''
as $$
  select case
    when private.user_org_role(p_user, p.organization_id) in ('owner', 'admin', 'operations_manager') then 'agency'
    when private.user_org_role(p_user, p.organization_id) is not null then (
      select pm.role::text from public.project_members pm
      where pm.project_id = p.id and pm.user_id = p_user
    )
  end
  from public.projects p
  where p.id = p_project;
$$;

create or replace function private.can_access_project(p_project uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select private.user_project_access(auth.uid(), p_project) is not null;
$$;

create or replace function private.can_contribute_project(p_project uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(private.user_project_access(auth.uid(), p_project)
                  in ('agency', 'project_manager', 'specialist', 'contributor'), false);
$$;

create or replace function private.can_manage_project(p_project uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(private.user_project_access(auth.uid(), p_project) in ('agency', 'project_manager'), false);
$$;

create or replace function private.can_view_project_ads(p_project uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select case
    when s.access = 'agency' then true
    when s.access is null then false   -- not an active org member: stale memberships grant nothing
    else coalesce((
      select pm.can_view_ads from public.project_members pm
      where pm.project_id = p_project and pm.user_id = auth.uid()
    ), false)
  end
  from (select private.user_project_access(auth.uid(), p_project) as access) s;
$$;

create or replace function private.can_export_project_ads(p_project uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select case
    when s.access = 'agency' then true
    when s.access is null then false   -- not an active org member: stale memberships grant nothing
    else coalesce((
      select pm.can_export_ads from public.project_members pm
      where pm.project_id = p_project and pm.user_id = auth.uid()
    ), false)
  end
  from (select private.user_project_access(auth.uid(), p_project) as access) s;
$$;

-- An ad account is visible to agency staff, or to members with ads access on
-- at least one project the account is explicitly mapped to.
create or replace function private.can_view_ad_account(p_ad_account uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select private.has_agency_access(a.organization_id)
      or exists (
        select 1 from public.project_ad_accounts paa
        where paa.ad_account_id = a.id
          and private.can_view_project_ads(paa.project_id)
      )
  from public.ad_accounts a
  where a.id = p_ad_account;
$$;

create or replace function private.task_project(p_task uuid)
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select project_id from public.tasks where id = p_task;
$$;

-- Clients are visible to agency staff, the account manager, and anyone with
-- access to at least one of the client's projects.
create or replace function private.can_view_client(p_client uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select private.has_agency_access(c.organization_id)
      or (c.account_manager_id = auth.uid() and private.is_org_member(c.organization_id))
      or exists (
        select 1 from public.projects p
        where p.client_id = c.id and private.can_access_project(p.id)
      )
  from public.clients c
  where c.id = p_client;
$$;

create or replace function private.shares_org_with(p_user uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members mine
    join public.organization_members theirs on theirs.organization_id = mine.organization_id
    where mine.user_id = auth.uid() and mine.status = 'active'
      and theirs.user_id = p_user
  );
$$;

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Guard triggers (business rules RLS alone cannot express)
-- auth.uid() is null for the service role and for migrations/cron; those
-- trusted paths skip the "who is acting" checks but not the data-integrity ones.
-- ---------------------------------------------------------------------------

-- organization_members: nobody changes their own membership or role, and only
-- owners can grant, change or revoke the owner role.
create or replace function private.guard_organization_members()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_row   public.organization_members := coalesce(new, old);
begin
  if v_actor is null then
    return coalesce(new, old);
  end if;

  -- The single self-service transition: accepting your own invitation.
  if tg_op = 'UPDATE' and old.user_id = v_actor
     and old.status = 'invited' and new.status = 'active'
     and new.role = old.role and new.organization_id = old.organization_id and new.user_id = old.user_id then
    return new;
  end if;

  if v_row.user_id = v_actor or (tg_op = 'UPDATE' and old.user_id = v_actor) then
    raise exception 'you cannot change your own organization membership or role' using errcode = '42501';
  end if;

  if (tg_op in ('UPDATE', 'DELETE') and old.role = 'owner')
     or (tg_op in ('INSERT', 'UPDATE') and new.role = 'owner') then
    if private.user_org_role(v_actor, v_row.organization_id) is distinct from 'owner' then
      raise exception 'only an owner can grant, change or revoke the owner role' using errcode = '42501';
    end if;
  end if;

  if tg_op = 'UPDATE' and (new.organization_id <> old.organization_id or new.user_id <> old.user_id) then
    raise exception 'membership organization and user are immutable' using errcode = '42501';
  end if;

  if tg_op = 'INSERT' then
    new.invited_by := v_actor;
  end if;

  return coalesce(new, old);
end;
$$;
create trigger organization_members_guard
  before insert or update or delete on public.organization_members
  for each row execute function private.guard_organization_members();

-- project_members: member must be active in the project's org; only agency
-- staff may grant ads access; non-agency users cannot edit their own row.
create or replace function private.guard_project_members()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_org   uuid := private.project_org(new.project_id);
begin
  if tg_op = 'UPDATE' and (new.project_id <> old.project_id or new.user_id <> old.user_id) then
    raise exception 'project membership project and user are immutable' using errcode = '42501';
  end if;

  if private.user_org_role(new.user_id, v_org) is null then
    raise exception 'user is not an active member of this organization' using errcode = '23514';
  end if;

  if v_actor is null then
    return new;
  end if;

  if not private.has_agency_access(v_org) then
    if new.user_id = v_actor then
      raise exception 'you cannot change your own project membership' using errcode = '42501';
    end if;
    if (tg_op = 'INSERT' and (new.can_view_ads or new.can_export_ads))
       or (tg_op = 'UPDATE' and (new.can_view_ads is distinct from old.can_view_ads
                                 or new.can_export_ads is distinct from old.can_export_ads)) then
      raise exception 'only agency administrators can change advertising access' using errcode = '42501';
    end if;
  end if;

  if tg_op = 'INSERT' then
    new.added_by := v_actor;
  end if;
  return new;
end;
$$;
create trigger project_members_guard before insert or update on public.project_members
  for each row execute function private.guard_project_members();

-- Tenancy keys never move between organizations.
create or replace function private.guard_immutable_org()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.organization_id <> old.organization_id then
    raise exception 'organization_id is immutable' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger clients_immutable_org before update on public.clients
  for each row execute function private.guard_immutable_org();
create trigger projects_immutable_org before update on public.projects
  for each row execute function private.guard_immutable_org();

-- projects: client must be in the same org (composite FK covers this); the
-- project manager must be an active org member; stamp created_by.
create or replace function private.guard_projects()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.project_manager_id is not null
     and private.user_org_role(new.project_manager_id, new.organization_id) is null then
    raise exception 'project manager must be an active member of the organization' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' and auth.uid() is not null then
    new.created_by := auth.uid();
  end if;
  return new;
end;
$$;
create trigger projects_guard before insert or update on public.projects
  for each row execute function private.guard_projects();

-- The named project manager is automatically a project member with that role.
create or replace function private.sync_project_manager_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.project_manager_id is not null
     and (tg_op = 'INSERT' or new.project_manager_id is distinct from old.project_manager_id) then
    insert into public.project_members (project_id, user_id, role, added_by)
    values (new.id, new.project_manager_id, 'project_manager', auth.uid())
    on conflict (project_id, user_id) do update set role = 'project_manager';
  end if;
  return new;
end;
$$;
create trigger projects_sync_manager after insert or update of project_manager_id on public.projects
  for each row execute function private.sync_project_manager_membership();

create or replace function private.guard_clients()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.account_manager_id is not null
     and private.user_org_role(new.account_manager_id, new.organization_id) is null then
    raise exception 'account manager must be an active member of the organization' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' and auth.uid() is not null then
    new.created_by := auth.uid();
  end if;
  return new;
end;
$$;
create trigger clients_guard before insert or update on public.clients
  for each row execute function private.guard_clients();

-- tasks: assignee and reviewer must have access to the project; stamp created_by.
create or replace function private.guard_tasks()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.assigned_to is not null
     and (tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to)
     and private.user_project_access(new.assigned_to, new.project_id) is null then
    raise exception 'assignee does not have access to this project' using errcode = '23514';
  end if;
  if new.reviewer_id is not null
     and (tg_op = 'INSERT' or new.reviewer_id is distinct from old.reviewer_id)
     and private.user_project_access(new.reviewer_id, new.project_id) is null then
    raise exception 'reviewer does not have access to this project' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' and new.organization_id <> old.organization_id then
    raise exception 'organization_id is immutable' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' and auth.uid() is not null then
    new.created_by := auth.uid();
  end if;
  return new;
end;
$$;
create trigger tasks_guard before insert or update on public.tasks
  for each row execute function private.guard_tasks();

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------------
alter table public.organizations         enable row level security;
alter table public.profiles              enable row level security;
alter table public.organization_members  enable row level security;
alter table public.clients               enable row level security;
alter table public.projects              enable row level security;
alter table public.project_members       enable row level security;
alter table public.project_milestones    enable row level security;
alter table public.tasks                 enable row level security;
alter table public.task_checklist_items  enable row level security;
alter table public.task_comments         enable row level security;
alter table public.task_reviews          enable row level security;
alter table public.work_logs             enable row level security;
alter table public.attachments           enable row level security;
alter table public.activity_events       enable row level security;
alter table public.integrations          enable row level security;
alter table public.ad_accounts           enable row level security;
alter table public.project_ad_accounts   enable row level security;
alter table public.ad_objects            enable row level security;
alter table public.daily_ad_metrics      enable row level security;

-- ---------------------------------------------------------------------------
-- Policies
-- ---------------------------------------------------------------------------

-- organizations
create policy "members read their organization" on public.organizations
  for select to authenticated using (private.is_org_member(id));
create policy "org admins update their organization" on public.organizations
  for update to authenticated using (private.is_org_admin(id)) with check (private.is_org_admin(id));

-- profiles
create policy "read own and colleagues' profiles" on public.profiles
  for select to authenticated using (id = auth.uid() or private.shares_org_with(id));
create policy "update own profile" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- organization_members
create policy "members read org membership" on public.organization_members
  for select to authenticated using (private.is_org_member(organization_id) or user_id = auth.uid());
create policy "org admins add members" on public.organization_members
  for insert to authenticated with check (private.is_org_admin(organization_id));
create policy "org admins update members" on public.organization_members
  for update to authenticated using (private.is_org_admin(organization_id))
  with check (private.is_org_admin(organization_id));
create policy "org admins remove members" on public.organization_members
  for delete to authenticated using (private.is_org_admin(organization_id));

-- clients
create policy "read visible clients" on public.clients
  for select to authenticated using (private.can_view_client(id));
create policy "agency staff create clients" on public.clients
  for insert to authenticated with check (private.has_agency_access(organization_id));
create policy "agency staff update clients" on public.clients
  for update to authenticated using (private.has_agency_access(organization_id))
  with check (private.has_agency_access(organization_id));
create policy "org admins delete clients" on public.clients
  for delete to authenticated using (private.is_org_admin(organization_id));

-- projects
create policy "read accessible projects" on public.projects
  for select to authenticated using (private.can_access_project(id));
create policy "agency staff create projects" on public.projects
  for insert to authenticated with check (private.has_agency_access(organization_id));
create policy "project managers update projects" on public.projects
  for update to authenticated using (private.can_manage_project(id))
  with check (private.can_manage_project(id));
create policy "org admins delete projects" on public.projects
  for delete to authenticated using (private.is_org_admin(organization_id));

-- project_members
create policy "read members of accessible projects" on public.project_members
  for select to authenticated using (private.can_access_project(project_id));
create policy "project managers add members" on public.project_members
  for insert to authenticated with check (private.can_manage_project(project_id));
create policy "project managers update members" on public.project_members
  for update to authenticated using (private.can_manage_project(project_id))
  with check (private.can_manage_project(project_id));
create policy "project managers remove members" on public.project_members
  for delete to authenticated using (private.can_manage_project(project_id));

-- project_milestones
create policy "read milestones" on public.project_milestones
  for select to authenticated using (private.can_access_project(project_id));
create policy "project managers write milestones" on public.project_milestones
  for all to authenticated using (private.can_manage_project(project_id))
  with check (private.can_manage_project(project_id));

-- tasks
create policy "read tasks" on public.tasks
  for select to authenticated using (private.can_access_project(project_id));
create policy "contributors create tasks" on public.tasks
  for insert to authenticated with check (private.can_contribute_project(project_id));
create policy "contributors update tasks" on public.tasks
  for update to authenticated using (private.can_contribute_project(project_id))
  with check (private.can_contribute_project(project_id));
create policy "project managers delete tasks" on public.tasks
  for delete to authenticated using (private.can_manage_project(project_id));

-- task_checklist_items
create policy "read checklist" on public.task_checklist_items
  for select to authenticated using (private.can_access_project(private.task_project(task_id)));
create policy "contributors write checklist" on public.task_checklist_items
  for all to authenticated using (private.can_contribute_project(private.task_project(task_id)))
  with check (private.can_contribute_project(private.task_project(task_id)));

-- task_comments (soft delete via deleted_at; no hard delete for users)
create policy "read comments" on public.task_comments
  for select to authenticated using (private.can_access_project(private.task_project(task_id)));
create policy "contributors comment as themselves" on public.task_comments
  for insert to authenticated
  with check (user_id = auth.uid() and private.can_contribute_project(private.task_project(task_id)));
create policy "authors edit own comments" on public.task_comments
  for update to authenticated
  using (user_id = auth.uid() and private.can_contribute_project(private.task_project(task_id)))
  with check (user_id = auth.uid());

-- task_reviews
create policy "read reviews" on public.task_reviews
  for select to authenticated using (private.can_access_project(private.task_project(task_id)));
create policy "reviewers and managers create reviews" on public.task_reviews
  for insert to authenticated with check (
    private.can_manage_project(private.task_project(task_id))
    or (reviewer_id = auth.uid() and private.can_access_project(private.task_project(task_id)))
  );
create policy "reviewers and managers update reviews" on public.task_reviews
  for update to authenticated using (
    private.can_manage_project(private.task_project(task_id))
    or (reviewer_id = auth.uid() and private.can_access_project(private.task_project(task_id)))
  );

-- work_logs: everyone sees their own; project managers see their project's.
create policy "read own or managed work logs" on public.work_logs
  for select to authenticated using (user_id = auth.uid() or private.can_manage_project(project_id));
create policy "log own work" on public.work_logs
  for insert to authenticated with check (user_id = auth.uid() and private.can_contribute_project(project_id));
create policy "edit own work logs" on public.work_logs
  for update to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid() and private.can_contribute_project(project_id));
create policy "delete own work logs" on public.work_logs
  for delete to authenticated using (user_id = auth.uid());

-- attachments
create policy "read attachments" on public.attachments
  for select to authenticated using (private.can_access_project(project_id));
create policy "contributors upload attachments" on public.attachments
  for insert to authenticated with check (uploaded_by = auth.uid() and private.can_contribute_project(project_id));
create policy "uploaders and managers delete attachments" on public.attachments
  for delete to authenticated using (uploaded_by = auth.uid() or private.can_manage_project(project_id));

-- activity_events: read-only for users; written only by SECURITY DEFINER triggers.
create policy "read activity" on public.activity_events
  for select to authenticated using (
    private.has_agency_access(organization_id)
    or (project_id is not null and private.can_access_project(project_id))
  );

-- integrations: agency staff can see connection status; nobody but the service role writes.
create policy "agency staff read integrations" on public.integrations
  for select to authenticated using (private.has_agency_access(organization_id));

-- advertising data: read-only, gated by explicit project mapping + ads permission.
create policy "read permitted ad accounts" on public.ad_accounts
  for select to authenticated using (private.can_view_ad_account(id));
create policy "read permitted ad account mappings" on public.project_ad_accounts
  for select to authenticated using (private.can_view_project_ads(project_id));
create policy "agency staff map ad accounts" on public.project_ad_accounts
  for insert to authenticated with check (private.has_agency_access(private.project_org(project_id)));
create policy "agency staff unmap ad accounts" on public.project_ad_accounts
  for delete to authenticated using (private.has_agency_access(private.project_org(project_id)));
create policy "read permitted ad objects" on public.ad_objects
  for select to authenticated using (private.can_view_ad_account(ad_account_id));
create policy "read permitted ad metrics" on public.daily_ad_metrics
  for select to authenticated using (private.can_view_ad_account(ad_account_id));

-- ---------------------------------------------------------------------------
-- Table and column privileges (defence in depth on top of RLS)
-- ---------------------------------------------------------------------------

-- Internal tool: anonymous visitors get nothing.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

-- profiles: users may only edit their own descriptive fields; email and
-- is_active are managed server-side by admins.
revoke update on public.profiles from authenticated;
grant update (full_name, job_title, avatar_url, phone_e164, whatsapp_opt_in_at) on public.profiles to authenticated;
revoke insert, delete on public.profiles from authenticated;

-- organizations: no client-side create/delete; admins edit display fields only.
revoke insert, delete, update on public.organizations from authenticated;
grant update (name, logo_url, timezone, currency) on public.organizations to authenticated;

-- task_comments: only the text and soft-delete marker are editable; no hard delete.
revoke update, delete on public.task_comments from authenticated;
grant update (comment, deleted_at) on public.task_comments to authenticated;

-- attachments: immutable metadata.
revoke update on public.attachments from authenticated;

-- activity_events: read-only.
revoke insert, update, delete, truncate on public.activity_events from authenticated;

-- Provider data is written by the service role only.
revoke insert, update, delete, truncate on public.integrations, public.ad_accounts,
  public.ad_objects, public.daily_ad_metrics from authenticated;

-- integrations.secret_ref is never readable by clients.
revoke select on public.integrations from authenticated;
grant select (id, organization_id, provider, display_name, external_business_id, connection_status,
              scopes, connected_by, expires_at, last_verified_at, last_error, created_at, updated_at)
  on public.integrations to authenticated;

-- project_ad_accounts mappings are created or removed, never edited.
revoke update on public.project_ad_accounts from authenticated;
