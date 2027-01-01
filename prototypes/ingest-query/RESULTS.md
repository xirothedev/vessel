# Ticket #15 prototype results (THROWAWAY)

## Scope

Throwaway Blood prototype that ingests a small documentation corpus, stores sections/chunks, resolves a library ID, and answers a query locally. This is **not production code**.

Blood skill loaded/read before writing Blood code: `.agents/skills/blood/SKILL.md` (loaded via skill tool and read in full). Ran `blood guide` and `blood guide std` before implementation.

## Prototype location / command

- Prototype: `prototypes/ingest-query/` (this directory)
- Branch: `xirothedev/prototype-ingest-query` (Orca worktree branch)
- Commit: `636d921` (prototype commit on this branch; see git log for final amended hash) ("prototype: throwaway blood ingest-query spike")
- Single command: `./prototypes/ingest-query/run.sh`

Manual run:

```bash
mkdir -p /tmp/opencode
blood build --release -o /tmp/opencode/vessel-iq-release
rm -f /tmp/opencode/vessel-prototype.sqlite*
/tmp/opencode/vessel-iq-release demo /tmp/opencode/vessel-prototype.sqlite
```

## Fixture / corpus

Deterministic small fixture (built into code):
- 3 libraries: `/vercel/next.js` (npm, 15.0.0), `/facebook/react` (npm, 19.0.0), `/web/webpack` (npm, 5.94.0)
- Aliases: nextjs/next/next.js, react/reactjs, webpack
- 5 documents (sections) total, 12 chunks total
- Sections include routing/middleware, data-fetching/revalidation, hooks/useEffect/useState/useMemo, suspense, webpack loaders/plugins/entry

Simulated 100-library corpus (generated deterministically):
- 100 synthetic libraries `/synthetic/lib-0` .. `/synthetic/lib-99` (version 1.0.N)
- 4 docs * 3 chunks each = 12 chunks/library = 1200 synthetic chunks
- Total with small fixture: 103 libraries, 405 documents, 1212 chunks, 655360-byte DB file

Scale note: this is 100 libraries but fewer chunks/library (12) than the research synthetic benchmark (240 chunks/library, 24k chunks). The measurement is honest for this prototype corpus; see limitations.

## Resolve / query examples

Resolve:
- `/vercel/next.js` -> `/vercel/next.js Next.js (exact id)`
- `react` -> `/facebook/react React (alias)`
- `nextjs` -> `/vercel/next.js Next.js (alias)`
- `synth42` -> `/synthetic/lib-42 SyntheticLib42 (alias)`

Query (FTS5 BM25 + snippet citation):
- query `useEffect cleanup dependency` -> `/facebook/react hooks/use-effect useEffect` with snippet showing cleanup/dependency tokens (BM25 score -5.54)
- query `webpack loaders module rules` -> `/web/webpack concepts/loaders Loaders` with snippet (BM25 -8.62)
- query `SyntheticLib42 troubleshooting errors missing config` -> top hit `/synthetic/lib-42 errors/troubleshooting errors troubleshooting` (BM25 -8.14) with citation/section path

A negative-result case: `middleware nextjs routing` returned 0 rows because FTS5 default AND + porter tokenization makes `nextjs` not match `next.js` tokens in this tiny query form; this is a query-parser limitation, not a storage failure.

## Measurement methodology

Environment:
- Linux xiroserver (Ubuntu 24.04), x86_64, 16 CPUs / 31 GiB RAM host
- Blood: `blood 0.0.23 (#304e45c1, store vintage #ce5d0f30)`
- SQLite: system libsqlite3 3.45.1 (FTS5 enabled)
- Build: `blood build --release` (native)

Constraint method (1 vCPU / 512 MB):
- CPU: `taskset -c 0` (pin to 1 CPU) + `systemd-run --user --scope -p CPUQuota=100%`
- Memory: `systemd-run --user --scope -p MemoryMax=512M` (cgroup memory max)
- Wall/RSS: `/usr/bin/time -v` for peak RSS and elapsed; process also reports `/proc/self/status` VmRSS/VmHWM at key points.

Cold start:
- "Cold query" = fresh process opens existing DB and runs one FTS query (5 runs, taskset -c 0).
- "End-to-end demo" = fresh process creates DB, ingests fixture+100-lib corpus, resolves, queries, runs 200-query bench.

Query latency:
- 200 iterations, 10 mixed queries, round-robin, BM25 top-5, measured with millisecond wall clock inside the process (`std.time.wall_ns`).
- Reported min/p50/p95/p99/max/avg. Sub-millisecond latencies appear as 0ms due integer-ms timer resolution (limitation).

## Results (constrained: 1 CPU, 512 MB)

### End-to-end demo (fresh process, 100-library synthetic corpus)

| Metric | Value |
|---|---:|
| DB open | 10 ms |
| Schema init | 2 ms |
| Small fixture ingest (12 chunks) | 1 ms |
| RSS after schema (idle/ready proxy) | 4020 kB |
| RSS after small ingest | 4312 kB (HWM 4312 kB) |
| Synthetic 100-lib ingest (100 libs, 1200 chunks) | 86 ms |
| RSS after synthetic ingest | 5004 kB (HWM 5004 kB) |
| RSS after 200-query bench | 5132 kB (HWM 5132 kB) |
| Peak RSS (/usr/bin/time, constrained) | 5456 kB |
| Total wall (ingest+resolve+query+bench) | 190 ms |
| DB file size | 655360 bytes (640 KB) |

### Query latency (200 iterations, mixed queries, top-5 BM25)

| Metric | Value |
|---|---:|
| Iterations | 200 |
| min | 0 ms (sub-ms) |
| p50 | 0 ms (sub-ms) |
| p95 | 1 ms |
| p99 | 2 ms |
| max | 2 ms |
| avg | 0 ms (sub-ms) |

### Cold query (fresh process, prebuilt small DB, 5 runs)

| Run | elapsed (/usr/bin/time) | max RSS |
|---:|---:|---:|
| 1 | 0.00 s | 3844 kB |
| 2 | 0.00 s | 3848 kB |
| 3 | 0.00 s | 3904 kB |
| 4 | 0.00 s | 3820 kB |
| 5 | 0.00 s | 3904 kB |

## Gate assessment

| Gate | Target | Result | Status |
|---|---|---|---|
| Idle RSS | <100 MB | ~4.0 MB after schema (5.3 MB peak during demo) | Pass (this prototype/corpus) |
| Cold start | <1 s | 0.00 s cold query; 0.19 s full demo wall | Pass |
| p95 query | <300 ms | 1 ms (200 queries, 1212-chunk corpus) | Pass (this prototype/corpus) |
| 1 vCPU / 512 MB for ~100 libraries | fits | ran under taskset -c 0 + MemoryMax=512M; peak 5.5 MB RSS | Pass (this prototype/corpus) |

## Storage / embedding comparison (from research + prototype evidence)

| Option | Evidence | Verdict for v1 |
|---|---|---|
| Stock SQLite + FTS5/BM25 via narrow FFI (used) | Worked in Blood prototype; real BM25/snippet/ranking; small binary/RSS; WAL mode. | Best viable path now for ranked search. |
| Pure-Blood bsqlite | Research: supports FTS5 tables but cannot call bm25()/rank/snippet(); cannot load vec0; WAL frame cap/write limits. Not used in this benchmark because package not present in local toolchain share and ranking functions unavailable. | Good for pure-Blood storage experiments; not enough for BM25-ranked query path today. |
| FTS-only (no vectors) | Fast and tiny for this corpus; BM25+snippet gives usable citations. | Recommended default. |
| sqlite-vec (brute force) | Research: 33ms p95 at 24k float32 vectors, 137ms at 100k; extension load simple; needs stock SQLite path. Not measured in this Blood prototype. | Optional, only after FTS baseline and only behind stock SQLite FFI. |
| Local embeddings (llama.cpp bge-small Q8_0) | Research: 75MB idle RSS, 31.5ms query p95, ~4.2 chunks/s indexing, 124ms startup. | Best local embedding runtime candidate, but keep out of API process. |
| ONNX MiniLM / Model2Vec Python | Research: faster indexing but >100MB RSS (ONNX 181MB, Model2Vec 134MB). | Avoid as resident in-process option for 100MB gate. |

## Bottlenecks / go-no-go risks

- **BM25 in Blood**: pure-Blood bsqlite lacks bm25()/rank/snippet; stock SQLite FFI is needed for ranking. Risk: FFI surface must stay narrow and portable.
- **Corpus scale caveat**: this prototype measured 1212 chunks / 103 libs, not 24k chunks. Research shows FTS5 p95 ~35ms at 24k chunks (still under 300ms), but we did not reproduce that exact 24k corpus inside the Blood binary.
- **Query parsing**: raw FTS5 MATCH syntax is unsafe; prototype uses a minimal sanitizer and loses some intent ("nextjs" vs "next.js" tokenization). Needs a proper query parser.
- **Integer-ms timer**: sub-ms latencies reported as 0ms; use higher-resolution timing for production benchmarks.
- **Result-count return bug**: demo printed query result rows/citations correctly but the returned count label showed 0 due a loop-binding bug in the prototype code path; fixed in code structure is still simple and should be cleaned up before any reuse.
- **FFI safety**: shim casts u64 handles, uses SQLITE_TRANSIENT, no hardened error/size limits beyond basic buffer caps; throwaway only.
- **No concurrent writer/read benchmark**: single-process demo only.
- **No vector/embedding runtime in Blood**: embeddings require sidecar/FFI and are not part of this prototype.

## Known limitations / blockers

- Did not measure a 24k-chunk corpus inside the Blood prototype binary (only 1212 chunks). Research data covers 24k FTS5/vec/embedding measurements.
- Did not run bsqlite BM25 path because bsqlite ranking functions are unavailable (per research) and bsqlite package was not in local toolchain share; used stock SQLite FFI path instead.
- Did not measure vector search or embeddings in Blood (no runtime in Blood; out of scope for this throwaway).
- Did not run under a real 512MB VM; used cgroup MemoryMax=512M + taskset 1 CPU on a larger host.
- Did not implement production ingestion adapters (Firecrawl/Git/registry/OpenAPI); corpus was local deterministic fixture + synthetic generator.
