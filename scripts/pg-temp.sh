# Sourced by the database scripts: starts a throwaway Postgres in $DIR with all migrations and demo data.
BIN="${PG_BIN:-$(command -v initdb >/dev/null && dirname "$(command -v initdb)" || ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
[ -x "$BIN/initdb" ] || { echo "Postgres server programs not found. Set PG_BIN."; exit 1; }
DIR="$(mktemp -d)"
AS=()
# Postgres refuses to run as root.
if [ "$(id -u)" = 0 ]; then chown nobody "$DIR"; AS=(setpriv --reuid=nobody --clear-groups env HOME="$DIR"); fi
cleanup() { [ -z "${PIDS:-}" ] || kill $PIDS 2>/dev/null || true; "${AS[@]}" "$BIN/pg_ctl" -D "$DIR/db" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT
"${AS[@]}" "$BIN/initdb" -D "$DIR/db" -U postgres -A trust -E UTF8 --locale=C >/dev/null
"${AS[@]}" "$BIN/pg_ctl" -D "$DIR/db" -w -o "-k $DIR -c listen_addresses=''" -l "$DIR/log" start >/dev/null
sql() { psql -X -q -v ON_ERROR_STOP=1 -h "$DIR" -U postgres "$@"; }
sql -f supabase/tests/stubs.sql
for f in supabase/migrations/*.sql supabase/seed.sql; do sql -f "$f"; echo "applied $(basename "$f")"; done
