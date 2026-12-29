# Ingestion resource gates (self-host, issue #28)

Measured on 2026-12-29 on this Linux worktree (dev host, Blood toolchain in PATH,
`/usr/bin/time -v`). Numbers are point-in-time and vary by machine/load; rerun commands to
reproduce.

## Reproducible commands + measured results

- `/usr/bin/time -v blood check`
  - max RSS: 36,164 kbytes (~35 MiB)
  - exit: 0
- `/usr/bin/time -v blood test` (full workspace, includes worker/ingest/store tests)
  - wall: 0:48.52, user: 171.96s, sys: 5.23s, CPU: 365%
  - max RSS: 1,629,088 kbytes (~1.55 GiB peak process RSS)
  - exit: 0 (after fixes; one earlier pre-fix run exited 1)
- `/usr/bin/time -v blood test 'all five source kinds ingest through queue with metadata'`
  - isolated case: passes; wall <1s after warm cache (suite context above)
- `/usr/bin/time -v blood test 'real tick path: failure defer backoff breaker half-open recovery and fusion'`
  - isolated case: passes; wall <1s after warm cache (suite context above)

Operation-level latency (deterministic local fixtures, no network): 5-kind ingest+drain E2E and
embedding-failure/recovery tick-path cases complete within the suite run above; no external HTTP.

## Code-level backpressure (enforced)

- Queue admission: bounded by `ResourceBudget.queue_capacity` and `resource_admission`.
- Per-job estimates: `ingest.estimate_job` (pages/depth/credits) carried as metadata.
- Concurrency caps: worker `max_ticks`/admission budget and DB `busy_timeout`/locked retries.
- Embedding drain is bounded by `limit` and circuit breaker; failures defer with backoff.
- Large ingestion work is queue-drained (no MCP ingestion trigger, no public HTTP listener).

## Gaps / not measured

- No production Firecrawl crawl throughput/latency (no live credentials/network in this gate).
- No long-running RSS/latency soak beyond test-suite peak RSS above.
- Hosted rate-limit gateway numbers are not measured in this workspace.
