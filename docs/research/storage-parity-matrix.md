# Storage parity matrix: SQLite and Postgres

Both adapters run the shared contract suite (`packages/store/testing/contract*.blood`, `run_contract()`), the ID-free parity view (`testing/parity.blood`, compared in `pg/pg_tests.blood`) and the ranked retrieval comparison (`packages/search/parity_tests.blood`). Run Postgres suites with `scripts/test-pg.sh`; without `VESSEL_TEST_PG_URL` they print `SKIPPED` lines.

## Identical behavior (asserted equal)

| Area | Evidence |
| --- | --- |
| Migrations 1..6, checksums, gap/too-new/edited-migration failures | `contract_migrations` on both |
| Tenant scoping, unique keys per scope, own-private-over-public | `contract_tenancy` |
| Snapshots: copy-on-write counts, atomic pointer, partial rule, injected faults | `contract_snapshots` |
| Alias resolution precedence and append-only revision history | `contract_aliases`, `parity_view` |
| Lexical retrieval: filters, active-snapshot-only, version rules, shadowing, citations | `contract_retrieval`, `parity_view` |
| Embeddings, pending markers, stale model revisions | `contract_embeddings` |
| Dependents: visibility, kinds, version filter, cursor paging | `contract_dependents`, `parity_view` |
| Code index: commit binding, unindexed reasons, diff inputs | `contract_code_index`, `parity_view` |
| Queue: coalescing, leases, retries, cancellation | `contract_queue` |
| Database-level immutability of committed rows | `contract_immutability` |
| Retrieval order after final ranking | `search/parity_tests.blood` (see the `routes` row below) |

## Intentional differences

| Area | SQLite | Postgres | Why |
| --- | --- | --- | --- |
| Lexical scorer | FTS5 `bm25()` through the read-only FFI seam | `ts_rank_cd` (flags 33: length-normalized, `rank/(rank+1)`), equal weights, scaled by 100000 into `bm25_milli` | `bm25()` does not exist in Postgres. Absolute scores differ; only orders are compared. |
| Degenerate small corpora | BM25 is 0 for both chunks of the two-chunk `routes` fixture, so the order comes from title and page-kind signals (`api/config.md` first) | `ts_rank_cd` still separates them (`docs/routing.md` first) | The parity test compares that query as a set and every other query in order. |
| Identifier and path terms | Quoted `unicode61` terms | Same, plus trigram-indexed `ILIKE` on chunk headings and document paths for terms with punctuation | `pg_trgm` is available; bsqlite has no trigram tokenizer. |
| Glob prefilter | `GLOB` | `LIKE` with escaped wildcards | Both only over-match; the exact match runs on returned paths. |
| Row-level security | none (single owner, application authorization) | `FORCE ROW LEVEL SECURITY` on every tenant-owned table, plus `tenants`, `search_cache` | Defense in depth for hosted multi-tenancy. `Capabilities.row_level_security`. |
| `count_rows` | all rows | rows visible to the public scope | No connection sees every tenant under forced RLS. Used only by diagnostics and contract checks that run before tenant rows exist or compare before/after. |
| Immutability triggers | row-level `RAISE(ABORT)` | statement-level `vessel_immutable()` (also rejects `TRUNCATE`, and an UPDATE or DELETE matching no row) | Stricter in Postgres. |
| Pre-migration backup | file copy beside the database | none: operator hook (`Backup.Pg`); `Capabilities.pre_migration_backup` is false | A logical dump needs external tools and credentials. |
| Concurrency | one writer; `BEGIN IMMEDIATE` claims | many writers; `FOR UPDATE SKIP LOCKED` claims; advisory locks on snapshot commit, activation and alias revisions | Postgres adapter owns the dialect gap. |
| Connection model | file handle per operation | one connection and transaction per operation, scope context set per transaction | Keeps every read inside a scoped transaction. A pool is future work. |
| Backup | WAL checkpoint plus file copy | `pg_dump --format=custom` plus metadata sidecar, `pg_restore --clean --single-transaction` | No `VACUUM INTO` in bsqlite. |
| Managed snapshot, PITR | not applicable | operator argv hooks; `StoreError.Unsupported` until configured | Never silently succeeds. |
| Cache providers | in-process LRU (pure trait) | `CacheStore.Pg` (`search_cache` under RLS) and `CacheStore.Redis` | Networked caches need host I/O, which traits cannot declare. |
| Timestamps and flags | `TEXT` and `INTEGER` | UTC `TEXT` and `SMALLINT` | Keeps one SQL text for most statements (`?N` translated to `$N`). |

## Roles in the test harness

`scripts/test-pg.sh` creates a throwaway database, an owner role with `BYPASSRLS` (migrations, `REINDEX`, `pg_dump`) and a non-owner application role without it, runs `blood test` with `VESSEL_TEST_PG_URL`, `VESSEL_TEST_PG_APP_URL`, `VESSEL_TEST_PG_APP_ROLE` and (when `redis-server` exists) `VESSEL_TEST_REDIS_URL`, then drops everything. Passwords are random and live only in that process. Each test works in its own schema (`vt_<name>`) of that database.
