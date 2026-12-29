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

## Measured run (2026-12-29, Stage 1 runtime)

- Environment: Linux xiroserver 7.0.0-56-generic #56~24.04.1-Ubuntu SMP x86_64, bun 1.5.0, blood 0.0.23 (#304e45c1).
- `blood test` (full workspace): `ok listed=0 picked=157 executed=31 passed=157 failed=0 skipped=0 refused=0 cached=126`.
- `bun run check`: turbo 4 successful (4 cached), blood check ok.
- `bun run test`: turbo 2 successful (2 cached), blood tests pass.
- `bun run lint`: bun lint clean; blood lint warnings only (unwired public test APIs in worker).
- `scripts/test-pg.sh`: pass (throwaway Postgres/Redis; contract + parity + worker PG drain path).
- Backpressure/resource unit tests: admission/backpressure/concurrency/fair-share tests pass in `apps/worker/scheduler.blood`; worker run() stops on zero-budget admission (test proves backpressure stops admission).
- Runtime drain evidence: real queue->ingest->snapshot->activate path executes for all five source kinds (registry/docs_site/git/openapi/local_dir) with deterministic payload fixtures; stale-lease reclaim + retry semantics pass; embedding pending drain processes pending rows with model revision; daemon_loop stops on idle; Postgres runtime drain path passes under test-pg.sh.
