#!/usr/bin/env bash
# Builds the app in live mode and tests sign-in, sync, offline work and refused changes
# against real Postgres rules behind a small stand-in for the Supabase API.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/pg-temp.sh
sql -c "insert into auth.users (email, email_confirmed_at) select email, now() from public.profiles; insert into auth.users (email, email_confirmed_at) values ('stranger@other.example', now());"
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54999 NEXT_PUBLIC_SUPABASE_ANON_KEY=test-key NEXT_DIST_DIR=.next-live
cp tsconfig.json "$DIR/tsconfig.json"
npx next build > "$DIR/build.log" 2>&1 || { cat "$DIR/build.log"; exit 1; }
cp "$DIR/tsconfig.json" tsconfig.json # Next.js adds the temporary build folder to it
PGHOST="$DIR" node tests/e2e/live/server.mjs & PIDS=$!
node_modules/.bin/next start -p 3200 > "$DIR/next.log" 2>&1 & PIDS="$PIDS $!"
for _ in $(seq 30); do curl -sf -o /dev/null http://localhost:3200 && break; sleep 1; done
LIVE=1 PGHOST="$DIR" BASE_URL=http://localhost:3200 npx playwright test
