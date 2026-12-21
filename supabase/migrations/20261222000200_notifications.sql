-- =============================================================================
-- Notifications: in-app records, per-user channel preferences, an email /
-- WhatsApp delivery queue, automatic fan-out from the activity log, and
-- scheduled reminders.
--
-- Flow
--   activity_events INSERT ──► private.fanout_activity() ──► private.notify()
--   cron (hourly)          ──► private.generate_scheduled_notifications() ──► private.notify()
--   notifications INSERT   ──► notification_deliveries (one row per external channel)
--   /api/cron/notifications ─► claim_notification_deliveries() ─► Resend / WhatsApp
--                            ─► complete_notification_delivery()
--
-- The delivery queue is a table drained with SELECT … FOR UPDATE SKIP LOCKED
-- (same semantics as pgmq, but transactional with the notification insert and
-- inspectable with plain SQL).
-- =============================================================================

create type public.notification_channel as enum ('in_app', 'email', 'whatsapp');
create type public.delivery_status as enum ('pending', 'processing', 'sent', 'failed', 'skipped');

-- Catalogue of notification types (kept as a CHECK so adding one is a migration).
create or replace function private.notification_types()
returns text[]
language sql immutable
set search_path = ''
as $$
  select array[
    'task_assigned', 'review_requested', 'review_completed', 'task_completed', 'task_blocked',
    'task_comment', 'mention', 'deadline_changed', 'task_due_soon', 'task_overdue',
    'milestone_due_soon', 'added_to_project', 'integration_error'
  ]::text[]
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.notifications (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  user_id          uuid not null references public.profiles (id) on delete cascade,
  project_id       uuid references public.projects (id) on delete cascade,
  actor_id         uuid references public.profiles (id) on delete set null,
  type             varchar(48) not null check (type = any (private.notification_types())),
  title            varchar(300) not null,
  body             text,
  link             text check (link is null or link like '/%'),
  entity_type      varchar(64),
  entity_id        uuid,
  dedupe_key       text,
  read_at          timestamptz,
  created_at       timestamptz not null default now()
);
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index notifications_user_unread_idx on public.notifications (user_id) where read_at is null;
create unique index notifications_dedupe_uidx on public.notifications (user_id, dedupe_key) where dedupe_key is not null;

create table public.notification_preferences (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  type        varchar(48) not null check (type = any (private.notification_types())),
  in_app      boolean not null default true,
  email       boolean not null default false,
  whatsapp    boolean not null default false,
  updated_at  timestamptz not null default now(),
  primary key (user_id, type)
);

create table public.notification_deliveries (
  id                   uuid primary key default gen_random_uuid(),
  notification_id      uuid not null references public.notifications (id) on delete cascade,
  organization_id      uuid not null references public.organizations (id) on delete cascade,
  user_id              uuid not null references public.profiles (id) on delete cascade,
  channel              public.notification_channel not null check (channel <> 'in_app'),
  status               public.delivery_status not null default 'pending',
  attempts             integer not null default 0,
  next_attempt_at      timestamptz not null default now(),
  locked_at            timestamptz,
  last_error           text,
  provider_message_id  text,
  sent_at              timestamptz,
  created_at           timestamptz not null default now(),
  unique (notification_id, channel)
);
create index notification_deliveries_queue_idx on public.notification_deliveries (next_attempt_at)
  where status in ('pending', 'processing');
create index notification_deliveries_provider_idx on public.notification_deliveries (provider_message_id)
  where provider_message_id is not null;

create trigger notification_preferences_updated_at before update on public.notification_preferences
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Defaults: in-app for everything; email for things that need action;
-- WhatsApp (only ever used after explicit opt-in) for the most urgent.
-- ---------------------------------------------------------------------------
create or replace function private.notification_default(p_type text, p_channel public.notification_channel)
returns boolean
language sql immutable
set search_path = ''
as $$
  select case p_channel
    when 'in_app' then true
    when 'email' then p_type in ('task_assigned', 'review_requested', 'mention', 'task_overdue',
                                 'added_to_project', 'integration_error', 'milestone_due_soon')
    when 'whatsapp' then p_type in ('task_assigned', 'review_requested', 'task_overdue')
  end
$$;

create or replace function private.notification_enabled(p_user uuid, p_type text, p_channel public.notification_channel)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(
    (select case p_channel when 'in_app' then np.in_app when 'email' then np.email else np.whatsapp end
     from public.notification_preferences np where np.user_id = p_user and np.type = p_type),
    private.notification_default(p_type, p_channel)
  )
$$;

-- ---------------------------------------------------------------------------
-- private.notify(): the single entry point for creating notifications.
-- Skips the actor, inactive users and anyone without access to the project.
-- ---------------------------------------------------------------------------
create or replace function private.notify(
  p_org uuid,
  p_users uuid[],
  p_type text,
  p_title text,
  p_body text default null,
  p_link text default null,
  p_project uuid default null,
  p_actor uuid default null,
  p_entity_type text default null,
  p_entity_id uuid default null,
  p_dedupe_key text default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  insert into public.notifications
    (organization_id, user_id, project_id, actor_id, type, title, body, link, entity_type, entity_id, dedupe_key, read_at)
  select p_org, u, p_project, p_actor, p_type, left(p_title, 300), p_body, p_link, p_entity_type, p_entity_id, p_dedupe_key,
         -- In-app turned off: keep the record (it drives email/WhatsApp) but never count it as unread.
         case when private.notification_enabled(u, p_type, 'in_app') then null else now() end
  from (select distinct unnest(p_users) as u) recipients
  where u is not null
    and u is distinct from p_actor
    and private.user_org_role(u, p_org) is not null
    and (p_project is null or private.user_project_access(u, p_project) is not null)
  on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Queue external deliveries for each new notification according to preferences.
create or replace function private.enqueue_notification_deliveries()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles;
begin
  select * into v_profile from public.profiles where id = new.user_id;
  if not found or not v_profile.is_active then
    return null;
  end if;

  if v_profile.email <> '' and private.notification_enabled(new.user_id, new.type, 'email') then
    insert into public.notification_deliveries (notification_id, organization_id, user_id, channel)
    values (new.id, new.organization_id, new.user_id, 'email');
  end if;

  if v_profile.whatsapp_opt_in_at is not null and v_profile.phone_e164 is not null
     and private.notification_enabled(new.user_id, new.type, 'whatsapp') then
    insert into public.notification_deliveries (notification_id, organization_id, user_id, channel)
    values (new.id, new.organization_id, new.user_id, 'whatsapp');
  end if;
  return null;
end;
$$;
create trigger notifications_enqueue_deliveries after insert on public.notifications
  for each row execute function private.enqueue_notification_deliveries();

-- ---------------------------------------------------------------------------
-- @mentions: "@priya" matches the email local part, "@john-smith" the
-- hyphenated full name. Only people with access to the project resolve.
-- ---------------------------------------------------------------------------
create or replace function private.resolve_mentions(p_text text, p_project uuid)
returns uuid[]
language sql stable security definer
set search_path = ''
as $$
  with handles as (
    select distinct lower(regexp_replace(m[1], '[._-]+$', '')) as handle
    from regexp_matches(coalesce(p_text, ''), '(?:^|[^[:alnum:]_@])@([[:alnum:]][[:alnum:]._-]{0,63})', 'g') as m
  )
  select coalesce(array_agg(distinct p.id), '{}')
  from handles h
  join public.profiles p
    on lower(split_part(p.email, '@', 1)) = h.handle
    or lower(regexp_replace(trim(p.full_name), '\s+', '-', 'g')) = h.handle
  where private.user_project_access(p.id, p_project) is not null
$$;

-- ---------------------------------------------------------------------------
-- Fan-out from the activity log.
-- ---------------------------------------------------------------------------
create or replace function private.fanout_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_new     jsonb := coalesce(new.new_values, '{}'::jsonb);
  v_actor   text  := coalesce((select nullif(full_name, '') from public.profiles where id = new.actor_id), 'Someone');
  v_task    public.tasks;
  v_link    text;
  v_title   text;
  v_mentioned uuid[];
  v_project_name text;
begin
  if new.project_id is null then
    return null;
  end if;
  select project_name into v_project_name from public.projects where id = new.project_id;

  -- ---- Tasks ---------------------------------------------------------------
  if new.entity_type = 'task' and new.action <> 'task.deleted' then
    select * into v_task from public.tasks where id = new.entity_id;
    if not found then return null; end if;
    v_link := '/projects/' || v_task.project_id || '/tasks/' || v_task.id;

    if v_new ? 'assigned_to' and v_task.assigned_to is not null then
      perform private.notify(new.organization_id, array[v_task.assigned_to], 'task_assigned',
        v_actor || ' assigned you: ' || v_task.title, v_project_name, v_link, new.project_id, new.actor_id, 'task', v_task.id);
    end if;

    if new.action <> 'task.created' and v_new ? 'status' then
      if v_task.status in ('internal_review', 'awaiting_approval') and v_task.reviewer_id is not null then
        perform private.notify(new.organization_id, array[v_task.reviewer_id], 'review_requested',
          v_actor || ' requested your review: ' || v_task.title, v_project_name, v_link,
          new.project_id, new.actor_id, 'task', v_task.id);
      elsif v_task.status = 'blocked' then
        perform private.notify(new.organization_id,
          array(select pm.user_id from public.project_members pm
                where pm.project_id = v_task.project_id and pm.role = 'project_manager'),
          'task_blocked', 'Blocked: ' || v_task.title, v_project_name, v_link, new.project_id, new.actor_id, 'task', v_task.id);
      elsif v_task.status = 'completed' then
        perform private.notify(new.organization_id, array[v_task.created_by], 'task_completed',
          v_actor || ' completed: ' || v_task.title, v_project_name, v_link, new.project_id, new.actor_id, 'task', v_task.id);
      end if;
    end if;

    if new.action <> 'task.created' and v_new ? 'due_date' then
      perform private.notify(new.organization_id, array[v_task.assigned_to], 'deadline_changed',
        'New due date for ' || v_task.title || ': ' || coalesce(to_char(v_task.due_date, 'DD Mon YYYY'), 'none'),
        v_project_name, v_link, new.project_id, new.actor_id, 'task', v_task.id);
    end if;

  -- ---- Comments ------------------------------------------------------------
  elsif new.action = 'comment.added' then
    select * into v_task from public.tasks where id = (v_new ->> 'task_id')::uuid;
    if not found then return null; end if;
    v_link := '/projects/' || v_task.project_id || '/tasks/' || v_task.id;
    v_mentioned := private.resolve_mentions(v_new ->> 'comment', v_task.project_id);

    perform private.notify(new.organization_id, v_mentioned, 'mention',
      v_actor || ' mentioned you on ' || v_task.title, left(v_new ->> 'comment', 280), v_link,
      new.project_id, new.actor_id, 'task', v_task.id);
    perform private.notify(new.organization_id,
      array(select u from unnest(array[v_task.assigned_to, v_task.reviewer_id, v_task.created_by]) u
            where u is not null and u <> all (v_mentioned)),
      'task_comment', v_actor || ' commented on ' || v_task.title, left(v_new ->> 'comment', 280), v_link,
      new.project_id, new.actor_id, 'task', v_task.id);

  -- ---- Reviews -------------------------------------------------------------
  elsif new.entity_type = 'review' and new.action like 'review.%' and new.action <> 'review.pending' and new.action <> 'review.updated' then
    select * into v_task from public.tasks where id = (v_new ->> 'task_id')::uuid;
    if not found then return null; end if;
    v_title := case v_new ->> 'status'
      when 'approved' then v_actor || ' approved ' || v_task.title
      when 'changes_requested' then v_actor || ' requested changes on ' || v_task.title
      else v_actor || ' rejected ' || v_task.title end;
    perform private.notify(new.organization_id, array[v_task.assigned_to], 'review_completed', v_title,
      v_new ->> 'feedback', '/projects/' || v_task.project_id || '/tasks/' || v_task.id,
      new.project_id, new.actor_id, 'task', v_task.id);

  -- ---- Project membership --------------------------------------------------
  elsif new.action = 'project_member.added' then
    perform private.notify(new.organization_id, array[(v_new ->> 'user_id')::uuid], 'added_to_project',
      case when new.actor_id is null then 'You were added to ' || v_project_name
           else v_actor || ' added you to ' || v_project_name end,
      null, '/projects/' || new.project_id,
      new.project_id, new.actor_id, 'project', new.project_id);
  end if;

  return null;
end;
$$;
create trigger activity_events_fanout after insert on public.activity_events
  for each row execute function private.fanout_activity();

-- ---------------------------------------------------------------------------
-- Scheduled reminders (run hourly by Supabase Cron). Idempotent via dedupe keys,
-- so each reminder is sent once per due date. "Today" is the agency's local date.
-- ---------------------------------------------------------------------------
create or replace function private.generate_scheduled_notifications()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_total integer := 0;
begin
  for r in
    select t.*, o.timezone, p.project_name,
           (now() at time zone o.timezone)::date as today
    from public.tasks t
    join public.projects p on p.id = t.project_id and p.archived_at is null
    join public.organizations o on o.id = t.organization_id
    where t.status not in ('completed', 'cancelled')
      and t.assigned_to is not null
      and t.due_date is not null
      and t.due_date <= (now() at time zone o.timezone)::date + 1
  loop
    if r.due_date = r.today + 1 then
      v_total := v_total + private.notify(r.organization_id, array[r.assigned_to], 'task_due_soon',
        'Due tomorrow: ' || r.title, r.project_name, '/projects/' || r.project_id || '/tasks/' || r.id,
        r.project_id, null, 'task', r.id, 'due_soon:' || r.id || ':' || r.due_date);
    elsif r.due_date < r.today then
      v_total := v_total + private.notify(r.organization_id, array[r.assigned_to], 'task_overdue',
        'Overdue: ' || r.title, r.project_name || ' · was due ' || to_char(r.due_date, 'DD Mon YYYY'),
        '/projects/' || r.project_id || '/tasks/' || r.id,
        r.project_id, null, 'task', r.id, 'overdue:' || r.id || ':' || r.due_date);
    end if;
  end loop;

  for r in
    select m.*, p.project_name
    from public.project_milestones m
    join public.projects p on p.id = m.project_id and p.archived_at is null
    join public.organizations o on o.id = m.organization_id
    where m.status in ('pending', 'in_progress')
      and m.due_date between (now() at time zone o.timezone)::date and (now() at time zone o.timezone)::date + 2
  loop
    v_total := v_total + private.notify(r.organization_id,
      array(select pm.user_id from public.project_members pm where pm.project_id = r.project_id and pm.role = 'project_manager'),
      'milestone_due_soon', 'Milestone due ' || to_char(r.due_date, 'DD Mon') || ': ' || r.title, r.project_name,
      '/projects/' || r.project_id || '/milestones', r.project_id, null, 'milestone', r.id,
      'milestone_due:' || r.id || ':' || r.due_date);
  end loop;

  return v_total;
end;
$$;

-- ---------------------------------------------------------------------------
-- Delivery queue RPCs (service role only).
-- ---------------------------------------------------------------------------
create or replace function public.claim_notification_deliveries(p_limit integer default 50)
returns table (
  delivery_id uuid, channel public.notification_channel, attempts integer,
  notification_type text, title text, body text, link text,
  recipient_name text, recipient_email text, recipient_phone text, organization_name text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  with claimed as (
    update public.notification_deliveries d
    set status = 'processing', locked_at = now(), attempts = d.attempts + 1
    where d.id in (
      select q.id from public.notification_deliveries q
      where (q.status = 'pending' and q.next_attempt_at <= now())
         or (q.status = 'processing' and q.locked_at < now() - interval '10 minutes') -- crashed worker
      order by q.next_attempt_at
      limit greatest(1, least(p_limit, 500))
      for update skip locked
    )
    returning d.*
  )
  select c.id, c.channel, c.attempts, n.type::text, n.title::text, n.body, n.link,
         coalesce(nullif(pr.full_name, ''), pr.email)::text, pr.email::text, pr.phone_e164::text, o.name::text
  from claimed c
  join public.notifications n on n.id = c.notification_id
  join public.profiles pr on pr.id = c.user_id
  join public.organizations o on o.id = c.organization_id;
end;
$$;

create or replace function public.complete_notification_delivery(
  p_delivery_id uuid,
  p_status public.delivery_status,
  p_error text default null,
  p_provider_message_id text default null,
  p_retry boolean default true   -- false for permanent rejections (invalid number, unsubscribed…)
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempts integer;
begin
  select attempts into v_attempts from public.notification_deliveries where id = p_delivery_id for update;
  if p_status = 'failed' and p_retry and v_attempts < 5 then
    -- Retry with exponential backoff: 2, 4, 8, 16 minutes.
    update public.notification_deliveries
    set status = 'pending', locked_at = null, last_error = left(p_error, 1000),
        next_attempt_at = now() + make_interval(mins => power(2, v_attempts)::int)
    where id = p_delivery_id;
  else
    update public.notification_deliveries
    set status = p_status, locked_at = null, last_error = left(p_error, 1000),
        provider_message_id = coalesce(p_provider_message_id, provider_message_id),
        sent_at = case when p_status = 'sent' then now() else sent_at end
    where id = p_delivery_id;
  end if;
end;
$$;

-- Record an integration failure and alert the organization's admins once a day.
create or replace function public.record_integration_error(p_integration_id uuid, p_error text, p_status public.connection_status default 'error')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_int public.integrations;
begin
  update public.integrations
  set connection_status = p_status, last_error = left(p_error, 1000)
  where id = p_integration_id
  returning * into v_int;
  if not found then return; end if;

  perform private.notify(v_int.organization_id,
    array(select m.user_id from public.organization_members m
          where m.organization_id = v_int.organization_id and m.status = 'active' and m.role in ('owner', 'admin')),
    'integration_error', v_int.display_name || ' needs attention', left(p_error, 280), '/settings',
    null, null, 'integration', v_int.id, 'integration_error:' || v_int.id || ':' || current_date);
end;
$$;

revoke all on function public.claim_notification_deliveries(integer) from public, anon, authenticated;
revoke all on function public.complete_notification_delivery(uuid, public.delivery_status, text, text, boolean) from public, anon, authenticated;
revoke all on function public.record_integration_error(uuid, text, public.connection_status) from public, anon, authenticated;
grant execute on function public.claim_notification_deliveries(integer) to service_role;
grant execute on function public.complete_notification_delivery(uuid, public.delivery_status, text, text, boolean) to service_role;
grant execute on function public.record_integration_error(uuid, text, public.connection_status) to service_role;
revoke all on function private.generate_scheduled_notifications() from public, authenticated;
revoke all on function private.notify(uuid, uuid[], text, text, text, text, uuid, uuid, text, uuid, text) from public, authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.notifications enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.notification_deliveries enable row level security;

create policy "read own notifications" on public.notifications
  for select to authenticated using (user_id = auth.uid());
create policy "mark own notifications read" on public.notifications
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "read own preferences" on public.notification_preferences
  for select to authenticated using (user_id = auth.uid());
create policy "create own preferences" on public.notification_preferences
  for insert to authenticated with check (user_id = auth.uid());
create policy "update own preferences" on public.notification_preferences
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.notifications, public.notification_preferences, public.notification_deliveries from anon;
revoke insert, delete, update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;
revoke delete on public.notification_preferences from authenticated;
revoke all on public.notification_deliveries from authenticated;

-- Live unread badge via Supabase Realtime (publication exists on Supabase only).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
