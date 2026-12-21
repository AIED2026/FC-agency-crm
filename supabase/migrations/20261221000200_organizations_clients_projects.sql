-- =============================================================================
-- Organizations, users, clients, projects, project members, milestones.
-- Spec refs: §3.1, §4.
--
-- Tenancy rule: every project-scoped row carries organization_id AND project_id,
-- and a composite FK to projects(id, organization_id) guarantees the two agree.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- organizations
-- ---------------------------------------------------------------------------
create table public.organizations (
  id          uuid primary key default gen_random_uuid(),
  name        varchar(200) not null,
  slug        varchar(100) not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  logo_url    text,
  timezone    varchar(64) not null default 'UTC',
  currency    varchar(3)  not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id                  uuid primary key references auth.users (id) on delete cascade,
  full_name           varchar(200) not null default '',
  email               varchar(320) not null,
  job_title           varchar(200),
  avatar_url          text,
  phone_e164          varchar(16) check (phone_e164 is null or phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  whatsapp_opt_in_at  timestamptz,
  is_active           boolean not null default true,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  -- WhatsApp opt-in is meaningless without a number to message.
  constraint whatsapp_opt_in_requires_phone check (whatsapp_opt_in_at is null or phone_e164 is not null)
);

-- ---------------------------------------------------------------------------
-- organization_members
-- ---------------------------------------------------------------------------
create table public.organization_members (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  user_id          uuid not null references public.profiles (id) on delete cascade,
  role             public.org_role not null default 'member',
  status           public.member_status not null default 'invited',
  invited_by       uuid references public.profiles (id) on delete set null,
  joined_at        timestamptz,
  created_at       timestamptz not null default now(),
  unique (organization_id, user_id)
);
create index organization_members_user_idx on public.organization_members (user_id);

-- ---------------------------------------------------------------------------
-- clients
-- ---------------------------------------------------------------------------
create table public.clients (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null references public.organizations (id) on delete cascade,
  client_name         varchar(200) not null,
  client_code         varchar(32),
  industry            varchar(120),
  website             text,
  contact_name        varchar(200),
  contact_email       varchar(320),
  contact_phone       varchar(32),
  account_manager_id  uuid references public.profiles (id) on delete set null,
  status              public.client_status not null default 'active',
  notes               text,
  created_by          uuid references public.profiles (id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (id, organization_id)
);
create unique index clients_org_code_uidx on public.clients (organization_id, client_code) where client_code is not null;
create index clients_org_status_idx on public.clients (organization_id, status);
create index clients_account_manager_idx on public.clients (account_manager_id);

-- ---------------------------------------------------------------------------
-- projects (the central entity)
-- ---------------------------------------------------------------------------
create table public.projects (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null references public.organizations (id) on delete cascade,
  client_id           uuid not null,
  project_name        varchar(200) not null,
  project_code        varchar(32),
  description         text,
  service_type        varchar(64) not null default 'Other' check (service_type in (
                        'Performance Marketing', 'Google Ads', 'Meta Ads', 'SEO', 'Content Marketing',
                        'Social Media Management', 'Website Development', 'Ecommerce',
                        'Creative Production', 'Other')),
  start_date          date,
  deadline            date,
  priority            public.priority_level not null default 'medium',
  status              public.project_status not null default 'planning',
  project_manager_id  uuid references public.profiles (id) on delete set null,
  created_by          uuid references public.profiles (id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  archived_at         timestamptz,
  unique (id, organization_id),
  foreign key (client_id, organization_id) references public.clients (id, organization_id) on delete restrict,
  constraint project_dates_ordered check (deadline is null or start_date is null or deadline >= start_date)
);
create unique index projects_org_code_uidx on public.projects (organization_id, project_code) where project_code is not null;
create index projects_org_status_idx on public.projects (organization_id, status) where archived_at is null;
create index projects_client_idx on public.projects (client_id);
create index projects_manager_idx on public.projects (project_manager_id);

-- ---------------------------------------------------------------------------
-- project_members (project-wise access control)
-- Ads access is OFF by default and must be granted explicitly (§4).
-- ---------------------------------------------------------------------------
create table public.project_members (
  id              uuid primary key default gen_random_uuid(),
  project_id      uuid not null references public.projects (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  role            public.project_role not null default 'contributor',
  can_view_ads    boolean not null default false,
  can_export_ads  boolean not null default false,
  added_by        uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  unique (project_id, user_id),
  -- Exporting ads data without being able to see it makes no sense.
  constraint export_requires_view check (not can_export_ads or can_view_ads)
);
create index project_members_user_idx on public.project_members (user_id);

-- ---------------------------------------------------------------------------
-- project_milestones
-- ---------------------------------------------------------------------------
create table public.project_milestones (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null,
  project_id       uuid not null,
  title            varchar(200) not null,
  description      text,
  due_date         date,
  status           public.milestone_status not null default 'pending',
  completed_at     timestamptz,
  created_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  foreign key (project_id, organization_id) references public.projects (id, organization_id) on delete cascade
);
create index project_milestones_project_due_idx on public.project_milestones (project_id, due_date);

-- updated_at triggers
create trigger organizations_updated_at before update on public.organizations
  for each row execute function private.set_updated_at();
create trigger profiles_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();
create trigger clients_updated_at before update on public.clients
  for each row execute function private.set_updated_at();
create trigger projects_updated_at before update on public.projects
  for each row execute function private.set_updated_at();
create trigger project_milestones_updated_at before update on public.project_milestones
  for each row execute function private.set_updated_at();

-- Keep milestone completed_at consistent with status.
create or replace function private.sync_milestone_completed_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'completed' and new.completed_at is null then
    new.completed_at := now();
  elsif new.status <> 'completed' then
    new.completed_at := null;
  end if;
  return new;
end;
$$;
create trigger project_milestones_completed_at before insert or update of status on public.project_milestones
  for each row execute function private.sync_milestone_completed_at();

-- ---------------------------------------------------------------------------
-- Create a profile automatically when an auth user is created (invite flow).
-- ---------------------------------------------------------------------------
create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_auth_user();
