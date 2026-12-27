# Ingest/Query Prototype (THROWAWAY)

**Ticket:** #15 (Wayfinder) — throwaway Blood prototype for ingest -> store -> resolve -> query.  
**Status:** prototype / not production code. Safe to delete.

## What this is

A minimal Blood (0.0.23) CLI that:
- ingests a deterministic small documentation corpus (3 libraries, 12 chunks) and a generated synthetic 100-library corpus (100 libs, 1200 chunks)
- stores libraries, aliases, documents/sections, chunks in a local SQLite database (WAL mode) with an FTS5 external-content index
- resolves library IDs by exact ID, alias, or fuzzy name/id match
- answers local queries with FTS5 BM25 ranking and `snippet()` citations (section/heading/source)

Storage/retrieval path: **stock SQLite (libsqlite3) via a narrow Blood FFI shim** (`ffi/vdb.c`) using FTS5 + BM25 + snippet. This follows the research recommendation as the viable path for BM25 ranking in Blood 0.0.23 (see limitations).

## Run (single command)

From this directory:

```bash
./run.sh
```

The script builds the release binary with `blood build --release` and runs the demo under a 1 vCPU / 512 MB constraint (`systemd-run --user --scope -p MemoryMax=512M -p CPUQuota=100% taskset -c 0`), then does a cold-query sanity run.

Manual:

```bash
mkdir -p /tmp/opencode
blood build --release -o /tmp/opencode/vessel-iq-release
rm -f /tmp/opencode/vessel-prototype.sqlite*
/tmp/opencode/vessel-iq-release demo /tmp/opencode/vessel-prototype.sqlite
```

CLI commands:
- `demo <db_path>` — full ingest + resolve + query + 100-lib synthetic ingest + latency bench
- `ingest-small <db_path>` — ingest only the small deterministic fixture
- `resolve <db_path> <name>` — resolve library name/alias/id
- `query <db_path> <query...>` — BM25 query with snippet citations

## Files

- `package.blood` — Blood package manifest (FFI symbols + sqlite3 link)
- `src/main.blood` — prototype source (THROWAWAY)
- `ffi/vdb.c` — narrow C shim around libsqlite3 (THROWAWAY)
- `run.sh` — single command to build + run constrained benchmark
- `RESULTS.md` — measurements and go/no-go report

## Safety / throwaway notes

- Scratch DB path is wipeable (`/tmp/opencode/...` by default); no production persistence.
- No production UI, no network ingestion, no Firecrawl.
- FFI shim is minimal and not hardened for production.
