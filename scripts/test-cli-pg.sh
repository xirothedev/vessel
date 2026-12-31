#!/usr/bin/env bash
# Only against a disposable Docker instance, using separate owner and app roles.
set -euo pipefail
umask 077
vessel=$(realpath "${1:?path to vessel}")
root=$(mktemp -d)
container=''
cleanup() {
  if [[ -n $container ]]; then docker rm -fv "$container" >/dev/null; fi
  rm -rf "$root"
}
trap cleanup EXIT
cd "$root"
port=$(python3 -c 'import socket
while True:
    with socket.socket() as s:
        s.bind(("127.0.0.1",0))
        p=s.getsockname()[1]
        if p>39500:
            print(p)
            break')
export POSTGRES_PASSWORD=$(openssl rand -hex 24)
container=$(docker run -d --rm -e POSTGRES_PASSWORD -p "127.0.0.1:$port:5432" postgres:17-alpine)
for _ in {1..60}; do
  if docker exec "$container" pg_isready -h 127.0.0.1 -U postgres >/dev/null; then break; fi
  sleep 0.25
done
owner=$(openssl rand -hex 24)
app=$(openssl rand -hex 24)
docker exec -i "$container" psql -q -v ON_ERROR_STOP=1 -U postgres >/dev/null 2>&1 <<SQL
CREATE ROLE vessel_app LOGIN PASSWORD '$app' NOBYPASSRLS;
CREATE ROLE vessel_owner LOGIN PASSWORD '$owner' BYPASSRLS;
CREATE DATABASE vessel OWNER vessel_owner;
SQL
unset POSTGRES_PASSWORD VESSEL_API_URL VESSEL_AUTO_UPDATE
export VESSEL_DB_BACKEND=pg VESSEL_PG_SCHEMA="" VESSEL_PG_APP_ROLE=vessel_app VESSEL_DEPLOYMENT_PROFILE=local
export VESSEL_PG_URL="postgresql://vessel_app:$app@127.0.0.1:$port/vessel?sslmode=disable"
export VESSEL_PG_MIGRATE_URL="postgresql://vessel_owner:$owner@127.0.0.1:$port/vessel?sslmode=disable"
for cmd in init migrate doctor 'queue pause' backup 'queue resume' restore doctor; do
  output=$("$vessel" $cmd --json) || { echo "$cmd failed"; exit 1; }
  [[ $output != *"$owner"* && $output != *"$app"* ]]
  echo "$cmd passed"
done
[[ $output == *'"queue":"paused"'* ]]
printf 'change' >>vessel.dump
status=0
"$vessel" restore --json >/dev/null || status=$?
[[ $status == 5 ]]
echo 'Postgres: 9 calls passed'
