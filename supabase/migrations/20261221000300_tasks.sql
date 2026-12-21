-- =============================================================================
-- Task management: tasks, checklists, comments, reviews, work logs.
-- Spec refs: §5.
-- =============================================================================

create table public.tasks (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null,
  project_id       uuid not null,
  parent_task_id   uuid references public.tasks (id) on delete cascade,
  title            varchar(300) not null,
  description      text,
  status           public.task_status not null default 'todo',
  priority         public.priority_level not null default 'medium',
  assigned_to      uuid references public.profiles (id) on delete set null,
  created_by       uuid references public.profiles (id) on delete set null,
  reviewer_id      uuid references public.profiles (id) on delete set null,
  start_date       date,
  due_date         date,
  estimated_hours  numeric(7, 2) check (estimated_hours is null or estimated_hours >= 0),
  completed_at     timestamptz,
  position         integer not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  foreign key (project_id, organization_id) references public.projects (id, organization_id) on delete cascade,
  constraint task_dates_ordered check (due_date is null or start_date is null or due_date >= start_date),
  constraint task_not_own_parent check (parent_task_id is null or parent_task_id <> id)
);
create index tasks_project_status_idx on public.tasks (project_id, status, position);
create index tasks_assignee_open_idx on public.tasks (assigned_to, due_date)
  where status not in ('completed', 'cancelled');
create index tasks_reviewer_idx on public.tasks (reviewer_id) where reviewer_id is not null;
create index tasks_parent_idx on public.tasks (parent_task_id) where parent_task_id is not null;
create index tasks_org_due_open_idx on public.tasks (organization_id, due_date)
  where status not in ('completed', 'cancelled');

create table public.task_checklist_items (
  id            uuid primary key default gen_random_uuid(),
  task_id       uuid not null references public.tasks (id) on delete cascade,
  title         varchar(300) not null,
  is_completed  boolean not null default false,
  position      integer not null default 0,
  completed_by  uuid references public.profiles (id) on delete set null,
  completed_at  timestamptz,
  created_at    timestamptz not null default now()
);
create index task_checklist_items_task_idx on public.task_checklist_items (task_id, position);

create table public.task_comments (
  id                 uuid primary key default gen_random_uuid(),
  task_id            uuid not null references public.tasks (id) on delete cascade,
  user_id            uuid references public.profiles (id) on delete set null,
  comment            text not null check (length(comment) between 1 and 10000),
  parent_comment_id  uuid references public.task_comments (id) on delete cascade,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  deleted_at         timestamptz
);
create index task_comments_task_idx on public.task_comments (task_id, created_at);

create table public.task_reviews (
  id           uuid primary key default gen_random_uuid(),
  task_id      uuid not null references public.tasks (id) on delete cascade,
  reviewer_id  uuid references public.profiles (id) on delete set null,
  status       public.review_status not null default 'pending',
  feedback     text,
  reviewed_at  timestamptz,
  created_at   timestamptz not null default now()
);
create index task_reviews_task_idx on public.task_reviews (task_id, created_at desc);
create index task_reviews_reviewer_pending_idx on public.task_reviews (reviewer_id) where status = 'pending';

-- task_id is nullable: employees can log a daily update without an assigned task (§5).
create table public.work_logs (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null,
  project_id          uuid not null,
  task_id             uuid references public.tasks (id) on delete set null,
  user_id             uuid not null references public.profiles (id) on delete cascade,
  work_date           date not null default current_date,
  description         text not null check (length(description) between 1 and 5000),
  time_spent_minutes  integer not null check (time_spent_minutes between 1 and 1440),
  work_type           public.work_type not null default 'execution',
  created_at          timestamptz not null default now(),
  foreign key (project_id, organization_id) references public.projects (id, organization_id) on delete cascade
);
create index work_logs_user_date_idx on public.work_logs (user_id, work_date desc);
create index work_logs_project_date_idx on public.work_logs (project_id, work_date desc);

create trigger tasks_updated_at before update on public.tasks
  for each row execute function private.set_updated_at();
create trigger task_comments_updated_at before update on public.task_comments
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Integrity triggers
-- ---------------------------------------------------------------------------

-- completed_at follows status; subtasks must live in their parent's project.
create or replace function private.tasks_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'completed' then
    if tg_op = 'INSERT' or old.status is distinct from 'completed' then
      new.completed_at := coalesce(new.completed_at, now());
    end if;
  else
    new.completed_at := null;
  end if;

  if new.parent_task_id is not null and not exists (
    select 1 from public.tasks p
    where p.id = new.parent_task_id and p.project_id = new.project_id
  ) then
    raise exception 'parent task must belong to the same project' using errcode = '23514';
  end if;

  return new;
end;
$$;
create trigger tasks_before_write before insert or update on public.tasks
  for each row execute function private.tasks_before_write();

create or replace function private.checklist_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_completed and (tg_op = 'INSERT' or not old.is_completed) then
    new.completed_at := now();
    new.completed_by := auth.uid();
  elsif not new.is_completed then
    new.completed_at := null;
    new.completed_by := null;
  end if;
  return new;
end;
$$;
create trigger task_checklist_items_before_write before insert or update on public.task_checklist_items
  for each row execute function private.checklist_before_write();

-- A work log's task, if any, must belong to the log's project.
create or replace function private.work_logs_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.task_id is not null and not exists (
    select 1 from public.tasks t where t.id = new.task_id and t.project_id = new.project_id
  ) then
    raise exception 'work log task must belong to the same project' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger work_logs_before_write before insert or update on public.work_logs
  for each row execute function private.work_logs_before_write();

-- reviewed_at is set when a review leaves 'pending'.
create or replace function private.task_reviews_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status <> 'pending' and (tg_op = 'INSERT' or old.status = 'pending' or new.status <> old.status) then
    new.reviewed_at := now();
  elsif new.status = 'pending' then
    new.reviewed_at := null;
  end if;
  return new;
end;
$$;
create trigger task_reviews_before_write before insert or update on public.task_reviews
  for each row execute function private.task_reviews_before_write();
