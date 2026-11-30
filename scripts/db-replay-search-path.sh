#!/usr/bin/env bash
# Replays every migration into the LOCAL Supabase database the way the hosted `supabase db push`
# sees it: search_path = public only (no "extensions"), one transaction per file, stopping at
# the first error. Catches unqualified extension objects (e.g. uuid_generate_v4()) that work
# locally but fail on the hosted push. See docs/DATABASE.md §10.
#
#   --live-defaults  also start from the production project's default privileges: tables created
#                    by `postgres` in `public` give anon/authenticated/service_role no usable
#                    privileges, sequences and functions nothing (found 2026-11-23, migration 037).
#                    Catches tables that rely on automatic grants.
#   --until NNN      stop after migration NNN (e.g. to reproduce a problem a later migration fixes).
#
# Local only: needs the local stack running (`npx supabase start`). Never point it at production.
# Usage (repo root):  bash scripts/db-replay-search-path.sh [--live-defaults] [--until NNN]
# Afterwards the local DB has the migrations but no seed: run `npx supabase db reset` to restore it.
set -u
cd "$(dirname "$0")/.."
# Container name follows supabase/config.toml project_id (supabase_db_<project_id>).
PROJECT_ID=$(sed -n 's/^project_id = "\(.*\)"\r*$/\1/p' supabase/config.toml)
CONTAINER=supabase_db_${PROJECT_ID:-renozo}
PSQL=(docker exec -i -e PGOPTIONS=-csearch_path=public "$CONTAINER" psql -U postgres -d postgres -X -q -v ON_ERROR_STOP=1)
LIVE=0; UNTIL=999
while [ $# -gt 0 ]; do
  case "$1" in
    --live-defaults) LIVE=1 ;;
    --until) UNTIL="$2"; shift ;;
    *) echo "unknown option $1"; exit 2 ;;
  esac
  shift
done

# 1. Reset the local DB to an empty Supabase baseline (same config, no migrations, no seed).
EMPTY=$(mktemp -d)
trap 'rm -rf "$EMPTY"' EXIT
mkdir -p "$EMPTY/supabase/migrations"
cp supabase/config.toml "$EMPTY/supabase/"
npx supabase db reset --local --workdir "$EMPTY" --no-seed >/dev/null 2>&1 || { echo "reset to empty baseline failed"; exit 1; }

# 2. Optionally switch the default privileges to what production has.
if [ "$LIVE" = 1 ]; then
  "${PSQL[@]}" <<'SQL' || { echo "could not apply production default privileges"; exit 1; }
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated, service_role;
SQL
  echo "default privileges: production (no automatic grants)"
fi

# 3. Replay each migration with search_path = public.
echo "search_path seen by the replay: $("${PSQL[@]}" -At -c 'show search_path')"
n=0
for f in supabase/migrations/*.sql; do
  v=$(basename "$f"); v=${v%%_*}
  [ "$((10#$v))" -gt "$((10#$UNTIL))" ] && break
  if ! out=$("${PSQL[@]}" -1 -f - < "$f" 2>&1); then
    echo "FAIL $(basename "$f")"; echo "$out" | grep -v NOTICE | head -8; exit 1
  fi
  n=$((n+1)); echo "ok   $(basename "$f")"
done
echo "ALL $n migrations applied with search_path=public. Run 'npx supabase db reset' to restore the seed."
