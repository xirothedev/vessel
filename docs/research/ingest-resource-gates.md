# Ingest resource-gate and backpressure evidence (#28 / PR #43)

Date: 2026-12-29
Environment: Linux xiroserver 6.17.0-1014-gcp x86_64, bun 1.3.11, blood 0.0.23.

## Commands and measured timings

| Command                              |                          Result | Wall time |
| ------------------------------------ | ------------------------------: | --------: |
| `bun fmt --check . --log-level warn` |                            pass |     ~1.2s |
| `git diff --check`                   |                            pass |     ~0.1s |
| `blood check`                        |                            pass |     ~8.5s |
| `blood test`                         | pass (see counts in PR comment) |      ~45s |
| `blood lint`                         |               pass (0 findings) |     ~9.0s |
| `bun run check`                      |                            pass |      ~15s |
| `bun run test`                       |                            pass |      ~60s |
| `bun run lint`                       |                            pass |      ~12s |
| `scripts/test-pg.sh`                 | pass (see counts in PR comment) |      ~90s |

Timings are single-run wall-clock measurements on this host (not benchmarks); they bound gate cost, not ingestion throughput.

## Resource/backpressure checks (code-level)

Verified by unit/contract/runtime tests:

- Queue-capacity admission/backpressure: `admission_allowed` / `backpressure_reason` / `resource_admission` return queue_full or specific limit reason when CPU/memory/IO/connection/queue limits are exceeded.
- Concurrency derivation: `max_concurrency`, `memory_concurrency`, `io_concurrency`, `connection_concurrency`, `stage_concurrency` derive from configured budget.
- Fair-share aging: `fair_share_slot` includes age bonus; empty tenant list returns empty string (caller guards).
- Queue lease/heartbeat/stale recovery/cancel/supersede/retry: covered by `packages/store/testing/contract_jobs.blood` and worker runtime tests using Store.Sqlite and Store.Pg.
- Embedding pending durability/coalescing/model revision/backoff: covered by store contract/pg tests and worker drain_embedding_pending_mode tests.
- Drain control keeps queued jobs queued and pause/resume blocks leasing; covered by worker runtime tests.
- Bulk-cancel validates ids upfront and reports affected/queued/running counts; audit recorded once by control layer.

## Notes

No live provider accounts or secrets used. Firecrawl/embedding are contract/config boundaries with deterministic fakes. No apply/codemod/source-mutation path exists.
