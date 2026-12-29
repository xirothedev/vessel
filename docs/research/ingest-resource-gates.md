# Ingest resource-gate and backpressure evidence (#28 / PR #39)

Date: 2026-12-29
Environment: Linux xiroserver 7.0.0-56-generic #56~24.04.1-Ubuntu SMP x86_64 (self-host Linux), bun 1.5.0, blood 0.0.23 (#304e45c1).

## Commands

```sh
bun fmt --check . --log-level warn
git diff --check
bun run check
bun run test
bun run lint
blood check
blood test
blood lint
scripts/test-pg.sh
```

## Results

- `bun fmt --check . --log-level warn`: pass (all files formatted).
- `git diff --check`: pass.
- `bun run check`: pass (turbo tasks cached/success; `blood check` ok).
- `bun run test`: pass (Blood tests passed; no failures).
- `bun run lint`: pass (bun lint clean; `blood lint` 0 findings).
- `blood check`: ok.
- `blood test`: pass (all selected tests passed).
- `blood lint`: ok: 0 lint findings.
- `scripts/test-pg.sh`: pass (Postgres/Redis throwaway service suites passed).

## Resource/backpressure checks (code-level)

Verified by unit/contract tests:

- Queue-capacity admission/backpressure: `admission_allowed` / `backpressure_reason` / `resource_admission` / `backpressure_reason_full` return `queue_full` or specific limit reason when CPU/memory/IO/connection/queue limits are exceeded.
- Concurrency derivation: `max_concurrency`, `memory_concurrency`, `io_concurrency`, `connection_concurrency`, `stage_concurrency` derive from configured budget.
- Fair-share aging: `fair_share_slot` includes age bonus; empty tenant list returns empty string (caller guards).
- Queue lease/heartbeat/stale recovery/cancel/retry: covered by `packages/store/testing/contract_jobs.blood` and worker queue_drain tests using Store.Sqlite.
- Embedding pending durability/coalescing/model revision: covered by store contract embeddings tests and worker drain_embedding_pending test.

## Notes

No live provider accounts or secrets used. Firecrawl/embedding are contract/config boundaries with deterministic fakes. No apply/codemod/source-mutation path exists.

## Measured run (2026-12-29, Stage 2 runtime)

- Environment: Linux xiroserver 7.0.0-56-generic #56~24.04.1-Ubuntu SMP x86_64, bun 1.5.0, blood 0.0.23 (#304e45c1).
- blood check: ok.
- blood test: pass (ok listed=0 picked=166 executed=40 passed=166 failed=0 skipped=0 refused=0 cached=126).
- bun fmt --check . --log-level warn: pass.
- git diff --check: pass.
- bun run check: pass.
- bun run test: pass.
- bun run lint: blood lint advice only (needless_clone/unused_needs/unmarked_copy); bun lint clean.
- scripts/test-pg.sh: pass (ok listed=0 picked=166 executed=40 passed=166 failed=0 skipped=0 refused=0 cached=126).

### Stage 2 behavior evidence

- Supersede terminal semantics: running job supersede sets supersede_requested; heartbeat/claim-expiry close as terminal superseded (SQLite/PG).
- Controls: pause/resume/drain persisted in store queue_control_state (migration 0008, additive). Drain path checks control state before claiming.
- Control APIs: pause/resume/drain/cancel/bulk-cancel/supersede/retry require non-empty reason and record audit events; bulk cancel returns affected counts.
- Embedding: drain uses pending_embeddings_due + circuit breaker with durable defer/backoff (next_retry/attempts). Fake deterministic embedding provider; model revision configurable.
- local_dir: reads real files/directories under allowed roots (normalize+root checks); deterministic sorted names; falls back to payload when no readable docs found.
- Firecrawl: contract/config retains external sidecar base URL, timeout/wall-clock/concurrency/robots; no live network in tests.

### Gaps / follow-ups

- Full live Firecrawl HTTP crawl execution and richer local_dir symlink-escape proof remain limited.
- PG runtime drain/control tests exercised through test-pg.sh suites, not a dedicated long-running worker process benchmark.
- Metrics HTTP endpoint remains absent by design (worker has no public listener).
