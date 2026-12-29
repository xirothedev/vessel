#!/usr/bin/env bash
# Storage benchmark (ADR-0004/0008 self-host gates). Builds packages/store/bench and runs it per backend.
# SQLite runs pinned to one CPU (taskset -c 0); RSS comes from /usr/bin/time -v and /proc/self/status.
# Postgres runs only when a local server answers: it creates one throwaway database and owner role
# (named vessel_b<pid>, random password held in this process) and drops both afterwards.
# Usage: scripts/bench-storage.sh [libs=100] [probe_libs=400] [out_dir=/tmp/vessel-bench-run]
# Env: VESSEL_PG_ADMIN_SOCKET (default /var/run/postgresql), VESSEL_PG_PORT (default 5433), VESSEL_BENCH_NO_PG=1.
set -euo pipefail
LIBS="${1:-100}"; PROBE="${2:-400}"; OUT="${3:-/tmp/vessel-bench-run}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="$OUT/vessel-bench"; ROUNDS=5
mkdir -p "$OUT"; rm -f "$OUT"/*.db "$OUT"/*.db-* "$OUT"/*.log
(cd "$ROOT" && blood build vessel_bench.main -o "$BIN" --release >/dev/null)
PIN=(taskset -c 0)
timed() { # timed <label> cmd... : peak RSS (kB) and wall seconds of the whole process
  local label="$1"; shift
  /usr/bin/time -f "TIME $label wall_s=%e max_rss_kb=%M" -o "$OUT/$label.time" "${PIN[@]}" "$@" | tee "$OUT/$label.log"
  cat "$OUT/$label.time"
}
CAP=()  # 512 MB memory cap through a user cgroup scope when systemd allows it
if systemd-run --user --scope -q -p MemoryMax=512M true 2>/dev/null; then CAP=(systemd-run --user --scope -q -p MemoryMax=512M); fi
echo "## machine"; (lscpu | grep -E 'Model name|^CPU\(s\)'; free -m | sed -n 2p; uname -r) | tee "$OUT/machine.txt"

echo "## sqlite: ingest $LIBS libraries"
timed sqlite-ingest "${CAP[@]}" "$BIN" sqlite ingest "$OUT/core.db" "$LIBS"
du -k "$OUT"/core.db* | tee "$OUT/sqlite-disk.txt"
echo "## sqlite: cold start (whole process, 5 runs; page cache warm)"
for i in 1 2 3 4 5; do timed "sqlite-cold-$i" "${CAP[@]}" "$BIN" sqlite query "$OUT/core.db" "$LIBS" 0 >/dev/null; done
echo "## sqlite: queries ($ROUNDS rounds)"
timed sqlite-query "${CAP[@]}" "$BIN" sqlite query "$OUT/core.db" "$LIBS" "$ROUNDS"
echo "## sqlite: queries beside a worker committing snapshots (same single CPU)"
"${PIN[@]}" "$BIN" sqlite write "$OUT/core.db" "$LIBS" 25 > "$OUT/sqlite-writer.log" &
WRITER=$!; sleep 1
timed sqlite-concurrent "${CAP[@]}" "$BIN" sqlite query "$OUT/core.db" "$LIBS" "$ROUNDS"
wait "$WRITER"; cat "$OUT/sqlite-writer.log"
echo "## sqlite: scale probe, $PROBE libraries"
timed sqlite-probe-ingest "${CAP[@]}" "$BIN" sqlite ingest "$OUT/probe.db" "$PROBE"
timed sqlite-probe-query "${CAP[@]}" "$BIN" sqlite query "$OUT/probe.db" "$PROBE" 3
du -k "$OUT"/probe.db* | tee "$OUT/sqlite-probe-disk.txt"

if [ "${VESSEL_BENCH_NO_PG:-}" = 1 ] || ! command -v psql >/dev/null; then echo "## postgres: skipped"; exit 0; fi
SOCK="${VESSEL_PG_ADMIN_SOCKET:-/var/run/postgresql}"; PORT="${VESSEL_PG_PORT:-5433}"
NAME="vessel_b$$"; PW="$(head -c 18 /dev/urandom | base64 | tr -dc 'A-Za-z0-9')"
ADMIN=(psql -v ON_ERROR_STOP=1 -q -h "$SOCK" -p "$PORT" -d postgres)
cleanup() { "${ADMIN[@]}" -c "DROP DATABASE IF EXISTS ${NAME}" >/dev/null 2>&1 || true; "${ADMIN[@]}" -c "DROP ROLE IF EXISTS ${NAME}_own" >/dev/null 2>&1 || true; }
trap cleanup EXIT
"${ADMIN[@]}" -c "CREATE ROLE ${NAME}_own LOGIN PASSWORD '${PW}' NOSUPERUSER BYPASSRLS"
"${ADMIN[@]}" -c "CREATE DATABASE ${NAME} OWNER ${NAME}_own"
export VESSEL_TEST_PG_URL="postgresql://${NAME}_own:${PW}@127.0.0.1:${PORT}/${NAME}?sslmode=disable"
echo "## postgres: ingest, cold start, queries (client pinned to CPU 0; the server is not)"
timed pg-ingest "$BIN" pg ingest bench "$LIBS"
timed pg-cold "$BIN" pg query bench "$LIBS" 0 >/dev/null
timed pg-query "$BIN" pg query bench "$LIBS" "$ROUNDS"
"${ADMIN[@]}" -At -c "SELECT pg_size_pretty(pg_database_size('${NAME}'))" | tee "$OUT/pg-disk.txt"
