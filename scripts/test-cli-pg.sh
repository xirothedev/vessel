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
container=$(docker run --pull=never -d --rm -e POSTGRES_PASSWORD -p "127.0.0.1:$port:5432" postgres:17-alpine)
for _ in {1..60}; do
  if docker exec "$container" pg_isready -h 127.0.0.1 -U postgres >/dev/null; then break; fi
  sleep 0.25
done
owner=$(openssl rand -hex 24)
app=$(openssl rand -hex 24)
docker exec -i "$container" psql -q -v ON_ERROR_STOP=1 -U postgres >/dev/null 2>&1 <<SQL
CREATE ROLE vessel_app LOGIN PASSWORD '$app' NOSUPERUSER NOBYPASSRLS;
CREATE ROLE vessel_owner LOGIN PASSWORD '$owner' BYPASSRLS;
CREATE DATABASE vessel OWNER vessel_owner;
SQL
unset POSTGRES_PASSWORD VESSEL_API_URL VESSEL_AUTO_UPDATE
export VESSEL_DB_BACKEND=pg VESSEL_PG_SCHEMA="" VESSEL_PG_APP_ROLE=vessel_app VESSEL_DEPLOYMENT_PROFILE=local
export VESSEL_PG_URL="postgresql://vessel_app:$app@127.0.0.1:$port/vessel?sslmode=disable"
export VESSEL_PG_MIGRATE_URL="postgresql://vessel_owner:$owner@127.0.0.1:$port/vessel?sslmode=disable"
count=0
run() {
  local expected=$1 status=0
  shift
  output=$("$vessel" "$@" --json --non-interactive) || status=$?
  [[ $output != *"$owner"* && $output != *"$app"* ]]
  [[ $status == "$expected" ]] || { echo "$1 failed: $status, expected $expected"; exit 1; }
  count=$((count+1))
}
reason=(--reason maintenance)
restore=(restore --confirm --quiesced "${reason[@]}")
run 0 init
run 0 migrate
run 0 doctor
run 0 queue pause "${reason[@]}"
run 0 backup
run 0 queue resume "${reason[@]}"
run 2 restore
run 2 restore --confirm "${reason[@]}"
run 2 restore --quiesced "${reason[@]}"
run 2 restore --confirm no --quiesced "${reason[@]}"
run 0 doctor
[[ $output == *'"queue":"running"'* ]]
export VESSEL_PG_SCHEMA=public
run 5 "${restore[@]}"
run 0 backup --file schema.dump
run 0 queue pause "${reason[@]}"
run 6 "${restore[@]}" --file schema.dump
[[ $output == *'do not widen scope'* ]]
run 0 doctor
[[ $output == *'"queue":"paused"'* ]]
export VESSEL_PG_SCHEMA=''
run 0 queue resume "${reason[@]}"
run 0 "${restore[@]}"
[[ $output == *'"applied":0'* ]]
run 0 doctor
[[ $output == *'"queue":"paused"'* ]]
cp vessel.dump.meta original.meta
printf 'change' >>vessel.dump.meta
run 5 "${restore[@]}"
mv original.meta vessel.dump.meta
printf 'change' >>vessel.dump
run 5 "${restore[@]}"
run 0 doctor
[[ $output == *'"queue":"paused"'* ]]
# Owner only seeds and inspects the disposable database. Every CLI job uses vessel_app.
fixture() {
  docker exec -i "$container" psql -XqAt -v ON_ERROR_STOP=1 -U vessel_owner -d vessel 2>/dev/null
}
[[ $(fixture <<<"SELECT count(*) FROM pg_roles WHERE rolname='vessel_app' AND NOT rolsuper AND NOT rolbypassrls") == 1 ]]
fixture <<'SQL'
INSERT INTO ingestion_jobs(tenant_id,visibility,scope_key,coalescing_key,kind,control_state,state,attempt_budget) VALUES
('local','private','local','one','ingest','active','queued',2),
('local','private','local','two','ingest','active','partial',2),
('local','private','local','three','ingest','active','running',2);
SQL
run 5 "${restore[@]}"
run 5 job retry --id 2 "${reason[@]}"
[[ $output == *queue_paused* && $output == *'"retryAfterSeconds":30'* && $output == *'queue status'* ]]
run 0 queue drain "${reason[@]}"
run 5 job retry --id 2 "${reason[@]}"
[[ $output == *queue_draining* && $output == *'"retryAfterSeconds":30'* && $output == *'queue status'* ]]
run 0 queue resume "${reason[@]}"
run 0 job retry --id 2 "${reason[@]}"
[[ $(fixture <<<"SELECT count(*) FROM ingestion_jobs WHERE id<>2 AND retry_of=2 AND attempt=0 AND state='queued'") == 1 ]]
run 0 job cancel --id 3 "${reason[@]}"
[[ $output == *'"requested":1'* && $output == *'"cancelled":0'* ]]
run 0 job cancel --id 3 "${reason[@]}"
[[ $output == *'"outcome":"noop"'* ]]
run 2 job bulk-cancel --state queued
run 0 job bulk-cancel --state queued "${reason[@]}"
[[ $output == *'"cancelled":2'* ]]
[[ $(fixture <<<"SELECT count(*) FROM ingestion_jobs WHERE state='cancelled'") == 2 ]]
[[ $(fixture <<<"SELECT count(*) FROM audit_events WHERE actor='local-owner' AND reason='maintenance' AND action='bulk_cancel' AND metadata_json::json->>'queued_cancelled'='2'") == 1 ]]
echo "Postgres: $count calls passed"
