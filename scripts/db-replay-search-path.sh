#!/usr/bin/env bash
# Replays every migration into the LOCAL Supabase database the way the hosted `supabase db push`
# sees it: search_path = public only (no "extensions"), one transaction per file, stopping at
# the first error. Catches unqualified extension objects (e.g. uuid_generate_v4()) that work
# locally but fail on the hosted push. See docs/DATABASE.md §10.
#
# Local only: needs the local stack running (`npx supabase start`). Never point it at production.
# Usage (repo root):  bash scripts/db-replay-search-path.sh
# Afterwards the local DB has the migrations but no seed: run `npx supabase db reset` to restore it.
set -u
cd "$(dirname "$0")/.."
CONTAINER=supabase_db_homeserve
PSQL=(docker exec -i -e PGOPTIONS=-csearch_path=public "$CONTAINER" psql -U postgres -d postgres -X -q -v ON_ERROR_STOP=1)

# 1. Reset the local DB to an empty Supabase baseline (same config, no migrations, no seed).
EMPTY=$(mktemp -d)
trap 'rm -rf "$EMPTY"' EXIT
mkdir -p "$EMPTY/supabase/migrations"
cp supabase/config.toml "$EMPTY/supabase/"
npx supabase db reset --local --workdir "$EMPTY" --no-seed >/dev/null 2>&1 || { echo "reset to empty baseline failed"; exit 1; }

# 2. Replay each migration with search_path = public.
echo "search_path seen by the replay: $("${PSQL[@]}" -At -c 'show search_path')"
n=0
for f in supabase/migrations/*.sql; do
  if ! out=$("${PSQL[@]}" -1 -f - < "$f" 2>&1); then
    echo "FAIL $(basename "$f")"; echo "$out" | grep -v NOTICE | head -8; exit 1
  fi
  n=$((n+1)); echo "ok   $(basename "$f")"
done
echo "ALL $n migrations applied with search_path=public. Run 'npx supabase db reset' to restore the seed."
