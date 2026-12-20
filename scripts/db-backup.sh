#!/usr/bin/env bash
# Logical backup of the LINKED (production) Supabase database: roles, schema and data, as three SQL
# files plus a checksum list, in a folder OUTSIDE the repo. Read-only against the database
# (`supabase db dump` only reads). See docs/DATABASE.md §11.1 for the restore drill.
#
# Owner runs this in their own terminal after `npx supabase login` and `npx supabase link`
# (agents never hold production credentials). Run it before every `supabase db push`, and on a
# schedule until Supabase PITR or daily backups are confirmed.
#
# Not included: Storage objects (photos, media). A database dump only holds their metadata.
#
# Usage (repo root):  bash scripts/db-backup.sh [--dry-run] [output-dir]
#   output-dir  default ../../supabase-backups/YYYY-MM-DD-HHMM (Q-DB4); refused if inside the repo
#   --dry-run   check the output folder and print the commands without running them
set -eu
cd "$(dirname "$0")/.."

DRY=0
if [ "${1:-}" = "--dry-run" ]; then DRY=1; shift; fi
OUT="${1:-../../supabase-backups/$(date +%Y-%m-%d-%H%M)}"

# Backups hold customer data: never write them anywhere git could pick them up.
REPO="$(pwd -P)"
mkdir -p "$OUT"
OUT_ABS="$(cd "$OUT" && pwd -P)"
case "$OUT_ABS/" in
  "$REPO"/*) rmdir "$OUT" 2>/dev/null || true; echo "refusing: $OUT_ABS is inside the repo ($REPO)" >&2; exit 2 ;;
esac

DUMP=(npx supabase db dump)
echo "backup folder: $OUT_ABS"
if [ "$DRY" = 1 ]; then
  echo "[dry-run] ${DUMP[*]} --role-only -f $OUT_ABS/roles.sql"
  echo "[dry-run] ${DUMP[*]} -f $OUT_ABS/schema.sql"
  echo "[dry-run] ${DUMP[*]} --data-only -f $OUT_ABS/data.sql"
  rmdir "$OUT_ABS" "$(dirname "$OUT_ABS")" 2>/dev/null || true # only if we just created them (rmdir skips non-empty)
  exit 0
fi

"${DUMP[@]}" --role-only -f "$OUT_ABS/roles.sql"
"${DUMP[@]}" -f "$OUT_ABS/schema.sql"
"${DUMP[@]}" --data-only -f "$OUT_ABS/data.sql"

# Empty files mean a failed dump that still exited 0.
for f in roles schema data; do
  [ -s "$OUT_ABS/$f.sql" ] || { echo "backup failed: $f.sql is empty" >&2; exit 1; }
done
(cd "$OUT_ABS" && sha256sum roles.sql schema.sql data.sql > SHA256SUMS)
echo "done. $(wc -c < "$OUT_ABS/data.sql") bytes of data. Keep a second copy off this machine."
