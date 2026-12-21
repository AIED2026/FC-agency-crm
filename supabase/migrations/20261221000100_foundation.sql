-- =============================================================================
-- Foundation: extensions, private schema, enums, shared trigger helpers.
-- Spec refs: §3 (UUID PKs, UTC timestamps), §3.1, §4, §5, §7.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- Helper functions used by RLS live in a schema that PostgREST does not expose.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.org_role as enum ('owner', 'admin', 'operations_manager', 'member');
create type public.member_status as enum ('invited', 'active', 'suspended', 'removed');

create type public.client_status as enum ('active', 'paused', 'completed', 'inactive');

create type public.project_status as enum ('planning', 'active', 'on_hold', 'completed', 'cancelled');
create type public.priority_level as enum ('low', 'medium', 'high', 'urgent');
create type public.project_role as enum ('project_manager', 'specialist', 'contributor', 'viewer');
create type public.milestone_status as enum ('pending', 'in_progress', 'completed', 'missed', 'cancelled');

create type public.task_status as enum (
  'todo', 'in_progress', 'blocked', 'internal_review', 'awaiting_approval', 'completed', 'cancelled'
);
create type public.review_status as enum ('pending', 'approved', 'rejected', 'changes_requested');
create type public.work_type as enum ('execution', 'meeting', 'research', 'reporting', 'review', 'other');

create type public.integration_provider as enum ('google_ads', 'meta_ads', 'whatsapp_cloud', 'email');
create type public.connection_status as enum (
  'connected', 'expired', 'disconnected', 'error', 'needs_reauthorization'
);
-- Ad accounts only ever come from advertising providers.
create type public.ad_provider as enum ('google_ads', 'meta_ads');

-- ---------------------------------------------------------------------------
-- Shared trigger: keep updated_at current.
-- ---------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
