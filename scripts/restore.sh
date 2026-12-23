#!/usr/bin/env bash
# Restores an encrypted backup into a database that already has the migrations applied.
# REPLACES every record in it.
#   Usage: SUPABASE_DB_URL=... BACKUP_PASSPHRASE=... bash scripts/restore.sh backups/holdwise-....dump.gpg
#   Add NEW_PROJECT=1 when the target is a different Supabase project: accounts are then unlinked,
#   and people get their access back by signing up again with the same email address.
set -euo pipefail
: "${1:?Give the backup file}" "${SUPABASE_DB_URL:?Set SUPABASE_DB_URL}" "${BACKUP_PASSPHRASE:?Set BACKUP_PASSPHRASE}"
if [ "${CONFIRM:-}" != "replace" ]; then
  read -r -p "This replaces all records in the target database. Type replace to continue: " CONFIRM
  [ "$CONFIRM" = "replace" ] || { echo "Stopped."; exit 1; }
fi
DIR="$(mktemp -d)"; trap 'rm -rf "$DIR"' EXIT
gpg --batch --quiet --pinentry-mode loopback --passphrase-fd 3 --decrypt --output "$DIR/data.dump" "$1" 3<<<"$BACKUP_PASSPHRASE"
pg_restore --data-only --schema=public --file="$DIR/data.sql" "$DIR/data.dump"
{
  echo "set session_replication_role = replica;"
  echo "truncate public.sections, public.companies, public.profiles, public.projects, public.tasks, public.project_entries, public.transactions, public.reports, public.documents, public.notifications, public.activity;"
  cat "$DIR/data.sql"
  if [ -n "${NEW_PROJECT:-}" ]; then echo "update public.profiles set user_id = null;"; fi
} > "$DIR/all.sql"
psql "$SUPABASE_DB_URL" -X -q -v ON_ERROR_STOP=1 --single-transaction -f "$DIR/all.sql" > /dev/null
echo "Restored."
