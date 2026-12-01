#!/usr/bin/env bash
# Usage: PGHOST=/tmp PGPORT=5433 ./tests/db/run.sh   (needs a scratch database; never run against production)
set -euo pipefail
DB=${1:-casa_test}
psql -q -c "drop database if exists $DB" postgres && psql -q -c "create database $DB" postgres
psql -q -v ON_ERROR_STOP=1 -f tests/db/bootstrap.sql $DB
for f in supabase/migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -f "$f" $DB; done
psql -q -v ON_ERROR_STOP=1 -f tests/db/rls.test.sql $DB 2>&1 | grep -E "ok|FAIL|ERROR"
