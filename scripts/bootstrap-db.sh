#!/usr/bin/env bash
set -euo pipefail

# Creates the app role + database on a running infra-postgres container.
# Secrets come from this project's .env — never from git.

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck disable=SC1091
set -a
source "${ROOT}/.env"
set +a

APP_USER="${POSTGRES_USER:?POSTGRES_USER}"
APP_PASSWORD="${POSTGRES_PASSWORD:?POSTGRES_PASSWORD}"
APP_DB="${POSTGRES_DB:?POSTGRES_DB}"
PG_CONTAINER="${INFRA_POSTGRES_CONTAINER:-infra-postgres}"
PG_SUPERUSER="${INFRA_POSTGRES_SUPERUSER:-postgres}"

docker exec -i "$PG_CONTAINER" psql -U "$PG_SUPERUSER" -d postgres -v ON_ERROR_STOP=1 <<SQL
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '${APP_USER}') THEN
    EXECUTE format('CREATE ROLE %I WITH LOGIN PASSWORD %L', '${APP_USER}', '${APP_PASSWORD}');
  END IF;
END
\$\$;

SELECT format('CREATE DATABASE %I OWNER %I', '${APP_DB}', '${APP_USER}')
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = '${APP_DB}')
\\gexec
SQL

printf "database '%s' owner '%s' ready\n" "$APP_DB" "$APP_USER"
