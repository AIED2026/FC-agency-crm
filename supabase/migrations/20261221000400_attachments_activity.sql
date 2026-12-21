-- =============================================================================
-- Attachments (metadata only) and the append-only activity history.
-- Spec refs: §6.
-- =============================================================================

create table public.attachments (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null,
  project_id       uuid not null,
  entity_type      varchar(32) not null check (entity_type in ('project', 'task', 'milestone', 'comment', 'creative', 'report', 'document')),
  entity_id        uuid not null,
  file_name        varchar(255) not null,
  storage_path     text not null unique,
  mime_type        varchar(255),
  file_size        bigint check (file_size is null or file_size >= 0),
  uploaded_by      uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  foreign key (project_id, organization_id) references public.projects (id, organization_id) on delete cascade,
  -- Files must sit under <organization-id>/projects/<project-id>/ in storage (§6).
  constraint storage_path_scoped check (
    storage_path like organization_id::text || '/projects/' || project_id::text || '/%'
  )
);
create index attachments_entity_idx on public.attachments (entity_type, entity_id);
create index attachments_project_idx on public.attachments (project_id, created_at desc);

create table public.activity_events (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  project_id       uuid references public.projects (id) on delete set null,
  actor_id         uuid references public.profiles (id) on delete set null,
  entity_type      varchar(64) not null,
  entity_id        uuid not null,
  action           varchar(64) not null,
  old_values       jsonb,
  new_values       jsonb,
  metadata         jsonb not null default '{}'::jsonb,
  created_at       timestamptz not null default now()
);
create index activity_events_project_idx on public.activity_events (project_id, created_at desc);
create index activity_events_org_idx on public.activity_events (organization_id, created_at desc);
create index activity_events_entity_idx on public.activity_events (entity_type, entity_id, created_at desc);

-- Append-only: block UPDATE and DELETE for everyone, including the service role.
-- (ON DELETE SET NULL from projects/profiles is still allowed: it only nulls references.)
create or replace function private.activity_events_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE'
     and new.id = old.id
     and new.organization_id = old.organization_id
     and new.entity_type = old.entity_type
     and new.entity_id = old.entity_id
     and new.action = old.action
     and new.old_values is not distinct from old.old_values
     and new.new_values is not distinct from old.new_values
     and new.metadata = old.metadata
     and new.created_at = old.created_at
     and (new.project_id is not distinct from old.project_id or new.project_id is null)
     and (new.actor_id is not distinct from old.actor_id or new.actor_id is null)
  then
    return new; -- referential SET NULL cascade
  end if;
  if tg_op = 'DELETE' and not exists (
    select 1 from public.organizations o where o.id = old.organization_id
  ) then
    return old; -- the whole tenant is being deleted (ON DELETE CASCADE)
  end if;
  raise exception 'activity_events is append-only' using errcode = '42501';
end;
$$;
create trigger activity_events_no_update before update on public.activity_events
  for each row execute function private.activity_events_immutable();
create trigger activity_events_no_delete before delete on public.activity_events
  for each row execute function private.activity_events_immutable();
