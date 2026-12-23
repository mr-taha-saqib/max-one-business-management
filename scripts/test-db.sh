#!/usr/bin/env bash
# Checks accounts, Row Level Security and triggers on a throwaway Postgres. Nothing else is touched.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/pg-temp.sh
sql -At -f supabase/tests/rls.sql | grep -v '^$'
