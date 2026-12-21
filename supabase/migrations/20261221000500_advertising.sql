-- =============================================================================
-- Advertising integration: provider connections, ad accounts, project mapping,
-- native ad hierarchy, daily metrics. Read-only reporting (no write-back to
-- Google Ads / Meta).
-- Spec refs: §7.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- integrations
-- secret_ref points at a Supabase Vault secret (vault.secrets.id). Tokens are
-- never stored in this table, and secret_ref itself is hidden from clients by
-- column privileges (see the RLS migration).
-- ---------------------------------------------------------------------------
create table public.integrations (
  id                    uuid primary key default gen_random_uuid(),
  organization_id       uuid not null references public.organizations (id) on delete cascade,
  provider              public.integration_provider not null,
  display_name          varchar(200) not null,
  external_business_id  varchar(128),
  connection_status     public.connection_status not null default 'disconnected',
  secret_ref            uuid,
  scopes                jsonb not null default '[]'::jsonb,
  connected_by          uuid references public.profiles (id) on delete set null,
  expires_at            timestamptz,
  last_verified_at      timestamptz,
  last_error            text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (id, organization_id)
);
create unique index integrations_org_provider_business_uidx
  on public.integrations (organization_id, provider, coalesce(external_business_id, ''));

-- ---------------------------------------------------------------------------
-- ad_accounts
-- ---------------------------------------------------------------------------
create table public.ad_accounts (
  id                   uuid primary key default gen_random_uuid(),
  organization_id      uuid not null,
  integration_id       uuid not null,
  provider             public.ad_provider not null,
  external_account_id  varchar(64) not null,
  account_name         varchar(255),
  currency             varchar(3),
  timezone             varchar(64),
  account_status       varchar(64),
  metadata             jsonb not null default '{}'::jsonb,
  last_synced_at       timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (integration_id, external_account_id),
  unique (id, organization_id),
  foreign key (integration_id, organization_id) references public.integrations (id, organization_id) on delete cascade
);
create index ad_accounts_org_idx on public.ad_accounts (organization_id, provider);

-- ---------------------------------------------------------------------------
-- project_ad_accounts: the mandatory, explicit project <-> ad account mapping.
-- Connected accounts are NEVER implicitly visible to every project.
-- ---------------------------------------------------------------------------
create table public.project_ad_accounts (
  id             uuid primary key default gen_random_uuid(),
  project_id     uuid not null references public.projects (id) on delete cascade,
  ad_account_id  uuid not null references public.ad_accounts (id) on delete cascade,
  mapped_by      uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  unique (project_id, ad_account_id)
);
create index project_ad_accounts_ad_account_idx on public.project_ad_accounts (ad_account_id);

-- A project may only be mapped to ad accounts of its own organization.
create or replace function private.project_ad_accounts_same_org()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.projects p
    join public.ad_accounts a on a.organization_id = p.organization_id
    where p.id = new.project_id and a.id = new.ad_account_id
  ) then
    raise exception 'project and ad account belong to different organizations' using errcode = '23514';
  end if;
  if auth.uid() is not null then
    new.mapped_by := auth.uid();
  end if;
  return new;
end;
$$;
create trigger project_ad_accounts_same_org before insert or update on public.project_ad_accounts
  for each row execute function private.project_ad_accounts_same_org();

-- ---------------------------------------------------------------------------
-- ad_objects: native hierarchy (account > campaign > ad_group/ad_set > ad),
-- keeping platform identifiers and names.
-- ---------------------------------------------------------------------------
create table public.ad_objects (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null,
  ad_account_id       uuid not null,
  parent_id           uuid references public.ad_objects (id) on delete cascade,
  object_type         varchar(16) not null check (object_type in ('account', 'campaign', 'ad_group', 'ad_set', 'ad')),
  external_object_id  varchar(64) not null,
  name                varchar(500),
  status              varchar(64),
  objective           varchar(128),
  metadata            jsonb not null default '{}'::jsonb,
  last_synced_at      timestamptz,
  unique (ad_account_id, object_type, external_object_id),
  foreign key (ad_account_id, organization_id) references public.ad_accounts (id, organization_id) on delete cascade
);
create index ad_objects_parent_idx on public.ad_objects (parent_id);
create index ad_objects_account_type_idx on public.ad_objects (ad_account_id, object_type);

-- ---------------------------------------------------------------------------
-- daily_ad_metrics
--
-- PROVISIONAL: the specification text was truncated at `entity_level`. The
-- metric columns below are a working assumption covering what both Google Ads
-- and Meta report; confirm against the full spec before building sync jobs.
-- Money is stored in the ad account's currency (not micros).
-- ---------------------------------------------------------------------------
create table public.daily_ad_metrics (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null,
  ad_account_id     uuid not null,
  ad_object_id      uuid references public.ad_objects (id) on delete cascade,
  metric_date       date not null,
  entity_level      varchar(16) not null check (entity_level in ('account', 'campaign', 'ad_group', 'ad_set', 'ad')),
  impressions       bigint not null default 0 check (impressions >= 0),
  reach             bigint check (reach is null or reach >= 0),
  clicks            bigint not null default 0 check (clicks >= 0),
  spend             numeric(14, 4) not null default 0 check (spend >= 0),
  conversions       numeric(14, 4) not null default 0,
  conversion_value  numeric(14, 4) not null default 0,
  currency          varchar(3),
  raw_metrics       jsonb not null default '{}'::jsonb,
  synced_at         timestamptz not null default now(),
  foreign key (ad_account_id, organization_id) references public.ad_accounts (id, organization_id) on delete cascade,
  constraint account_level_has_no_object check ((entity_level = 'account') = (ad_object_id is null))
);
-- One row per account/object/day/level; NULLS NOT DISTINCT so account-level rows (no object) dedupe too.
create unique index daily_ad_metrics_grain_uidx
  on public.daily_ad_metrics (ad_account_id, ad_object_id, metric_date, entity_level) nulls not distinct;
create index daily_ad_metrics_account_date_idx on public.daily_ad_metrics (ad_account_id, metric_date desc);

create trigger integrations_updated_at before update on public.integrations
  for each row execute function private.set_updated_at();
create trigger ad_accounts_updated_at before update on public.ad_accounts
  for each row execute function private.set_updated_at();
