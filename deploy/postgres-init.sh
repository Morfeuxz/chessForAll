#!/bin/sh
# Runs once, when the PostgreSQL volume is created (docker-entrypoint-initdb.d).
# The superuser (POSTGRES_USER) stays for administration only; the server
# connects as "chessforall", a role that owns its own database and nothing else:
# not a superuser, cannot create databases or roles.
set -eu

if [ -z "${APP_DB_PASSWORD:-}" ]; then
  echo "APP_DB_PASSWORD is not set" >&2
  exit 1
fi

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
  -v app_password="$APP_DB_PASSWORD" <<'SQL'
CREATE ROLE chessforall LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'app_password';
CREATE DATABASE chessforall OWNER chessforall;
REVOKE ALL ON DATABASE chessforall FROM PUBLIC;
REVOKE CONNECT ON DATABASE postgres FROM PUBLIC;
SQL

# Only the owner may create objects in the public schema.
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname chessforall <<'SQL'
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
ALTER SCHEMA public OWNER TO chessforall;
SQL
