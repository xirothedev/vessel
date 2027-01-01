#!/usr/bin/env bash
set -euo pipefail

# THROWAWAY prototype benchmark for Vessel ticket #15.
# Single command: builds the Blood prototype and runs constrained measurements.
# Requires: blood 0.0.23, clang, libsqlite3-dev, systemd-run (user), taskset, /usr/bin/time.

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORK="${TMPDIR:-/tmp}/opencode/vessel-ingest-query"
DB="$WORK/prototype.sqlite"
BIN="$WORK/ingest-query-prototype"

mkdir -p "$WORK"
rm -f "$DB" "$DB-wal" "$DB-shm"

echo "== build (release) =="
(cd "$ROOT" && blood build --release -o "$BIN")
echo "binary: $(ls -lh "$BIN" | awk '{print $5}') $BIN"

echo ""
echo "== constrained demo (1 vCPU, MemoryMax=512M) =="
# CPU constraint: taskset -c 0 pins to 1 CPU. MemoryMax=512M via systemd user scope.
# If systemd-run --user is unavailable, falls back to taskset + prlimit.
if systemd-run --user --scope -p MemoryMax=512M -p CPUQuota=100% --quiet -- true 2>/dev/null; then
  systemd-run --user --scope -p MemoryMax=512M -p CPUQuota=100% --quiet --     taskset -c 0 /usr/bin/time -v "$BIN" demo "$DB" | tee "$WORK/demo.txt"
else
  echo "(systemd-run --user unavailable; using taskset+prlimit fallback)"
  prlimit --as=536870912:536870912 taskset -c 0 /usr/bin/time -v "$BIN" demo "$DB" | tee "$WORK/demo.txt"
fi

echo ""
echo "== cold query (fresh process, prebuilt DB) =="
rm -f "$WORK/cold.sqlite" "$WORK/cold.sqlite-wal" "$WORK/cold.sqlite-shm"
"$BIN" ingest-small "$WORK/cold.sqlite" >/dev/null
for i in 1 2 3 4 5; do
  /usr/bin/time -f "cold_run=$i elapsed_s=%e maxrss_kb=%M" taskset -c 0 "$BIN" query "$WORK/cold.sqlite" "middleware routing nextjs" >/dev/null
done

echo ""
echo "== db files =="
ls -lh "$DB" "$DB-wal" "$DB-shm" 2>/dev/null || true
echo "== done =="
