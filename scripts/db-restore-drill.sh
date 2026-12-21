#!/usr/bin/env bash
# Restore drill (docs/DATABASE.md §11.1 step D): rebuild the LOCAL database from the migrations, load a
# data.sql written by db-backup.sh, and print the restored row counts.
# It only talks to the local Docker container, so it cannot touch a remote project.
#
#   bash scripts/db-restore-drill.sh <backup-folder>
#
# It ERASES the local database first.
set -euo pipefail

DIR="${1:?usage: bash scripts/db-restore-drill.sh <backup-folder>}"
DATA="$(cd "$DIR" && pwd)/data.sql"
[ -f "$DATA" ] || { echo "No data.sql in $DIR" >&2; exit 1; }
cd "$(dirname "$0")/.."

CONTAINER="supabase_db_$(sed -n 's/^project_id *= *"\([^"]*\)".*/\1/p' supabase/config.toml)"
TABLES="$(grep -oE '^INSERT INTO "[a-z_]+"\."[a-z0-9_]+"' "$DATA" | awk '{print $3}' | sort -u)"
[ -n "$TABLES" ] || { echo "data.sql contains no INSERT statements" >&2; exit 1; }
psql_local() { docker exec -i "$CONTAINER" psql -U postgres -d postgres -v ON_ERROR_STOP=1 "$@"; }

npx supabase db reset --no-seed

# Migrations already insert some rows (service catalogue, storage buckets). Empty every table the backup
# is about to fill, in the same transaction, so a failed load leaves nothing half restored.
{
  echo "TRUNCATE $(echo "$TABLES" | paste -sd, -) CASCADE;"
  cat "$DATA"
} | psql_local -q --single-transaction >/dev/null

echo "Restored row counts:"
for t in $TABLES; do
  echo "  $t $(psql_local -tAc "select count(*) from $t" </dev/null)"
done
