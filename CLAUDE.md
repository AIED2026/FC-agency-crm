@AGENTS.md

# Agency CRM: working notes for Claude Code

Internal agency operations and advertising CRM (spec v1.0, 21 Dec 2026). Employees only, no client portal.
Project-centric: Client → Projects → members, tasks, milestones, work logs, mapped ad accounts.

## Commands

| Task | Command |
|---|---|
| Dev server | `npm run dev` (needs `.env.local`, see `.env.example`) |
| Type-check | `npm run typecheck` (runs `next typegen` first for `PageProps`/`LayoutProps`) |
| Lint | `npm run lint` |
| Unit tests | `npm test` (Vitest, `tests/unit/`) |
| DB tests | `npm run test:db` (all migrations + pgTAP on a throwaway local Postgres, no Docker needed). With the Supabase CLI: `supabase test db` |
| Build | `npm run build` |
| First workspace | `npm run bootstrap -- --email owner@agency.com --name "Agency" --slug agency --timezone Asia/Kolkata --currency INR` |

## Architecture (modular monolith)

- `app/`: routes only. `(auth)/login`, `(dashboard)/*`, `auth/callback`. Pages are thin: load data, render.
- `modules/<domain>/`: `actions.ts` (Server Actions, `"use server"`) and `queries.ts` (server-only reads).
- `lib/supabase/`: `server.ts` (user client, RLS applies), `client.ts` (browser), `proxy.ts` (session refresh), `admin.ts` (service role).
- `lib/permissions/`: UI-only mirror of the access model. **The database is the authority.**
- `lib/validation/`: Zod schemas (`schemas.ts`), enum tuples (`constants.ts`), FormData + DB error helpers (`forms.ts`).
- `components/ui/`: shadcn-style primitives, hand-written because the shadcn registry was unreachable when scaffolding. `components.json` is configured, so `npx shadcn add <x>` works when it is reachable.
- `supabase/migrations/`: the schema, in order. `supabase/tests/`: pgTAP.
- `types/database.ts`: generated DB types. After changing migrations, regenerate with
  `npx supabase gen types typescript --project-id <ref> --schema public > types/database.ts`.

## Access model (enforced in Postgres: `*_permissions_rls.sql`)

- **Agency access** = active org member with role `owner | admin | operations_manager`: sees every project and its ads data in the org.
- **Org admin** = `owner | admin`: manages membership, deletes records.
- Everyone else sees **only projects they are a member of** (`project_members`). Roles: `project_manager` (manage), `specialist`/`contributor` (write), `viewer` (read).
- Ads data needs `project_members.can_view_ads` (default **false**) and an explicit `project_ad_accounts` mapping. Only agency staff can grant ads access or map accounts.
- Nobody can change their own org membership or role; only owners grant, change or revoke `owner`.
- Suspended or inactive users get nothing, even with stale project rows.
- `activity_events` is append-only (trigger-enforced, even for the owner role) and written by triggers on every important table. Don't insert activity from app code.
- Integrations, ad accounts, ad objects and metrics are written by the **service role only** (sync jobs). Tokens live in Supabase Vault via `set_integration_secret` / `get_integration_secret` (service role only). `integrations.secret_ref` is not selectable by users, so **select integrations columns explicitly, never `*`**.

## Rules when writing code

1. **Use the user client** (`lib/supabase/server.ts`) for anything a user does, so RLS, triggers and the activity log apply. Use `createAdminClient()` only for trusted background work (sync, cron, sending invites) and check the caller's permission first.
2. Every new table: `organization_id` (plus `project_id` if project-scoped) with a composite FK to `projects(id, organization_id)`, RLS enabled, policies using the `private.*` helpers, a pgTAP test, and an activity trigger if changes matter for accountability.
3. New migration = new timestamped file. Never edit an applied migration.
4. Validate every Server Action input with Zod; map DB errors with `dbErrorToState` (never show raw Postgres errors).
5. Timestamps are UTC in the DB; display with `formatDateTime(iso, org.timezone)`. DATE columns use `formatDate`. "Today" is `todayIn(org.timezone)`; date maths uses `addDays`.
6. **Cache Components is on.** Request-time reads (`cookies()`, `getSession()`, `params`, `searchParams`, `usePathname()`) must be inside `<Suspense>`. `(dashboard)/loading.tsx` covers pages; the dashboard layout keeps its own session reads in small Suspense-wrapped components. Don't call `Date.now()` in render (lint rule): use the date helpers.
7. Supabase joins on tables with several FKs to the same table need the FK name, e.g. `profiles!tasks_assigned_to_fkey(full_name)`.

## Spec status and decisions

The spec text received was **truncated in §7 at `daily_ad_metrics.entity_level`**. Not built yet (waiting on the rest of the spec):
notifications (in-app/email/WhatsApp), reports module, Google Ads / Meta OAuth + sync jobs, cron/queues, file upload UI, task reviews UI.

Decisions made where the spec was silent (confirm with the product owner):
- `daily_ad_metrics` metric columns are **provisional** (impressions, reach, clicks, spend, conversions, conversion_value, raw_metrics). Money in account currency, not micros.
- `milestone_status` enum: `pending | in_progress | completed | missed | cancelled`.
- `member_status` enum: `invited | active | suspended | removed`.
- Operations managers get agency-wide project and ads visibility (spec §1 groups them with admins).
- Viewers can read but not comment or log work.
- A project's `project_manager_id` is automatically added as a `project_manager` member.
- Public sign-up must be **disabled** in Supabase Auth (internal, invite-only). Magic links use `shouldCreateUser: false`.
