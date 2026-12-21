-- pgTAP: notifications fan-out & delivery queue, task reviews, ads ingestion, reports.
begin;
select plan(52);

-- ---------------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@n.test',  '{"full_name":"Olivia Owner"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'priya@n.test',  '{"full_name":"Priya Shah"}'),
  ('00000000-0000-0000-0000-0000000000a3', 'sam@n.test',    '{"full_name":"Sam Lee"}'),
  ('00000000-0000-0000-0000-0000000000a4', 'viewer@n.test', '{"full_name":"Vic Viewer"}'),
  ('00000000-0000-0000-0000-0000000000a5', 'xavier@n.test', '{"full_name":"Xavier Out"}');

create temp table ids (k text primary key, v uuid);
grant select on ids to authenticated, service_role;
insert into ids values ('org', public.bootstrap_organization('00000000-0000-0000-0000-0000000000a1', 'Notify Agency', 'notify-agency'));

insert into public.organization_members (organization_id, user_id, role, status, joined_at)
select (select v from ids where k = 'org'), u, 'member', 'active', now()
from unnest(array['00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a3',
                  '00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000a5']::uuid[]) u;

insert into public.clients (id, organization_id, client_name)
values ('10000000-0000-0000-0000-0000000000c1', (select v from ids where k = 'org'), 'Client');
insert into public.projects (id, organization_id, client_id, project_name, project_manager_id)
values ('20000000-0000-0000-0000-0000000000b1', (select v from ids where k = 'org'), '10000000-0000-0000-0000-0000000000c1',
        'Launch', '00000000-0000-0000-0000-0000000000a2');
insert into public.project_members (project_id, user_id, role) values
  ('20000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a3', 'specialist'),
  ('20000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a4', 'viewer');

select is((select title::text from public.notifications where user_id = '00000000-0000-0000-0000-0000000000a3'),
  'You were added to Launch', 'changes made by the system are worded without an actor');
delete from public.notifications;  -- start the scenarios from a clean inbox

-- ---------------------------------------------------------------------------
-- Assignment notifications + delivery queue
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3"}', true);
set local role authenticated;
insert into public.tasks (id, organization_id, project_id, title, assigned_to)
values ('50000000-0000-0000-0000-0000000000d0', (select v from ids where k = 'org'), '20000000-0000-0000-0000-0000000000b1',
        'Self-assigned', '00000000-0000-0000-0000-0000000000a3');
reset role;
select is((select count(*)::int from public.notifications), 0, 'people are not notified about their own actions');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2"}', true);
set local role authenticated;
insert into public.tasks (id, organization_id, project_id, title, assigned_to, reviewer_id)
values ('50000000-0000-0000-0000-0000000000d1', (select v from ids where k = 'org'), '20000000-0000-0000-0000-0000000000b1',
        'Build landing page', '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a2');
reset role;

select results_eq($$ select type::text, title::text, link from public.notifications where user_id = '00000000-0000-0000-0000-0000000000a3' $$,
  $$ values ('task_assigned', 'Priya Shah assigned you: Build landing page', '/projects/20000000-0000-0000-0000-0000000000b1/tasks/50000000-0000-0000-0000-0000000000d1') $$,
  'assigning a task notifies the assignee with a link');
select results_eq($$ select channel::text, status::text from public.notification_deliveries
                     where user_id = '00000000-0000-0000-0000-0000000000a3' $$,
  $$ values ('email', 'pending') $$, 'an email is queued by default; WhatsApp is not used without opt-in');

update public.profiles set phone_e164 = '+919800000001', whatsapp_opt_in_at = now()
  where id in ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a3');

-- ---------------------------------------------------------------------------
-- Review requested, mentions, blocked
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3"}', true);
set local role authenticated;
update public.tasks set status = 'internal_review' where id = '50000000-0000-0000-0000-0000000000d1';
insert into public.task_comments (task_id, user_id, comment)
values ('50000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000a3',
        'Ready for you @priya. FYI @xavier and @vic-viewer, mail me at sam@n.test');
reset role;

select ok(exists(select 1 from public.notifications where user_id = '00000000-0000-0000-0000-0000000000a2' and type = 'review_requested'),
  'moving a task to review notifies the reviewer');
select ok(exists(select 1 from public.notifications where user_id = '00000000-0000-0000-0000-0000000000a2' and type = 'mention'),
  '@email-local-part mentions resolve');
select ok(exists(select 1 from public.notifications where user_id = '00000000-0000-0000-0000-0000000000a4' and type = 'mention'),
  '@hyphenated-full-name mentions resolve');
select ok(not exists(select 1 from public.notifications where user_id = '00000000-0000-0000-0000-0000000000a5'),
  'people without project access are never notified, even when mentioned');
select ok(not exists(select 1 from public.notifications where user_id = '00000000-0000-0000-0000-0000000000a2' and type = 'task_comment'),
  'a mentioned user gets one mention, not an extra comment notification');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3"}', true);
set local role authenticated;
update public.tasks set status = 'blocked' where id = '50000000-0000-0000-0000-0000000000d0';
reset role;
select ok(exists(select 1 from public.notifications where user_id = '00000000-0000-0000-0000-0000000000a2' and type = 'task_blocked'),
  'blocked tasks alert the project manager');

-- ---------------------------------------------------------------------------
-- Reviews
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a4"}', true);
set local role authenticated;
select throws_ok($$ select public.submit_task_review('50000000-0000-0000-0000-0000000000d1', 'approved') $$,
  '42501', 'only the reviewer or a project manager can review this task', 'viewers cannot review tasks');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2"}', true);
set local role authenticated;
select throws_ok($$ select public.submit_task_review('50000000-0000-0000-0000-0000000000d1', 'changes_requested', '  ') $$,
  '23514', 'feedback is required when requesting changes or rejecting', 'requesting changes needs feedback');
select lives_ok($$ select public.submit_task_review('50000000-0000-0000-0000-0000000000d1', 'changes_requested', 'Fix the hero copy') $$,
  'the reviewer can request changes');
reset role;
select is((select status::text from public.tasks where id = '50000000-0000-0000-0000-0000000000d1'), 'in_progress',
  'requesting changes sends the task back to in progress');
select results_eq($$ select title::text, body from public.notifications
                     where user_id = '00000000-0000-0000-0000-0000000000a3' and type = 'review_completed' $$,
  $$ values ('Priya Shah requested changes on Build landing page', 'Fix the hero copy') $$,
  'the assignee is told about the review outcome with the feedback');
select ok(exists(select 1 from public.activity_events where action = 'review.changes_requested' and metadata ->> 'title' = 'Build landing page'),
  'reviews are recorded in the activity log with the task title');
select ok(exists(select 1 from public.notification_deliveries d join public.notifications n on n.id = d.notification_id
                 where n.user_id = '00000000-0000-0000-0000-0000000000a2' and n.type = 'review_requested' and d.channel = 'whatsapp'),
  'after opting in, urgent notifications are also queued for WhatsApp');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2"}', true);
set local role authenticated;
select lives_ok($$ select public.submit_task_review('50000000-0000-0000-0000-0000000000d1', 'approved', null, true) $$,
  'the reviewer can approve and send for client approval');
reset role;
select is((select status::text from public.tasks where id = '50000000-0000-0000-0000-0000000000d1'), 'awaiting_approval',
  'approval can route the task to client approval');

-- ---------------------------------------------------------------------------
-- Preferences, privacy of notifications
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3"}', true);
set local role authenticated;
insert into public.notification_preferences (user_id, type, in_app, email, whatsapp)
values ('00000000-0000-0000-0000-0000000000a3', 'task_assigned', false, false, false);
select throws_ok($$ insert into public.notification_preferences (user_id, type) values ('00000000-0000-0000-0000-0000000000a2', 'mention') $$,
  '42501', null, 'users cannot change other people''s preferences');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2"}', true);
set local role authenticated;
insert into public.tasks (id, organization_id, project_id, title, assigned_to)
values ('50000000-0000-0000-0000-0000000000d2', (select v from ids where k = 'org'), '20000000-0000-0000-0000-0000000000b1',
        'Quiet task', '00000000-0000-0000-0000-0000000000a3');
reset role;
select isnt((select read_at from public.notifications where entity_id = '50000000-0000-0000-0000-0000000000d2'), null,
  'with in-app turned off, the notification is stored already read');
select is((select count(*)::int from public.notification_deliveries d join public.notifications n on n.id = d.notification_id
           where n.entity_id = '50000000-0000-0000-0000-0000000000d2'), 0, 'and no email or WhatsApp is queued');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3"}', true);
set local role authenticated;
select ok((select count(*) from public.notifications) > 0 and
          (select bool_and(user_id = '00000000-0000-0000-0000-0000000000a3') from public.notifications),
  'users only see their own notifications');
select lives_ok($$ update public.notifications set read_at = now() where read_at is null $$, 'users can mark notifications read');
select throws_ok($$ update public.notifications set title = 'spoofed' $$, '42501', null, 'users cannot rewrite notifications');
select throws_ok($$ select * from public.claim_notification_deliveries(10) $$, '42501', null, 'users cannot drain the delivery queue');
select throws_ok($$ select * from public.notification_deliveries $$, '42501', null, 'users cannot read the delivery queue');
reset role;

-- ---------------------------------------------------------------------------
-- Delivery queue
-- ---------------------------------------------------------------------------
set local role service_role;
create temp table claimed as select * from public.claim_notification_deliveries(100);
select ok((select count(*) from claimed) > 0, 'the worker claims pending deliveries');
select is((select count(*)::int from public.claim_notification_deliveries(100)), 0, 'claimed deliveries are not handed out twice');
select ok((select bool_and(recipient_email is not null and title is not null) from claimed), 'claims include everything needed to send');
select public.complete_notification_delivery((select delivery_id from claimed order by delivery_id limit 1), 'failed', 'SMTP timeout');
select public.complete_notification_delivery((select delivery_id from claimed order by delivery_id offset 1 limit 1), 'sent', null, 'msg_123');
reset role;
select results_eq($$ select status::text, attempts, last_error from public.notification_deliveries
                     where id = (select delivery_id from claimed order by delivery_id limit 1) $$,
  $$ values ('pending', 1, 'SMTP timeout') $$, 'failed deliveries are retried with backoff');
select ok((select next_attempt_at > now() from public.notification_deliveries where id = (select delivery_id from claimed order by delivery_id limit 1)),
  'retries wait before the next attempt');
select results_eq($$ select status::text, provider_message_id from public.notification_deliveries
                     where id = (select delivery_id from claimed order by delivery_id offset 1 limit 1) $$,
  $$ values ('sent', 'msg_123') $$, 'sent deliveries record the provider message id');

-- ---------------------------------------------------------------------------
-- Scheduled reminders and project membership
-- ---------------------------------------------------------------------------
delete from public.notification_preferences;
insert into public.tasks (organization_id, project_id, title, assigned_to, due_date) values
  ((select v from ids where k = 'org'), '20000000-0000-0000-0000-0000000000b1', 'Due tomorrow', '00000000-0000-0000-0000-0000000000a3', current_date + 1),
  ((select v from ids where k = 'org'), '20000000-0000-0000-0000-0000000000b1', 'Late one', '00000000-0000-0000-0000-0000000000a3', current_date - 2);
insert into public.project_milestones (organization_id, project_id, title, due_date)
values ((select v from ids where k = 'org'), '20000000-0000-0000-0000-0000000000b1', 'Go live', current_date + 1);
select is(private.generate_scheduled_notifications(), 3, 'reminders are generated for due-soon, overdue and milestones');
select is(private.generate_scheduled_notifications(), 0, 'reminders are not repeated');
select ok(exists(select 1 from public.notifications where type = 'milestone_due_soon' and user_id = '00000000-0000-0000-0000-0000000000a2'),
  'project managers are reminded about upcoming milestones');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2"}', true);
set local role authenticated;
insert into public.project_members (project_id, user_id, role)
values ('20000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a5', 'contributor');
reset role;
select results_eq($$ select type::text, title::text from public.notifications where user_id = '00000000-0000-0000-0000-0000000000a5' $$,
  $$ values ('added_to_project', 'Priya Shah added you to Launch') $$, 'people are told when they are added to a project');

-- ---------------------------------------------------------------------------
-- Ads ingestion
-- ---------------------------------------------------------------------------
insert into public.integrations (id, organization_id, provider, display_name, connection_status)
values ('30000000-0000-0000-0000-0000000000e1', (select v from ids where k = 'org'), 'meta_ads', 'Meta Business', 'connected');
insert into public.ad_accounts (id, organization_id, integration_id, provider, external_account_id, account_name, currency)
values ('40000000-0000-0000-0000-0000000000f1', (select v from ids where k = 'org'), '30000000-0000-0000-0000-0000000000e1',
        'meta_ads', 'act_1', 'Main', 'INR');
insert into public.project_ad_accounts (project_id, ad_account_id)
values ('20000000-0000-0000-0000-0000000000b1', '40000000-0000-0000-0000-0000000000f1');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true);
set local role authenticated;
select throws_ok($$ select public.ingest_daily_metrics('40000000-0000-0000-0000-0000000000f1', '[]') $$, '42501', null,
  'users cannot write ads data');
reset role;

set local role service_role;
select is(public.ingest_ad_objects('40000000-0000-0000-0000-0000000000f1', $$[
  {"type":"ad_set","external_id":"as1","name":"Lookalikes","parent_type":"campaign","parent_external_id":"c1"},
  {"type":"campaign","external_id":"c1","name":"Diwali sale","status":"ACTIVE","objective":"OUTCOME_SALES"}
]$$), 2, 'ad objects are upserted');
select is(public.ingest_daily_metrics('40000000-0000-0000-0000-0000000000f1', $$[
  {"date":"2026-12-01","level":"account","impressions":1000,"clicks":40,"spend":500.5,"conversions":4,"conversion_value":2000},
  {"date":"2026-12-01","level":"campaign","external_id":"c1","impressions":1000,"clicks":40,"spend":500.5,"conversions":4,"conversion_value":2000},
  {"date":"2026-12-01","level":"campaign","external_id":"unknown","impressions":5}
]$$), 2, 'metrics are stored; rows for unsynced objects are skipped');
select is(public.ingest_daily_metrics('40000000-0000-0000-0000-0000000000f1', $$[
  {"date":"2026-12-01","level":"account","impressions":1200,"clicks":50,"spend":600,"conversions":5,"conversion_value":2500}
]$$), 1, 're-syncing a day updates it');
reset role;
select is((select parent_id from public.ad_objects where external_object_id = 'as1'),
          (select id from public.ad_objects where external_object_id = 'c1'), 'the native hierarchy is linked');
select results_eq($$ select count(*)::int, sum(spend) from public.daily_ad_metrics where entity_level = 'account' $$,
  $$ values (1, 600::numeric) $$, 'late conversions overwrite instead of duplicating the day');
select isnt((select last_synced_at from public.ad_accounts where id = '40000000-0000-0000-0000-0000000000f1'), null,
  'the account records when it was last synced');

-- ---------------------------------------------------------------------------
-- Reports respect permissions
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true);
set local role authenticated;
select results_eq($$ select tasks_total::int, tasks_overdue::int, ad_spend, ads_visible
                     from public.report_project_summary(date '2026-11-01', date '2026-12-31') $$,
  $$ values (5, 1, 600::numeric, true) $$, 'agency staff see task and ad totals in the project report');
select is((select count(*)::int from public.report_ads_daily('20000000-0000-0000-0000-0000000000b1', date '2026-11-25', date '2026-12-01')), 7,
  'the daily ads series has one row per day, including empty days');
select is((select campaign_name from public.report_ads_campaigns('20000000-0000-0000-0000-0000000000b1', date '2026-12-01', date '2026-12-01')),
  'Diwali sale', 'campaign breakdown is available');
select is((select tasks_open::int from public.report_team_summary((select v from ids where k = 'org'), date '2026-11-01', date '2026-12-31')
           where full_name = 'Sam Lee'), 5, 'the team report counts open work per person');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3"}', true);
set local role authenticated;
select results_eq($$ select ad_spend, ads_visible from public.report_project_summary(date '2026-11-01', date '2026-12-31') $$,
  $$ values (0::numeric, false) $$, 'members without ads access see no ad spend in reports');
select is(public.can_export_project_ads('20000000-0000-0000-0000-0000000000b1'), false, 'members cannot export ads by default');
reset role;

-- ---------------------------------------------------------------------------
-- Integration errors alert admins
-- ---------------------------------------------------------------------------
set local role service_role;
select public.record_integration_error('30000000-0000-0000-0000-0000000000e1', 'Token expired', 'needs_reauthorization');
select public.record_integration_error('30000000-0000-0000-0000-0000000000e1', 'Token expired', 'needs_reauthorization');
reset role;
select is((select count(*)::int from public.notifications where type = 'integration_error'), 1,
  'admins are alerted once a day per failing integration');
select is((select connection_status::text from public.integrations where id = '30000000-0000-0000-0000-0000000000e1'),
  'needs_reauthorization', 'the integration status is updated');

select * from finish();
rollback;
