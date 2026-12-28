# Storage and retrieval benchmarks (#27 FEAT-005)

Measured results for the shipped storage/search spine against the ADR-0004/ADR-0008 self-host gates.
All numbers come from one run of `scripts/bench-storage.sh` (see "Method"); nothing is
estimated. No gate was loosened and no ranking constant was changed because of these results.

## Verdict

| Gate (ADR-0004 / ADR-0008, SQLite self-host core, ~100 libraries) | Limit               | Measured                                                                         | Result |
| ----------------------------------------------------------------- | ------------------- | -------------------------------------------------------------------------------- | ------ |
| Idle RSS                                                          | < 100 MB            | 12.3 MB (`VmRSS` after open + first query)                                       | PASS   |
| Peak RSS under the full query set                                 | within 512 MB       | 14.5 MB (`VmHWM`; 14.4 MB by `/usr/bin/time`)                                    | PASS   |
| Cold start (process start to first answer)                        | < 1 s               | 30-50 ms wall for the whole process; 18-37 ms from `main` to first answer        | PASS   |
| p95 query latency, uncached                                       | < 300 ms            | 12.5 ms (730 queries, 27,002 chunks)                                             | PASS   |
| p95 query latency beside a committing worker                      | < 300 ms            | 31.7 ms (max 201 ms)                                                             | PASS   |
| 1 vCPU / 512 MB                                                   | completes inside it | `taskset -c 0` plus a 512 MiB `MemoryMax` cgroup, no OOM, no throttling failures | PASS   |
| Recall of planted facts in the top 10                             | no gate; report     | 121 / 121, MRR 1.0 on SQLite and on Postgres                                     | n/a    |

No ADR gate failed, so no warning was raised. Caveats that bound what these numbers prove are in
"Limits of this evidence".

## Method

- Machine: 11th Gen Intel Core i7-11800H @ 2.30 GHz, 16 logical CPUs, 31 GiB RAM, Linux 7.0.0-56,
  Blood 0.0.23 (`blood build --release`), system libsqlite3 3.45.1, local PostgreSQL 17.12.
- Command: `scripts/bench-storage.sh 100 400` (libraries, scale-probe libraries). It builds
  `packages/store/bench` (`vessel-bench`), then runs every step through
  `/usr/bin/time -f ... taskset -c 0 systemd-run --user --scope -p MemoryMax=512M <binary>`. The
  cgroup limit was verified (`memory.max` = 536870912) and the affinity was verified (`0`).
- Cold start was run again after the script with `vessel-bench sqlite query core.db 100 0` (five runs,
  same wrapper) because the first script run measured the whole query suite as well. The page cache was
  warm (dropping it needs root), so this is process cold start, not disk cold start. The database is
  read lazily: first-answer RSS stays at 12 MB for a 67 MB file.
- Corpus (`packages/store/bench/corpus.blood`, deterministic LCG, no external data): 100 libraries,
  30 documents x 8 sections x 110 words each, plus one private tenant library. That is 27,002 chunks
  after `ingest.chunk_markdown` (the ticket's "about 24k" target), 3,000-word Zipf-like vocabulary,
  one active completed snapshot per library. Planted facts: an API identifier, a three-word phrase,
  a section heading, and (for every tenth library) a German paragraph with a language filter.
- Scale probe: the same generator with 400 libraries (108,002 chunks).
- Query set (`queries.blood`, 146 queries per pass, repeated 5 rounds = 730 samples): identifier,
  prose phrase, section heading, exact version filter, library filter, multilingual with language
  filter, wrong version (must be empty), tenant-private hit, public scope against the same token (must be
  empty), empty query (must be empty), and three ambiguous common-word queries. Every pass uses a fresh
  cache, so each sample is the full uncached path: `Store.search_chunks` -> `rank_hits` -> snippet and
  citation -> cursor window (`search.retrieve`). The warm figure is a second pass over a shared cache.
- Concurrency: a second `vessel-bench write` process commits and activates rewritten snapshots (one
  document changed, the rest reused copy-on-write) for 25 s while the query process runs. Both are pinned
  to CPU 0, the worst case for a 1 vCPU box.
- Postgres: `scripts/bench-storage.sh` creates one throwaway owner role and database `vessel_b<pid>`
  on `/var/run/postgresql:5433`, passes the URL through `VESSEL_TEST_PG_URL` in the child's
  environment only, and drops both on exit (verified: no `vessel_b*` database or role remains). Only the
  client is pinned; the server is not.
- `packages/store/bench/bench_tests.blood` runs the same generator and query set on a small SQLite corpus
  inside `blood test`, so recall regressions fail the normal test run. The measurements need the release
  binary and run only through the script.

## SQLite (custom bsqlite adapter plus read-only FTS5 seam)

| Metric                           | 100 libraries (27,002 chunks) | Scale probe, 400 libraries (108,002 chunks) |
| -------------------------------- | ----------------------------- | ------------------------------------------- |
| Database size (WAL checkpointed) | 67 MB (67,356 kB)             | 261 MB (267,184 kB)                         |
| Ingest throughput                | 1,341 chunks/s, 20.1 s        | 1,169 chunks/s, 92.3 s                      |
| Ingest peak RSS                  | 21.4 MB                       | 31.7 MB                                     |
| Idle RSS after first answer      | 12.3 MB                       | 12.7 MB                                     |
| Cold first answer (in-process)   | 17-37 ms                      | 25 ms                                       |
| Query p50 / p95 / p99            | 8.4 / 12.5 / 47.8 ms          | 12.6 / 16.9 / 578.9 ms                      |
| Query max                        | 50.0 ms                       | 703.1 ms                                    |
| Query peak RSS                   | 14.4 MB                       | 14.4 MB                                     |
| Warm cached p95                  | 3.9 ms                        | 4.4 ms                                      |
| Recall@10 of planted facts       | 121 / 121, MRR 1.0            | 121 / 121, MRR 1.0                          |

The two slow tails (p99 and max) belong to the ambiguous common-word queries (`the`, `handle release`):
their per-kind p95 is the largest sample of three queries x rounds, 50 ms at 100 libraries and 703 ms at
108k chunks. Common-word queries fan out to the whole 50-row candidate pool, and the 400-library probe
exceeds the ~100-library target, so the probe figure is information, not a gate. The gated p95 over all
queries is 16.9 ms at four times the target size.

Per-kind p95 at 100 libraries, uncached (ms): identifier 10.9, prose 14.3, section 11.9, version 11.6,
library filter 10.9, wrong version 8.7, multilingual 11.9, tenant 9.2, tenant isolation 7.2, empty 4.0,
ambiguous 50.0.

Cold start, five runs (`wall_s` of the whole process, in-process first answer, idle RSS):

| Run | Wall   | Main to first answer | Idle RSS |
| --- | ------ | -------------------- | -------- |
| 1   | 0.05 s | 37.2 ms              | 12.4 MB  |
| 2   | 0.03 s | 19.0 ms              | 12.3 MB  |
| 3   | 0.03 s | 18.2 ms              | 12.5 MB  |
| 4   | 0.03 s | 18.3 ms              | 12.3 MB  |
| 5   | 0.03 s | 18.6 ms              | 12.3 MB  |

### Concurrent reads with worker writes (one CPU)

| Metric          | Readers alone        | Readers beside the worker |
| --------------- | -------------------- | ------------------------- |
| p50 / p95 / p99 | 8.4 / 12.5 / 47.8 ms | 19.2 / 31.7 / 116.4 ms    |
| max             | 50.0 ms              | 201.0 ms                  |
| Recall@10       | 121 / 121            | 121 / 121                 |
| Query peak RSS  | 14.4 MB              | 14.5 MB                   |

The worker committed 42 snapshots in 25 s (p50 595 ms, p95 742 ms per commit and activation, one
document rewritten, about 97 percent of chunks reused) while sharing the one CPU. No reader saw a partial
snapshot: recall stayed complete.

This benchmark found a defect in the FEAT-003 adapter, fixed in this change: with a writer committing,
readers and the writer failed with `database is busy` because bsqlite has no busy timeout (the FFI seam
already had one). `packages/store/sqlite/conn.blood` now waits and retries 20 ms x 250 on `Busy` when
opening handles and running statements, then reports `database is busy`.

## Postgres 17 (`Store.Pg`, one connection per operation, no pool)

| Metric                                       | 100 libraries (27,002 chunks)                               |
| -------------------------------------------- | ----------------------------------------------------------- |
| Database size                                | 105 MB                                                      |
| Ingest throughput                            | 1,134 chunks/s, 23.8 s                                      |
| Client RSS (ingest peak / idle / query peak) | 8.2 / 7.0 / 7.6 MB                                          |
| Cold first answer                            | 179-182 ms (a new connection, SCRAM login, migration check) |
| Query p50 / p95 / p99                        | 164.6 / 188.7 / 211.6 ms (max 241.7 ms)                     |
| Warm cached p95                              | 20.2 ms                                                     |
| Recall@10 of planted facts                   | 121 / 121, MRR 1.0                                          |

Per-kind p95 (ms): identifier 194.1, prose 190.4, section 191.8, version 62.3, library filter 39.3,
wrong version 38.9, multilingual 202.1, tenant 178.4, tenant isolation 169.3, empty 22.4, ambiguous
217.1. ADR-0004 states the `1 vCPU / 512 MB` gate does not cover Postgres, so Postgres has no
self-host gate. The hosted budget in ADR-0008 sets no per-query latency target. Latency is high because
every operation opens a TCP connection, authenticates with SCRAM and begins a transaction; a connection
pool is the known follow-up (FEAT-004 finding). Queries that carry a library filter run about 5x faster (version filter about 3x), so connection setup is not the whole cost: unfiltered queries search all
100 libraries. Postgres stays within the 300 ms local p95 in this run, with about 111 ms of headroom.

SQLite and Postgres return the same expected hit for every planted fact. Their raw scores differ by
design (`bm25()` against `ts_rank_cd`; see `storage-parity-matrix.md`).

## Search stack selection

| Backend          | Lexical stack shipped                                                    | Measured basis                                             |
| ---------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------- |
| Custom SQLite    | FTS5 + `bm25()` (`porter unicode61`) through the read-only seam          | p95 12.5 ms at 27k chunks, 16.9 ms at 108k; 121/121 recall |
| Postgres         | generated weighted `tsvector` + GIN, `pg_trgm` for identifiers and paths | p95 188.7 ms (connection cost dominates); 121/121 recall   |
| Optional vectors | RRF (k = 60) over the lexical pool, BM25 fallback                        | tested for correctness; latency not benchmarked here       |

No alternative search engine is in the tree. Packages and apps contain no external-search adapter, no
extra tokenizer and no `sqlite-vec`/`pgvector` dependency (`grep` for Tantivy, Meilisearch, Typesense,
LanceDB, OpenSearch, Orama, FlexSearch, sqlite-vec and Qdrant over `packages/` and `apps/` finds
nothing). The earlier research in `storage-retrieval.md` remains the only record of those candidates.
Embeddings are stored as fixed-point blobs on both backends and scored by cosine in Blood
(`vector_candidates`), the BLOB fallback ADR-0006 names.

## Constants

`LEXICAL_POOL = 50`, `TOP_K = 10`, `RRF_K = 60`, chunk target 256 / ceiling 512 tokens and the
confidence thresholds are unchanged. Every gate passes with them and recall is complete, so the
benchmark provides no evidence for changing any of them.

## Limits of this evidence

- The corpus is synthetic. Recall is of planted facts, not of human relevance judgments, and it is easy
  by construction (rare tokens). It proves the filters, scoping and ranking path work at scale; it
  does not measure ranking quality on real documentation.
- `vessel-bench` links `store` and `search` and runs queries in process. `apps/api` is still an empty
  entry point, so the idle RSS of a real API process (HTTP listener, auth, MCP) is not measured; the
  12 MB figure leaves about 88 MB of the 100 MB budget for it.
- Cold start used a warm page cache. Disk cold start was not measured.
- Optional vector retrieval was not benchmarked (the corpus has no embeddings). Brute-force cosine in
  Blood is linear in the pool of stored vectors for the filtered library set, so vector latency must be
  measured when an embedding adapter lands.
- Postgres numbers include one connection per operation and no pool; they are a worst case for that
  adapter, not a tuned figure. The server ran on the same machine and was not CPU-pinned.
- Postgres idle RSS above is the client process only.

## Reproduce

```sh
scripts/bench-storage.sh 100 400           # whole run, about 6 minutes
VESSEL_BENCH_NO_PG=1 scripts/bench-storage.sh   # SQLite only
blood test -k "benchmark query set"        # small-corpus recall check inside blood test
```
