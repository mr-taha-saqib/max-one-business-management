#!/usr/bin/env bash
# Encrypted dump of all application tables. Sign-in accounts and uploaded files are not included.
#   SUPABASE_DB_URL    connection string (Supabase dashboard > Connect > Session pooler)
#   BACKUP_PASSPHRASE  passphrase for the encryption; keep it somewhere safe outside this project
# Result: backups/holdwise-<time>.dump.gpg   Restore: see docs/BACKUPS.md
set -euo pipefail
: "${SUPABASE_DB_URL:?Set SUPABASE_DB_URL}" "${BACKUP_PASSPHRASE:?Set BACKUP_PASSPHRASE}"
OUT="${BACKUP_DIR:-backups}"
mkdir -p "$OUT"
FILE="$OUT/holdwise-$(date -u +%Y%m%dT%H%M%SZ).dump.gpg"
TMP="$(mktemp)"; trap 'rm -f "$TMP"' EXIT
pg_dump "$SUPABASE_DB_URL" --format=custom --no-owner --schema=public --schema=app --file="$TMP"
pg_restore --list "$TMP" | grep -q 'TABLE DATA public transactions' || { echo "The dump is incomplete." >&2; exit 1; }
gpg --batch --yes --pinentry-mode loopback --passphrase-fd 3 --symmetric --cipher-algo AES256 --output "$FILE" "$TMP" 3<<<"$BACKUP_PASSPHRASE"
echo "$FILE ($(du -h "$FILE" | cut -f1))"
