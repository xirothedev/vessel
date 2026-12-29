# Storage and search backend strategy: pluggable adapters, Postgres cloud, and custom SQLite

Vessel v1 supports pluggable database backends rather than hard-coding one
database engine. Hosted cloud requires **PostgreSQL** to handle high
concurrency and very large data volumes. Self-host/local deployments default to
a **SQLite backend customized from bsqlite**, with Postgres available as an
optional self-host backend. This supersedes the SQLite-only hosted database
choice in [ADR-0002](0002-v1-cloud-subscription.md) and extends the
SQLite/FTS5 research in
[storage-retrieval.md](../research/storage-retrieval.md); that research remains
the measured baseline for the lightweight SQLite mode.

## Database adapter architecture

- `packages/store` defines one storage/repository contract and a database
  adapter boundary. Domain code (ingestion, resolver, search, API, MCP, admin,
  worker) writes through the adapter and does not need to be rewritten for each
  database backend.
- Each backend adapter owns its schema/migrations, SQL dialect translation,
  transaction and isolation behavior, locking/queue primitives, tenant
  filters, backup/restore hooks, and backend-specific retrieval/indexing
  features.
- If a database lacks a required feature, the gap is implemented manually in
  that database's own adapter (for example a custom extension, FFI shim, or
  backend-specific SQL), not leaked into shared domain logic.
- A shared contract test suite runs against every supported backend, with a
  parity matrix documenting backend-specific behavior. Tests cover the same
  ingestion, resolution, query, pagination, tenancy, backup, and failure
  scenarios on each adapter.
- The database backend is selected by deployment configuration, not per
  request or per tenant. Hosted cloud **must** use Postgres for v1, which
  remains the stable hosted transactional backend; if future evidence requires
  another backend, migration happens through this adapter boundary rather than
  domain rewrites. Self-host/local defaults to custom bsqlite-based SQLite and
  may be configured to use Postgres when scale or operational preference
  requires it. Cloud does not use SQLite as its primary backend.

## Supported backends

### Postgres: hosted cloud required, optional self-host

- Hosted v1 uses one shared Postgres database with a shared public schema plus
  tenant-scoped private rows. Private rows carry `tenant_id`, and every
  private query, index, job, cache entry, and credential lookup enforces tenant
  authorization.
- Postgres Row Level Security is a defense-in-depth layer on top of required
  application authorization. Schema/index design supports partitioning or
  focused indexes by `tenant_id`, `library_id`, and version as data volumes
  grow. V1 remains single-region, with no multi-region or sharding commitment.
- The Postgres adapter owns Postgres full-text/ranking/indexing choices,
  extensions, migrations, queue/locking primitives, and any missing features
  implemented in the adapter.
- Hosted Postgres has its own resource budget for database, API, and worker
  processes; the `1 vCPU / 512 MB` local gate is not assumed to cover the
  whole Postgres stack. The concrete budget and deployment service shape are
  set in [ADR-0008](0008-deployment-topology-operator-workflows.md).
- Backups remain daily encrypted off-host with 30-day retention, RPO <= 24
  hours, RTO <= 1 business day, a restore runbook, and quarterly restore tests
  per ADR-0002.

### Custom SQLite from bsqlite: self-host/local default, optional self-host

- The SQLite backend uses the pure-Blood `bsqlite` core as its base. Where
  bsqlite lacks required capabilities (currently FTS5 `bm25()`/`rank`/
  `snippet()`, loadable vector extensions, and other gaps identified during
  implementation), the SQLite adapter keeps a narrow, explicit FFI seam or
  extends bsqlite where feasible. The goal is a customized SQLite backend
  derived from bsqlite, not a dependency on an unrelated SQLite client.
- The FFI surface stays narrow and portable, is documented per feature, and is
  isolated behind the SQLite adapter so other backends are unaffected.
- The lightweight self-host/local SQLite mode keeps the resource gates:
  `<100 MB` idle RSS, `<1 s` cold start, p95 query `<300 ms` locally, and
  `1 vCPU / 512 MB` for about 100 libraries. SQLite file layout, WAL
  checkpoints, migrations, and backup/restore stay inside the adapter.
- Backend feature parity is not assumed. For example, lexical ranking uses
  FTS5/BM25 on SQLite and the Postgres adapter's full-text/ranking primitives on
  Postgres; shared ranking logic consumes normalized candidate/score data from
  the adapter.

## Search engine stacks

- Search/retrieval stays behind the `packages/search` boundary (query
  normalization, candidate retrieval, ranking, snippets, optional vectors),
  separate from storage so multiple backends and retrieval methods can be
  evaluated without changing domain code.
- During construction, Vessel may maintain **multiple search-engine stacks**
  behind the same interface to measure quality, latency, RSS, cold start,
  disk usage, concurrency, large-corpus behavior, and cost. Candidate stacks
  include SQLite FTS5/BM25, Postgres full-text/ranking (or an approved
  extension), and optional vector/external-search adapters where justified.
- Candidate stacks are evaluated on deterministic fixtures plus representative
  and large synthetic corpora (including the ~100-library/24k-chunk baseline
  and larger scale probes) with fixed query sets. Measurements are recorded
  before one default stack per backend/deployment profile is chosen.
- Once evidence selects the most effective stack, redundant experimental
  stacks are removed from the shipping footprint and their benchmark record is
  kept. Experimental stacks are not production dependencies until measured and
  selected.
- Lexical BM25-style retrieval must work without an external model or search
  daemon. Embeddings/vector ranking remain optional worker/sidecar capabilities
  per the storage research until evaluation shows they improve retrieval.

## Consequences and follow-ups

- [#12](https://github.com/xirothedev/vessel/issues/12) decides the concrete
  schema, migrations, chunk/metadata layout, retrieval/ranking parity,
  search-stack benchmark plan and selection, and backup/restore details across
  Postgres and custom SQLite.
- [#11](https://github.com/xirothedev/vessel/issues/11) defines queue,
  admission, dedupe, scheduling, and worker semantics without leaking
  SQLite-only single-writer assumptions into Postgres; backend-specific
  locking/queue primitives live in the adapter.
- Deployment configuration, secrets, migration orchestration, connection/TLS
  handling, Postgres service shape, and the separate hosted resource budget are
  fixed in [ADR-0008](0008-deployment-topology-operator-workflows.md).
- The existing prototype and research prove only the SQLite/FTS5 path; ADR-0006
  records the shared schema and default lexical BM25 ranking, while Postgres and
  alternate search-stack performance remain benchmarked follow-ups before any
  non-FTS stack is selected as default.

## Implementation status and benchmark outcome (#27)

Implemented: `Store.Sqlite` and `Store.Pg` behind one contract with a shared contract and parity suite. The SQLite self-host gates (`<100 MB` idle RSS, `<1 s` cold start, p95 `<300 ms`, `1 vCPU / 512 MB`, about 100 libraries) were measured and pass with wide margins; see [storage-benchmarks.md](../research/storage-benchmarks.md). FTS5/BM25 is the SQLite lexical stack and Postgres FTS plus trigram is the Postgres stack, so no alternative search stack is selected and none ships. The decision above is unchanged.
