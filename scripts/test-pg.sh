#!/usr/bin/env bash
# Run `blood test` against a throwaway Postgres database and Redis, then tear them down afterwards.
# Redis: uses VESSEL_TEST_REDIS_URL when set (e.g. CI service); otherwise starts a throwaway local
# redis-server on an ephemeral loopback port when redis-server is available.
# Usage: scripts/test-pg.sh [blood test args...]
# Env: VESSEL_PG_ADMIN_SOCKET (default /var/run/postgresql), VESSEL_PG_PORT (default 5433).
# Creates one owner role (BYPASSRLS, runs migrations and pg_dump), one app role (non-superuser, no
# BYPASSRLS, not the table owner) and one
# database, all named vessel_t<pid>; the passwords are random and live only in this process.
set -euo pipefail

SOCK="${VESSEL_PG_ADMIN_SOCKET:-/var/run/postgresql}"
PORT="${VESSEL_PG_PORT:-5433}"
NAME="vessel_t$$"
OWNER_PW="$(head -c 18 /dev/urandom | base64 | tr -dc 'A-Za-z0-9')"
APP_PW="$(head -c 18 /dev/urandom | base64 | tr -dc 'A-Za-z0-9')"
ADMIN=(psql -v ON_ERROR_STOP=1 -q -h "$SOCK" -p "$PORT" -d postgres)

REDIS_PID=""
cleanup() {
  if [ -n "$REDIS_PID" ]; then kill "$REDIS_PID" 2>/dev/null || true; fi
  "${ADMIN[@]}" -c "DROP DATABASE IF EXISTS ${NAME}" >/dev/null 2>&1 || true
  "${ADMIN[@]}" -c "DROP ROLE IF EXISTS ${NAME}_app" >/dev/null 2>&1 || true
  "${ADMIN[@]}" -c "DROP ROLE IF EXISTS ${NAME}_own" >/dev/null 2>&1 || true
}
trap cleanup EXIT

"${ADMIN[@]}" -c "CREATE ROLE ${NAME}_own LOGIN PASSWORD '${OWNER_PW}' NOSUPERUSER BYPASSRLS"
"${ADMIN[@]}" -c "CREATE ROLE ${NAME}_app LOGIN PASSWORD '${APP_PW}' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE"
"${ADMIN[@]}" -c "CREATE DATABASE ${NAME} OWNER ${NAME}_own"

export VESSEL_TEST_PG_URL="postgresql://${NAME}_own:${OWNER_PW}@127.0.0.1:${PORT}/${NAME}?sslmode=disable"
export VESSEL_TEST_PG_APP_URL="postgresql://${NAME}_app:${APP_PW}@127.0.0.1:${PORT}/${NAME}?sslmode=disable"
export VESSEL_TEST_PG_APP_ROLE="${NAME}_app"
export VESSEL_TEST_PG_SOCKET="$SOCK"
if [ -n "${VESSEL_TEST_REDIS_URL:-}" ]; then
  : # Use the caller-provided Redis (e.g. CI service); do not start a local server.
elif command -v redis-server >/dev/null 2>&1; then
  RPORT="$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])')"
  redis-server --port "$RPORT" --bind 127.0.0.1 --save "" --appendonly no --daemonize no >/dev/null 2>&1 &
  REDIS_PID=$!
  for _ in $(seq 1 50); do (echo > "/dev/tcp/127.0.0.1/$RPORT") 2>/dev/null && break; sleep 0.1; done
  export VESSEL_TEST_REDIS_URL="redis://127.0.0.1:${RPORT}/0"
fi
blood test "$@"
