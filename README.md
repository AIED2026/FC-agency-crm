# Agency CRM

Internal agency operating system: clients, projects, teams, tasks, work logs and read-only Google Ads / Meta reporting, with project-scoped access control enforced by PostgreSQL row-level security.

**Stack:** Next.js 16 (App Router, TypeScript) · Tailwind CSS · Supabase (Postgres, Auth, Storage, Vault) · Zod · Vitest · pgTAP · Vercel.

## What's built

- **Database (complete for spec §3–§7):** 19 tables, enums, composite tenancy keys, RLS on every table, guard triggers (role escalation, ads-access grants, assignee access, org isolation), automatic append-only activity log, private storage bucket with path-scoped policies, Vault-backed integration secrets.
- **App:** invite-only sign-in (password or magic link), Overview dashboard, My work (tasks by urgency, review queue, daily work log), Clients, Projects (overview/progress, tasks, task detail with checklist, comments and time logging, milestones, team and ads permissions, advertising, activity), Team (invite, roles, suspend), Ads manager, Settings.
- **Tests:** 53 pgTAP assertions on the security model; 22 Vitest unit tests.

Pending until the rest of the spec arrives: notifications (in-app/email/WhatsApp), reports, Google Ads / Meta OAuth and sync, cron and queues, file uploads UI. See `CLAUDE.md` for details and the assumptions made.

## Setup

1. Create a Supabase project. In **Authentication → Sign In / Providers**, turn **off** "Allow new users to sign up".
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
   Then fill in the URL, publishable key, secret key and site URL. In Supabase **Authentication → URL Configuration**, add `<site-url>/auth/callback` to the redirect URLs.
4. Create the first workspace and owner (sends an invitation email):
   ```bash
   npm run bootstrap -- --email owner@agency.com --name "Acme Agency" --slug acme --timezone Asia/Kolkata --currency INR
   ```
5. Run it:
   ```bash
   npm install
   ```
   ```bash
   npm run dev
   ```

## Testing

```bash
npm test
```
```bash
npm run test:db
```

`test:db` spins up a throwaway Postgres 15+ (needs `initdb`, `pg_prove` and the pgTAP extension), applies stub Supabase schemas from `scripts/local-db/supabase_stubs.sql`, runs every migration and the pgTAP suite. With Docker and the Supabase CLI, `supabase test db` runs the same tests against the real platform schemas.

## Deploying (Vercel)

Import the repo, set the four variables from `.env.example`, deploy. `SUPABASE_SECRET_KEY` must stay server-only.
