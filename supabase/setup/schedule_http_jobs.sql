-- =============================================================================
-- Run ONCE per environment (SQL editor or psql), after the migrations, with
-- your values filled in. Schedules the HTTP jobs that call the Next.js app.
-- Requires the pg_cron and pg_net extensions (Database -> Extensions).
--
--   :app_url      e.g. https://crm.example.com   (no trailing slash)
--   :cron_secret  the same value as the app's CRON_SECRET env var
--
-- psql example:
--   psql "$DATABASE_URL" -v app_url=https://crm.example.com -v cron_secret=... \
--        -f supabase/setup/schedule_http_jobs.sql
-- =============================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Keep the URL and secret in Vault, not in the job text.
select vault.create_secret(:'app_url', 'crm_app_url', 'Public URL of the CRM app')
where not exists (select 1 from vault.secrets where name = 'crm_app_url');
select vault.create_secret(:'cron_secret', 'crm_cron_secret', 'Bearer token for /api/cron/*')
where not exists (select 1 from vault.secrets where name = 'crm_cron_secret');

create or replace function private.call_app(p_path text, p_timeout_ms integer default 300000)
returns bigint
language sql
security definer
set search_path = ''
as $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'crm_app_url') || p_path,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'crm_cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := p_timeout_ms);
$$;
revoke all on function private.call_app(text, integer) from public;

-- Email/WhatsApp delivery queue: every minute.
select cron.schedule('crm-deliver-notifications', '* * * * *', $$select private.call_app('/api/cron/notifications', 60000)$$);
-- Google Ads / Meta read-only sync: every 6 hours (minute 17 to avoid the top of the hour).
select cron.schedule('crm-ads-sync', '17 */6 * * *', $$select private.call_app('/api/cron/ads-sync', 300000)$$);

-- To change the URL or secret later:
--   select vault.update_secret((select id from vault.secrets where name = 'crm_cron_secret'), 'new-value');
-- To remove the jobs:
--   select cron.unschedule('crm-deliver-notifications'); select cron.unschedule('crm-ads-sync');
