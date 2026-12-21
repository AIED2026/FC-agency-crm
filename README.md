# Agency CRM

Internal agency operating system: clients, projects, teams, tasks, reviews, files, work logs, notifications (in-app, email, WhatsApp), reports and read-only Google Ads / Meta reporting, with project-scoped access control enforced by PostgreSQL row-level security.

**Stack:** Next.js 16 (App Router, TypeScript) · Tailwind CSS · Supabase (Postgres, Auth, Storage, Vault, Realtime, Cron) · Resend · WhatsApp Cloud API · Google Ads API · Meta Marketing API · Zod · Vitest · pgTAP · Vercel.

## What's built

- **Workspace:** invite-only sign-in (password or magic link), Overview, My work (tasks by urgency, review queue, daily work log), Clients, Projects, Team (invite, roles, suspend), Settings.
- **Projects:** overview and progress, tasks (create, edit, delete, subtasks, checklist, comments with @mentions, time logging, file attachments), internal reviews (approve / request changes / reject, optional client-approval step), milestones, files (documents, creatives, reports), team and per-member ads permissions, advertising, activity log, project settings and archiving.
- **Notifications:** in-app inbox with a live unread badge, email (Resend) and WhatsApp (Cloud API template messages, explicit opt-in, STOP to withdraw), per-person preferences per notification type and channel. Generated in the database from the activity log, plus hourly reminders for due-tomorrow and overdue tasks and upcoming milestones. Delivered from a retrying queue.
- **Advertising:** Google Ads and Meta connect via OAuth (owners/admins), read-only scopes, credentials in Supabase Vault. Accounts, campaigns, ad groups/ad sets and ads sync every 6 hours (plus "Sync now"), with daily account, campaign and ad-group/ad-set metrics. Accounts are only visible on a project once agency staff map them. Ads manager, per-project dashboard with daily chart and campaign table, CSV export for members with export permission.
- **Reports:** period-based project summary, team workload (agency staff) and CSV export, all computed under the caller's own permissions.
- **Tests:** 105 pgTAP assertions on the security model, notifications, reviews and ingestion; 40 Vitest unit tests.

See `CLAUDE.md` for architecture, rules and the assumptions made where the specification was incomplete.

## Setup

1. Create a Supabase project. In **Authentication → Sign In / Providers**, turn **off** "Allow new users to sign up". In **Database → Extensions**, enable `pg_cron` and `pg_net`.
2. Apply the schema:
   ```bash
   npx supabase link --project-ref <your-ref>
   ```
   ```bash
   npx supabase db push
   ```
3. Configure env:
   ```bash
   cp .env.example .env.local
   ```
   Fill in the Supabase URL and keys, site URL, `CRON_SECRET` and `OAUTH_STATE_SECRET`; add email, WhatsApp, Google Ads and Meta keys when you have them. In Supabase **Authentication → URL Configuration**, add `<site-url>/auth/callback` to the redirect URLs.
4. Schedule the background jobs once per environment (after deploying, so the URL answers):
   ```bash
   psql "$DATABASE_URL" -v app_url=https://crm.example.com -v cron_secret=YOUR_CRON_SECRET -f supabase/setup/schedule_http_jobs.sql
   ```
   This stores the URL and secret in Vault and schedules notification delivery (every minute) and the ads sync (every 6 hours). Hourly reminders are scheduled by the migrations.
5. Create the first workspace and owner (sends an invitation email):
   ```bash
   npm run bootstrap -- --email owner@agency.com --name "Acme Agency" --slug acme --timezone Asia/Kolkata --currency INR
   ```
6. Run it:
   ```bash
   npm install
   ```
   ```bash
   npm run dev
   ```

### Integrations

| Integration | Where to set it up | Callback / webhook URL |
|---|---|---|
| Google Ads | Google Cloud OAuth client (Web) + Google Ads developer token | `<site>/api/integrations/google-ads/callback` |
| Meta Ads | Meta app with Marketing API, `ads_read` + `business_management` | `<site>/api/integrations/meta-ads/callback` |
| WhatsApp | Meta app with WhatsApp; approved template with `{{1}}` message, `{{2}}` link | Webhook `<site>/api/webhooks/whatsapp` (subscribe to `messages`) |
| Email | Resend, verified sending domain | – |

Then connect Google Ads / Meta in **Settings → Integrations** and map ad accounts to projects on each project's **Advertising** tab.

## Testing

```bash
npm test
```
```bash
npm run test:db
```

`test:db` spins up a throwaway Postgres 15+ (needs `initdb`, `pg_prove` and the pgTAP extension), applies stub Supabase schemas from `scripts/local-db/supabase_stubs.sql`, runs every migration and the pgTAP suite. With Docker and the Supabase CLI, `supabase test db` runs the same tests against the real platform schemas.

## Deploying (Vercel)

Import the repo, set the variables from `.env.example`, deploy, then run step 4 above. `SUPABASE_SECRET_KEY` must stay server-only. The ads sync route needs a function duration of up to 300 seconds (Vercel Pro or above); on shorter limits it syncs fewer accounts per run and catches up on the next one.
