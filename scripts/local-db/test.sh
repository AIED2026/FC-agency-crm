#!/usr/bin/env bash
# Run all migrations and pgTAP tests against a throwaway local Postgres 15+
# (no Docker needed). Requires: initdb, pg_ctl, psql, pg_prove, pgTAP extension.
#
#   bash scripts/local-db/test.sh
#
# With the Supabase CLI and Docker available, `supabase test db` is equivalent
# and uses the real auth/storage/vault schemas.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
export PATH="$PGBIN:$PATH"
WORK="$(mktemp -d)"
PORT="${PGPORT_TEST:-55432}"
RUN_AS=()
if [ "$(id -u)" = "0" ]; then
  # initdb refuses to run as root: run the server as the postgres user.
  chown -R postgres "$WORK"
  RUN_AS=(sudo -u postgres env "PATH=$PATH")
fi
run() { "${RUN_AS[@]}" "$@"; }

cleanup() { run pg_ctl -D "$WORK/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT

run initdb -D "$WORK/data" -U postgres -A trust >/dev/null
run pg_ctl -D "$WORK/data" -o "-p $PORT -k $WORK -c listen_addresses=''" -l "$WORK/log" -w start >/dev/null

export PGHOST="$WORK" PGPORT="$PORT" PGUSER=postgres
psql -q -v ON_ERROR_STOP=1 -c "create database crm" >/dev/null
export PGDATABASE=crm

psql -q -v ON_ERROR_STOP=1 -f "$ROOT/scripts/local-db/supabase_stubs.sql" >/dev/null
for f in "$ROOT"/supabase/migrations/*.sql; do
  echo "migrate: $(basename "$f")"
  psql -q -v ON_ERROR_STOP=1 -f "$f" >/dev/null
done
psql -q -v ON_ERROR_STOP=1 -c "create extension if not exists pgtap" >/dev/null

pg_prove --ext .sql "$ROOT"/supabase/tests/*.sql
