-- pgTAP: project-scoped access, roles, ads permissions, secrets.
-- Run with `supabase test db` or `bash scripts/local-db/test.sh`.
begin;
select plan(53);

-- ---------------------------------------------------------------------------
-- Fixtures (as the migration owner, bypassing RLS)
-- ---------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'owner@a.test'),
  ('00000000-0000-0000-0000-00000000000b', 'admin@a.test'),
  ('00000000-0000-0000-0000-00000000000c', 'ops@a.test'),
  ('00000000-0000-0000-0000-00000000000d', 'pm@a.test'),
  ('00000000-0000-0000-0000-00000000000e', 'specialist@a.test'),
  ('00000000-0000-0000-0000-00000000000f', 'viewer@a.test'),
  ('00000000-0000-0000-0000-000000000010', 'suspended@a.test'),
  ('00000000-0000-0000-0000-000000000011', 'outsider@b.test'),
  ('00000000-0000-0000-0000-000000000012', 'invited@a.test'),
  ('00000000-0000-0000-0000-000000000013', 'unassigned@a.test');

select is((select count(*)::int from public.profiles), 10, 'profiles are created for new auth users');

create temp table ids (k text primary key, v uuid);
grant select on ids to authenticated, service_role, anon;
insert into ids values
  ('orgA', public.bootstrap_organization('00000000-0000-0000-0000-00000000000a', 'Agency A', 'agency-a')),
  ('orgB', public.bootstrap_organization('00000000-0000-0000-0000-000000000011', 'Agency B', 'agency-b'));

insert into public.organization_members (organization_id, user_id, role, status, joined_at)
select (select v from ids where k = 'orgA'), u, r::public.org_role, s::public.member_status, now()
from (values
  ('00000000-0000-0000-0000-00000000000b'::uuid, 'admin', 'active'),
  ('00000000-0000-0000-0000-00000000000c'::uuid, 'operations_manager', 'active'),
  ('00000000-0000-0000-0000-00000000000d'::uuid, 'member', 'active'),
  ('00000000-0000-0000-0000-00000000000e'::uuid, 'member', 'active'),
  ('00000000-0000-0000-0000-00000000000f'::uuid, 'member', 'active'),
  ('00000000-0000-0000-0000-000000000010'::uuid, 'member', 'suspended'),
  ('00000000-0000-0000-0000-000000000012'::uuid, 'member', 'invited'),
  ('00000000-0000-0000-0000-000000000013'::uuid, 'member', 'active')
) as m(u, r, s);

insert into public.clients (id, organization_id, client_name) values
  ('10000000-0000-0000-0000-000000000001', (select v from ids where k = 'orgA'), 'Client One'),
  ('10000000-0000-0000-0000-000000000002', (select v from ids where k = 'orgA'), 'Client Two'),
  ('10000000-0000-0000-0000-000000000003', (select v from ids where k = 'orgB'), 'Client B');

insert into public.projects (id, organization_id, client_id, project_name, project_manager_id) values
  ('20000000-0000-0000-0000-000000000001', (select v from ids where k = 'orgA'), '10000000-0000-0000-0000-000000000001', 'P1 Search', '00000000-0000-0000-0000-00000000000d'),
  ('20000000-0000-0000-0000-000000000002', (select v from ids where k = 'orgA'), '10000000-0000-0000-0000-000000000002', 'P2 SEO', null),
  ('20000000-0000-0000-0000-000000000003', (select v from ids where k = 'orgB'), '10000000-0000-0000-0000-000000000003', 'P3 Other agency', null);

select is(
  (select role::text from public.project_members
   where project_id = '20000000-0000-0000-0000-000000000001' and user_id = '00000000-0000-0000-0000-00000000000d'),
  'project_manager', 'project manager is auto-added as a project member');

insert into public.project_members (project_id, user_id, role) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000e', 'specialist'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000f', 'viewer');

-- Suspended user keeps a stale membership with ads enabled: must grant nothing.
update public.organization_members set status = 'active'
  where user_id = '00000000-0000-0000-0000-000000000010';
insert into public.project_members (project_id, user_id, role, can_view_ads) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000010', 'specialist', true);
update public.organization_members set status = 'suspended'
  where user_id = '00000000-0000-0000-0000-000000000010';

insert into public.integrations (id, organization_id, provider, display_name, connection_status) values
  ('30000000-0000-0000-0000-000000000001', (select v from ids where k = 'orgA'), 'google_ads', 'Agency MCC', 'connected');
insert into public.ad_accounts (id, organization_id, integration_id, provider, external_account_id, account_name) values
  ('40000000-0000-0000-0000-000000000001', (select v from ids where k = 'orgA'), '30000000-0000-0000-0000-000000000001', 'google_ads', '111-111-1111', 'Mapped account'),
  ('40000000-0000-0000-0000-000000000002', (select v from ids where k = 'orgA'), '30000000-0000-0000-0000-000000000001', 'google_ads', '222-222-2222', 'Unmapped account');
insert into public.project_ad_accounts (project_id, ad_account_id) values
  ('20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001');
insert into public.daily_ad_metrics (organization_id, ad_account_id, metric_date, entity_level, impressions, clicks, spend)
select organization_id, id, date '2026-12-01', 'account', 1000, 50, 25.5 from public.ad_accounts;

-- ---------------------------------------------------------------------------
-- Project visibility
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e"}', true);
set local role authenticated;
select results_eq('select project_name::text from public.projects order by 1',
  array['P1 Search'], 'specialist sees only the project they are a member of');
select results_eq('select client_name::text from public.clients order by 1',
  array['Client One'], 'specialist sees only clients of their projects');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c"}', true);
set local role authenticated;
select results_eq('select project_name::text from public.projects order by 1',
  array['P1 Search', 'P2 SEO'], 'operations manager sees every project in their organization only');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000011"}', true);
set local role authenticated;
select results_eq('select project_name::text from public.projects order by 1',
  array['P3 Other agency'], 'another agency sees none of agency A''s projects');
select is_empty('select 1 from public.profiles where email = ''specialist@a.test''',
  'users cannot read profiles of people outside their organizations');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000010"}', true);
set local role authenticated;
select is_empty('select 1 from public.projects', 'a suspended member sees no projects');
select is_empty('select 1 from public.ad_accounts', 'a suspended member with a stale ads grant sees no ad accounts');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000013"}', true);
set local role authenticated;
select is_empty('select 1 from public.projects', 'an org member with no project assignment sees no projects');
reset role;

set local role anon;
select throws_ok('select 1 from public.projects', '42501', null, 'anonymous visitors have no access');
reset role;

-- ---------------------------------------------------------------------------
-- Advertising access is opt-in and mapping-scoped
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e"}', true);
set local role authenticated;
select is_empty('select 1 from public.ad_accounts', 'project members do not get ads access by default');
select is_empty('select 1 from public.daily_ad_metrics', 'no metrics without ads access');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d"}', true);
set local role authenticated;
select throws_ok($$
  update public.project_members set can_view_ads = true
  where project_id = '20000000-0000-0000-0000-000000000001' and user_id = '00000000-0000-0000-0000-00000000000e'
$$, '42501', 'only agency administrators can change advertising access',
  'a project manager cannot grant advertising access');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
set local role authenticated;
select lives_ok($$
  update public.project_members set can_view_ads = true
  where project_id = '20000000-0000-0000-0000-000000000001' and user_id = '00000000-0000-0000-0000-00000000000e'
$$, 'an org admin can grant advertising access');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e"}', true);
set local role authenticated;
select results_eq('select account_name::text from public.ad_accounts',
  array['Mapped account'], 'with ads access, a member sees only accounts mapped to their project');
select results_eq('select count(*)::int from public.daily_ad_metrics', array[1],
  'and only metrics of the mapped account');
select throws_ok($$ insert into public.daily_ad_metrics (organization_id, ad_account_id, metric_date, entity_level)
  values ((select v from ids where k = 'orgA'), '40000000-0000-0000-0000-000000000001', date '2026-12-02', 'account') $$,
  '42501', null, 'users cannot write advertising metrics (read-only integration)');
select throws_ok('select secret_ref from public.integrations', '42501', null,
  'integration secret references are not readable by users');
select throws_ok($$ select public.get_integration_secret('30000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'users cannot call the secret reader');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c"}', true);
set local role authenticated;
select results_eq('select count(*)::int from public.ad_accounts', array[2],
  'agency staff see every ad account in the organization');
select results_eq('select display_name::text from public.integrations', array['Agency MCC'],
  'agency staff can see integration status');
reset role;

set local role service_role;
select lives_ok($$ select public.set_integration_secret('30000000-0000-0000-0000-000000000001', '{"refresh_token":"r1"}') $$,
  'service role can store an integration secret in Vault');
select lives_ok($$ select public.set_integration_secret('30000000-0000-0000-0000-000000000001', '{"refresh_token":"r2"}') $$,
  'service role can rotate an integration secret');
select is(public.get_integration_secret('30000000-0000-0000-0000-000000000001'), '{"refresh_token":"r2"}',
  'service role reads back the latest secret');
reset role;
select is((select count(*)::int from vault.secrets), 1, 'rotation updates the secret in place');

-- ---------------------------------------------------------------------------
-- Roles and membership
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e"}', true);
set local role authenticated;
update public.organization_members set role = 'admin' where user_id = '00000000-0000-0000-0000-00000000000e';
reset role;
select is((select role::text from public.organization_members where user_id = '00000000-0000-0000-0000-00000000000e'),
  'member', 'a member cannot change their own organization role');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
set local role authenticated;
select throws_ok($$ update public.organization_members set role = 'owner'
  where user_id = '00000000-0000-0000-0000-00000000000e' $$, '42501',
  'only an owner can grant, change or revoke the owner role', 'an admin cannot create owners');
select throws_ok($$ update public.organization_members set role = 'owner'
  where user_id = '00000000-0000-0000-0000-00000000000b' $$, '42501',
  'you cannot change your own organization membership or role', 'an admin cannot change their own role');
select lives_ok($$ update public.organization_members set role = 'operations_manager'
  where user_id = '00000000-0000-0000-0000-00000000000f' $$, 'an admin can change another member''s role');
reset role;
update public.organization_members set role = 'member' where user_id = '00000000-0000-0000-0000-00000000000f';

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000012"}', true);
set local role authenticated;
select is(public.accept_pending_invitations(), 1, 'an invited user can accept their invitation');
reset role;

-- Project managers manage their own projects only.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d"}', true);
set local role authenticated;
select lives_ok($$ insert into public.project_members (project_id, user_id, role)
  values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000013', 'contributor') $$,
  'a project manager can add members to their project');
select throws_ok($$ insert into public.project_members (project_id, user_id, role)
  values ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000013', 'contributor') $$,
  '42501', null, 'a project manager cannot add members to other projects');
select throws_ok($$ insert into public.project_members (project_id, user_id, role)
  values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000011', 'contributor') $$,
  '23514', 'user is not an active member of this organization', 'members from another agency cannot be added');
reset role;

-- ---------------------------------------------------------------------------
-- Tasks
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000f"}', true);
set local role authenticated;
select throws_ok($$ insert into public.tasks (organization_id, project_id, title)
  values ((select v from ids where k = 'orgA'), '20000000-0000-0000-0000-000000000001', 'Viewer task') $$,
  '42501', null, 'viewers cannot create tasks');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e"}', true);
set local role authenticated;
select lives_ok($$ insert into public.tasks (id, organization_id, project_id, title, assigned_to, due_date)
  values ('50000000-0000-0000-0000-000000000001', (select v from ids where k = 'orgA'),
          '20000000-0000-0000-0000-000000000001', 'Build search campaign', '00000000-0000-0000-0000-00000000000e', date '2026-12-31') $$,
  'specialists can create tasks in their project');
select throws_ok($$ update public.tasks set assigned_to = '00000000-0000-0000-0000-000000000012'
  where id = '50000000-0000-0000-0000-000000000001' $$, '23514', 'assignee does not have access to this project',
  'tasks cannot be assigned to someone without project access');
select lives_ok($$ update public.tasks set assigned_to = '00000000-0000-0000-0000-00000000000c'
  where id = '50000000-0000-0000-0000-000000000001' $$, 'tasks can be assigned to agency staff');
select lives_ok($$ update public.tasks set status = 'completed'
  where id = '50000000-0000-0000-0000-000000000001' $$, 'a contributor can complete a task');
select isnt((select completed_at from public.tasks where id = '50000000-0000-0000-0000-000000000001'), null,
  'completed_at is stamped when a task is completed');
select is_empty($$ select 1 from public.tasks where project_id = '20000000-0000-0000-0000-000000000002' $$,
  'tasks of other projects are invisible');
reset role;

-- ---------------------------------------------------------------------------
-- Activity log
-- ---------------------------------------------------------------------------
select results_eq($$ select action::text from public.activity_events
  where entity_id = '50000000-0000-0000-0000-000000000001' order by created_at, action $$,
  array['task.completed', 'task.created', 'task.reassigned'],
  'task creation, reassignment and completion are logged');
select is((select actor_id from public.activity_events
  where entity_id = '50000000-0000-0000-0000-000000000001' and action = 'task.created'),
  '00000000-0000-0000-0000-00000000000e'::uuid, 'the acting user is recorded');
select ok(exists(select 1 from public.activity_events where action = 'ad_account.connected'),
  'mapping an ad account to a project is logged');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
set local role authenticated;
select throws_ok('delete from public.activity_events', '42501', null, 'users cannot delete activity');
select throws_ok($$ update public.activity_events set action = 'tampered' $$, '42501', null, 'users cannot edit activity');
reset role;
select throws_ok($$ update public.activity_events set action = 'tampered' $$, '42501', 'activity_events is append-only',
  'not even the database owner can edit activity');

-- ---------------------------------------------------------------------------
-- Comments, work logs, storage
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e"}', true);
set local role authenticated;
insert into public.task_comments (id, task_id, user_id, comment)
  values ('60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001',
          '00000000-0000-0000-0000-00000000000e', 'Launched. @pm please review');
insert into public.work_logs (organization_id, project_id, user_id, description, time_spent_minutes)
  values ((select v from ids where k = 'orgA'), '20000000-0000-0000-0000-000000000001',
          '00000000-0000-0000-0000-00000000000e', 'Keyword research', 90);
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id) values ('project-files',
  (select v from ids where k = 'orgA')::text || '/projects/20000000-0000-0000-0000-000000000001/creatives/banner.png',
  '00000000-0000-0000-0000-00000000000e') $$, 'members upload files under their project path');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('project-files',
  (select v from ids where k = 'orgA')::text || '/projects/20000000-0000-0000-0000-000000000002/creatives/x.png') $$,
  '42501', null, 'members cannot upload into other projects');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('project-files',
  (select v from ids where k = 'orgB')::text || '/projects/20000000-0000-0000-0000-000000000001/creatives/x.png') $$,
  '42501', null, 'a mismatched organization segment in the path is rejected');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000f"}', true);
set local role authenticated;
update public.task_comments set comment = 'hijacked' where id = '60000000-0000-0000-0000-000000000001';
select is_empty('select 1 from public.work_logs', 'viewers do not see other people''s work logs');
reset role;
select is((select comment from public.task_comments where id = '60000000-0000-0000-0000-000000000001'),
  'Launched. @pm please review', 'users cannot edit other people''s comments');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d"}', true);
set local role authenticated;
select results_eq('select time_spent_minutes from public.work_logs', array[90],
  'project managers see work logs for their project');
reset role;

select * from finish();
rollback;
