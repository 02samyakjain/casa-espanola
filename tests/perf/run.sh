#!/usr/bin/env bash
# Rebuilds a scratch database at realistic academy scale and times every role's queries under row-level security.
# Usage: PGHOST=/tmp PGPORT=5433 PGUSER=postgres npm run perf     (never point this at production)
set -euo pipefail
DB=${1:-casa_perf}
psql -q -c "drop database if exists $DB" postgres && psql -q -c "create database $DB" postgres
psql -q -v ON_ERROR_STOP=1 -f tests/db/bootstrap.sql "$DB"
for f in supabase/migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -f "$f" "$DB"; done
psql -q -v ON_ERROR_STOP=1 -f tests/perf/seed.sql "$DB" | tail -8
psql -q -f tests/perf/run-bench.sql "$DB" 2>&1 | sed 's/.*NOTICE: *//' | grep -E "===|\|" | grep -v "^ *bench"
