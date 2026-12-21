-- =============================================================================
-- Task review workflow, ad-sync ingestion RPCs + run history, reporting
-- functions, storage limits and Supabase Cron schedules.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Task reviews
--   approved           -> task completed, or awaiting_approval (client sign-off)
--   changes_requested  -> task back to in_progress
--   rejected           -> task back to todo
-- Only the task's reviewer or a project manager / agency staff may review.
-- ---------------------------------------------------------------------------
create or replace function public.submit_task_review(
  p_task_id uuid,
  p_decision public.review_status,
  p_feedback text default null,
  p_send_for_approval boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task public.tasks;
  v_review uuid;
  v_next public.task_status;
begin
  select * into v_task from public.tasks where id = p_task_id for update;
  if not found or private.user_project_access(auth.uid(), v_task.project_id) is null then
    raise exception 'task not found' using errcode = '42501';
  end if;
  if v_task.reviewer_id is distinct from auth.uid() and not private.can_manage_project(v_task.project_id) then
    raise exception 'only the reviewer or a project manager can review this task' using errcode = '42501';
  end if;
  if p_decision = 'pending' then
    raise exception 'choose approve, request changes or reject' using errcode = '22023';
  end if;
  if p_decision <> 'approved' and nullif(trim(coalesce(p_feedback, '')), '') is null then
    raise exception 'feedback is required when requesting changes or rejecting' using errcode = '23514';
  end if;

  insert into public.task_reviews (task_id, reviewer_id, status, feedback)
  values (p_task_id, auth.uid(), p_decision, nullif(trim(p_feedback), ''))
  returning id into v_review;

  v_next := case p_decision
    when 'approved' then case when p_send_for_approval then 'awaiting_approval' else 'completed' end
    when 'changes_requested' then 'in_progress'
    else 'todo'
  end::public.task_status;
  update public.tasks set status = v_next where id = p_task_id;

  return v_review;
end;
$$;
revoke all on function public.submit_task_review(uuid, public.review_status, text, boolean) from public, anon;
grant execute on function public.submit_task_review(uuid, public.review_status, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Ads export permission check for the CSV export route.
-- ---------------------------------------------------------------------------
create or replace function public.can_export_project_ads(p_project_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$ select private.can_export_project_ads(p_project_id) $$;
revoke all on function public.can_export_project_ads(uuid) from public, anon;
grant execute on function public.can_export_project_ads(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Sync run history (visible to agency staff; written by the service role).
-- ---------------------------------------------------------------------------
create table public.ad_sync_runs (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null,
  integration_id   uuid not null,
  trigger          varchar(16) not null check (trigger in ('cron', 'manual', 'connect')),
  status           varchar(16) not null default 'running' check (status in ('running', 'succeeded', 'partial', 'failed')),
  accounts_synced  integer not null default 0,
  rows_upserted    integer not null default 0,
  error            text,
  triggered_by     uuid references public.profiles (id) on delete set null,
  started_at       timestamptz not null default now(),
  finished_at      timestamptz,
  foreign key (integration_id, organization_id) references public.integrations (id, organization_id) on delete cascade
);
create index ad_sync_runs_integration_idx on public.ad_sync_runs (integration_id, started_at desc);
alter table public.ad_sync_runs enable row level security;
create policy "agency staff read sync runs" on public.ad_sync_runs
  for select to authenticated using (private.has_agency_access(organization_id));
revoke all on public.ad_sync_runs from anon;
revoke insert, update, delete, truncate on public.ad_sync_runs from authenticated;

-- ---------------------------------------------------------------------------
-- Ingestion RPCs (service role only). Provider-neutral JSON in, upserts out.
--
-- ingest_ad_objects(account, [{type, external_id, name, status, objective,
--                              parent_type, parent_external_id, metadata}])
-- ingest_daily_metrics(account, [{date, level, external_id, impressions, reach,
--                                 clicks, spend, conversions, conversion_value,
--                                 currency, raw}])   -- external_id null for level 'account'
-- ---------------------------------------------------------------------------
create or replace function public.ingest_ad_objects(p_ad_account_id uuid, p_objects jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
  v_count integer;
begin
  select organization_id into v_org from public.ad_accounts where id = p_ad_account_id;
  if v_org is null then
    raise exception 'ad account % not found', p_ad_account_id;
  end if;

  insert into public.ad_objects (organization_id, ad_account_id, object_type, external_object_id, name, status, objective, metadata, last_synced_at)
  select v_org, p_ad_account_id, o.type, o.external_id, left(o.name, 500), o.status, o.objective, coalesce(o.metadata, '{}'), now()
  from jsonb_to_recordset(p_objects) as o(type text, external_id text, name text, status text, objective text, metadata jsonb)
  on conflict (ad_account_id, object_type, external_object_id) do update
    set name = excluded.name, status = excluded.status, objective = excluded.objective,
        metadata = excluded.metadata, last_synced_at = excluded.last_synced_at;
  get diagnostics v_count = row_count;

  -- Link parents in a second pass so input order doesn't matter.
  update public.ad_objects child
  set parent_id = parent.id
  from jsonb_to_recordset(p_objects) as o(type text, external_id text, parent_type text, parent_external_id text)
  join public.ad_objects parent
    on parent.ad_account_id = p_ad_account_id
   and parent.object_type = o.parent_type
   and parent.external_object_id = o.parent_external_id
  where child.ad_account_id = p_ad_account_id
    and child.object_type = o.type
    and child.external_object_id = o.external_id
    and child.parent_id is distinct from parent.id;

  return v_count;
end;
$$;

create or replace function public.ingest_daily_metrics(p_ad_account_id uuid, p_rows jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
  v_count integer;
begin
  select organization_id into v_org from public.ad_accounts where id = p_ad_account_id;
  if v_org is null then
    raise exception 'ad account % not found', p_ad_account_id;
  end if;

  insert into public.daily_ad_metrics as m
    (organization_id, ad_account_id, ad_object_id, metric_date, entity_level, impressions, reach, clicks,
     spend, conversions, conversion_value, currency, raw_metrics, synced_at)
  select v_org, p_ad_account_id,
         case when r.level = 'account' then null else obj.id end,
         r.date, r.level,
         coalesce(r.impressions, 0), r.reach, coalesce(r.clicks, 0),
         coalesce(r.spend, 0), coalesce(r.conversions, 0), coalesce(r.conversion_value, 0),
         r.currency, coalesce(r.raw, '{}'), now()
  from jsonb_to_recordset(p_rows) as r(
    date date, level text, external_id text, impressions bigint, reach bigint, clicks bigint,
    spend numeric, conversions numeric, conversion_value numeric, currency text, raw jsonb)
  left join public.ad_objects obj
    on obj.ad_account_id = p_ad_account_id and obj.object_type = r.level and obj.external_object_id = r.external_id
  where r.level = 'account' or obj.id is not null   -- skip rows whose object wasn't synced
  on conflict (ad_account_id, ad_object_id, metric_date, entity_level) do update
    set impressions = excluded.impressions, reach = excluded.reach, clicks = excluded.clicks,
        spend = excluded.spend, conversions = excluded.conversions, conversion_value = excluded.conversion_value,
        currency = excluded.currency, raw_metrics = excluded.raw_metrics, synced_at = excluded.synced_at;
  get diagnostics v_count = row_count;

  update public.ad_accounts set last_synced_at = now() where id = p_ad_account_id;
  return v_count;
end;
$$;

revoke all on function public.ingest_ad_objects(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.ingest_daily_metrics(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.ingest_ad_objects(uuid, jsonb) to service_role;
grant execute on function public.ingest_daily_metrics(uuid, jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- Reports. SECURITY INVOKER: every number is computed over rows the caller
-- can see through RLS, so the same function serves admins and members.
-- Ad totals are summed in each account's own currency; agencies with mixed
-- currencies should read the per-account Ads manager instead.
-- ---------------------------------------------------------------------------
create or replace function public.report_project_summary(p_from date, p_to date)
returns table (
  project_id uuid, project_name text, client_name text, status public.project_status,
  priority public.priority_level, deadline date, manager_name text,
  tasks_total bigint, tasks_open bigint, tasks_overdue bigint, tasks_blocked bigint,
  tasks_completed_in_period bigint, minutes_logged_in_period bigint,
  ad_spend numeric, ad_clicks bigint, ad_conversions numeric, ad_conversion_value numeric, ads_visible boolean
)
language sql stable security invoker
set search_path = ''
as $$
  select p.id, p.project_name::text, c.client_name::text, p.status, p.priority, p.deadline,
         coalesce(nullif(pm.full_name, ''), pm.email)::text,
         count(t.id),
         count(t.id) filter (where t.status not in ('completed', 'cancelled')),
         count(t.id) filter (where t.status not in ('completed', 'cancelled')
                             and t.due_date < (now() at time zone o.timezone)::date),
         count(t.id) filter (where t.status = 'blocked'),
         count(t.id) filter (where t.completed_at >= p_from and t.completed_at < p_to + 1),
         coalesce((select sum(w.time_spent_minutes) from public.work_logs w
                   where w.project_id = p.id and w.work_date between p_from and p_to), 0)::bigint,
         ads.spend, ads.clicks, ads.conversions, ads.conversion_value,
         private.can_view_project_ads(p.id)
  from public.projects p
  join public.organizations o on o.id = p.organization_id
  left join public.clients c on c.id = p.client_id
  left join public.profiles pm on pm.id = p.project_manager_id
  left join public.tasks t on t.project_id = p.id
  left join lateral (
    select coalesce(sum(m.spend), 0) as spend, coalesce(sum(m.clicks), 0)::bigint as clicks,
           coalesce(sum(m.conversions), 0) as conversions, coalesce(sum(m.conversion_value), 0) as conversion_value
    from public.project_ad_accounts paa
    join public.daily_ad_metrics m on m.ad_account_id = paa.ad_account_id
    where paa.project_id = p.id and m.entity_level = 'account' and m.metric_date between p_from and p_to
  ) ads on true
  where p.archived_at is null
  group by p.id, c.client_name, pm.full_name, pm.email, o.timezone, ads.spend, ads.clicks, ads.conversions, ads.conversion_value
  order by p.project_name
$$;

create or replace function public.report_team_summary(p_organization_id uuid, p_from date, p_to date)
returns table (
  user_id uuid, full_name text, job_title text, role public.org_role,
  tasks_open bigint, tasks_overdue bigint, tasks_completed_in_period bigint,
  minutes_logged_in_period bigint, projects bigint
)
language sql stable security invoker
set search_path = ''
as $$
  select m.user_id, coalesce(nullif(pr.full_name, ''), pr.email)::text, pr.job_title::text, m.role,
         (select count(*) from public.tasks t where t.assigned_to = m.user_id and t.organization_id = p_organization_id
            and t.status not in ('completed', 'cancelled')),
         (select count(*) from public.tasks t join public.organizations o on o.id = t.organization_id
            where t.assigned_to = m.user_id and t.organization_id = p_organization_id
              and t.status not in ('completed', 'cancelled') and t.due_date < (now() at time zone o.timezone)::date),
         (select count(*) from public.tasks t where t.assigned_to = m.user_id and t.organization_id = p_organization_id
            and t.completed_at >= p_from and t.completed_at < p_to + 1),
         coalesce((select sum(w.time_spent_minutes) from public.work_logs w
            where w.user_id = m.user_id and w.organization_id = p_organization_id and w.work_date between p_from and p_to), 0)::bigint,
         (select count(*) from public.project_members pmb join public.projects p on p.id = pmb.project_id
            where pmb.user_id = m.user_id and p.organization_id = p_organization_id and p.status in ('planning', 'active', 'on_hold'))
  from public.organization_members m
  join public.profiles pr on pr.id = m.user_id
  where m.organization_id = p_organization_id and m.status = 'active'
  order by 2
$$;

create or replace function public.report_ads_daily(p_project_id uuid, p_from date, p_to date)
returns table (metric_date date, spend numeric, impressions bigint, clicks bigint, conversions numeric, conversion_value numeric)
language sql stable security invoker
set search_path = ''
as $$
  select d::date,
         coalesce(sum(m.spend), 0), coalesce(sum(m.impressions), 0)::bigint, coalesce(sum(m.clicks), 0)::bigint,
         coalesce(sum(m.conversions), 0), coalesce(sum(m.conversion_value), 0)
  from generate_series(p_from, p_to, interval '1 day') d
  left join public.project_ad_accounts paa on paa.project_id = p_project_id
  left join public.daily_ad_metrics m
    on m.ad_account_id = paa.ad_account_id and m.entity_level = 'account' and m.metric_date = d::date
  group by d
  order by d
$$;

-- Campaign-level breakdown for a project's mapped accounts.
create or replace function public.report_ads_campaigns(p_project_id uuid, p_from date, p_to date)
returns table (
  ad_account_id uuid, campaign_id uuid, campaign_name text, campaign_status text,
  spend numeric, impressions bigint, clicks bigint, conversions numeric, conversion_value numeric
)
language sql stable security invoker
set search_path = ''
as $$
  select o.ad_account_id, o.id, o.name::text, o.status::text,
         coalesce(sum(m.spend), 0), coalesce(sum(m.impressions), 0)::bigint, coalesce(sum(m.clicks), 0)::bigint,
         coalesce(sum(m.conversions), 0), coalesce(sum(m.conversion_value), 0)
  from public.project_ad_accounts paa
  join public.ad_objects o on o.ad_account_id = paa.ad_account_id and o.object_type = 'campaign'
  left join public.daily_ad_metrics m on m.ad_object_id = o.id and m.metric_date between p_from and p_to
  where paa.project_id = p_project_id
  group by o.id
  having coalesce(sum(m.impressions), 0) > 0 or o.status in ('ENABLED', 'ACTIVE')
  order by 5 desc
$$;

revoke all on function public.report_project_summary(date, date) from public, anon;
revoke all on function public.report_team_summary(uuid, date, date) from public, anon;
revoke all on function public.report_ads_daily(uuid, date, date) from public, anon;
revoke all on function public.report_ads_campaigns(uuid, date, date) from public, anon;
grant execute on function public.report_project_summary(date, date) to authenticated;
grant execute on function public.report_team_summary(uuid, date, date) to authenticated;
grant execute on function public.report_ads_daily(uuid, date, date) to authenticated;
grant execute on function public.report_ads_campaigns(uuid, date, date) to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: 50 MB per file in the project-files bucket.
-- ---------------------------------------------------------------------------
update storage.buckets set file_size_limit = 52428800 where id = 'project-files';

-- ---------------------------------------------------------------------------
-- Supabase Cron: hourly reminders run inside the database. HTTP jobs
-- (notification delivery, ads sync) are scheduled once per environment with
-- supabase/setup/schedule_http_jobs.sql because they need the app URL.
-- ---------------------------------------------------------------------------
do $$
begin
  begin
    create extension if not exists pg_cron;
  exception when others then
    raise notice 'pg_cron not available here; schedule private.generate_scheduled_notifications() manually';
  end;
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('crm-reminders', '7 * * * *', 'select private.generate_scheduled_notifications()');
  end if;
end $$;
