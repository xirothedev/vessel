# V1 ingestion pipeline, queueing, and operations semantics

Vessel v1 runs ingestion and indexing as persistent, backend-neutral jobs behind
the database adapter from [ADR-0004](0004-storage-backend-strategy.md). The
pipeline avoids the docs-server failure modes (auto-index stampede, ambiguous
jobs, unbounded crawls, missing fairness, weak observability) while using the
deployment's configured resource budget as fully as possible rather than
imposing fixed low concurrency caps. This ADR records the pipeline, queue,
resource-budget scheduling, dedupe, job states, operator controls, embedding
recovery, and observability contract for
[#11](https://github.com/xirothedev/vessel/issues/11).

## Pipeline stages and ownership

Each ingestion request flows through these stages:

`request/status` -> `resolve/normalize` -> `enqueue + coalesce` ->
`discover` -> `fetch/crawl` -> `normalize/extract` -> `dedupe` ->
`chunk` -> `persist snapshot` -> `index/optional embedding`.

Ownership boundaries:

- **API/CLI/web/admin** create jobs and read job status; **MCP v1 is read-only**
  per ADR-0003 and never exposes ingestion. MCP read calls return `preparing`
  with `retryAfterSeconds` when indexing is not ready.
- **Resolver** resolves library IDs, aliases, and versions; it does not crawl or
  mutate snapshots.
- **`packages/ingest`** owns source adapters, normalization, deterministic
  metadata/OpenAPI extraction, crawl budgets, and layered dedupe. Firecrawl is an
  implementation detail behind the crawler boundary and an external optional
  sidecar on a trusted loopback/private URL.
- **Scheduler/worker** owns queue claiming, leases, fairness, priority,
  concurrency, polling, cancellation, retries, and job statuses. API/MCP request
  paths never run unbounded fetches or indexing.
- **Storage adapter** persists normalized records, snapshots, job rows, queue
  entries, and retry metadata. Backend-specific locking/claiming/transaction
  primitives live in the Postgres and custom SQLite adapters.
- **Search** consumes only deduplicated normalized chunks. **Embedding
  provider** is an optional worker/sidecar dependency and never an API-process
  dependency.

The core v1 queue uses the storage adapter; no Redis/RabbitMQ dependency is
required for Vessel's own queue. Firecrawl keeps its own internal queue as an
external crawler service.

## Resource-budget scheduling, queue, and backpressure

- Per-deployment resource limits are explicit configuration: CPU quota, memory
  budget, worker concurrency, DB connection/pool budget, disk/network budgets,
  and optional queue capacity. Concrete default resource-limit profiles and
  process shape are set per deployment in
  [ADR-0008](0008-deployment-topology-operator-workflows.md).
- The scheduler is **work-conserving**: given the configured limits, it uses the
  available resources to maximize throughput and fastest useful completion. It
  does not hardcode conservative caps such as "two active jobs" or "100 queued
  jobs." Concurrency per stage is derived from the configured resource budget
  and measured per-stage cost:
  - CPU-heavy stages (parse, chunk, index, embedding) can run in parallel up to
    the available CPU/memory budget;
  - network/I/O-bound stages (discovery, fetch/crawl, polling) can run
    concurrently within memory, connection, disk, and queue budgets;
  - a 1 vCPU / 512 MB self-host deployment uses its full budget; a larger
    hosted/Postgres deployment scales concurrency from its limits.
- Backpressure applies only when configured resource limits, storage capacity,
  or optional queue capacity are reached. Admission returns structured
  `queue_full`/`resource_limit`/`rate_limited` with `retryAfterSeconds`
  rather than growing without bound or silently dropping work. Queue depth,
  active jobs, lease age, and resource use are observable.
- Workers claim jobs through the database adapter's lease/claim primitive,
  heartbeat while running, and return expired leases to the queue up to the
  configured attempt policy. Transient source/network failures retry with
  exponential backoff and jitter (initial default 3 attempts, configurable per
  deployment/backend); validation, robots, and path-policy failures are terminal
  and non-retryable.

## Priority and fair-share

- Priority classes: explicit user/operator ingestion > scheduled
  refresh/auto-index > bulk background reindex/embedding.
- Hosted multi-tenant scheduling applies weighted fair-share per tenant
  (default equal weights), round-robin/aging anti-starvation, and
  operator-configurable per-tenant active/queued limits. Priority and fairness
  constrain work-conserving scheduling; they do not impose fixed low global
  caps.
- Bulk seed/operator jobs run at lower priority and may be scheduled for a
  window; they do not consume interactive slots ahead of user work. The free
  tier cannot create private ingestion jobs; shared public-catalog ingestion is
  operator-managed.

## Coalescing, dedupe, and cancellation

- Coalescing/idempotency key: `(tenant_scope, library_id, canonical_source_locator, version_or_ref, profile)`. An active job for the same key is reused and returns the same job ID with `coalesced: true`.
- An explicit `force`/refresh may supersede an older job: queued jobs are marked `superseded`; running jobs are cancelled cooperatively and end terminal `superseded` after cleanup. Previously committed snapshots remain usable until a new snapshot commits.
- Dedupe layers: job coalescing; URL canonicalization; normalized content
  hashes; cross-source provenance aliases (keeping the highest-quality
  representation); cross-version content is never silently merged (store both
  versions and link `content_equivalent_to`); OpenAPI normalized-spec hashes
  plus `(method, path, operationId)` fingerprints.
- Cancelling a queued job is immediate and ends terminal `cancelled`. Cancelling a running job is cooperative: stop retries, cancel an active Firecrawl crawl via `DELETE /v2/crawl/:id` when applicable, and end terminal `cancelled` after cleanup.
- Cancelled running jobs retain already committed pages in a partial snapshot/result carrying a cancellation reason; unchanged content hashes can be reused on a later run. Explicit cancellation never ends in terminal `partial`; terminal `partial` is reserved for jobs stopped by an early-stop/profile rule or that finish with some failed work.

## Crawl profiles and early-stop rules

Named crawl profiles are versioned configuration:

- `quick`: 10 pages per version, depth 1, prefer `llms.txt`/sitemap/targeted
  scrape.
- `default`: 100 pages per version, depth 2, `sitemap: include` for crawl and
  `sitemap: only` for initial map discovery.
- `deep`: explicit operator opt-in only, up to 500 pages and depth 4; larger
  hard-cap overrides require explicit operator permission and audit.
- Custom overrides are allowed within the 500-page hard cap unless an audited
  operator override applies.

Firecrawl profiles keep conservative defaults: no subdomains/external links, `crawlEntireDomain: false`, `includePaths` anchored to the docs/version prefix, targeted `excludePaths` (auth, search, admin, blog, pricing, login, and marketing pages), `ignoreQueryParameters: true` so query-parameter variants/permutations are neither generated nor followed, similar-URL dedupe, `markdown + links`, `onlyMainContent: true`, and respect robots rules. Per-crawl `maxConcurrency: 1` applies with a 1-second delay, 20-30 second scrape timeout, and default 5-minute active crawl wall-clock budget per version (queue wait excluded and governed by admission controls). Early-stop rules: page/profile cap with remaining candidates, 50% consecutive failure rate, content-saturation ratio after a minimum sample, and repeated redirects. Stopping early due to an early-stop/profile rule records terminal `partial` with a reason; completing the planned source set records `completed`. Operator cancellation follows the cancellation rule above and ends terminal `cancelled`.

## Job state machine, status, and credits

- Active states: `queued`, `running`.
- Terminal states: `completed`, `partial`, `failed`, `cancelled`, `superseded`.
- Transitions are explicit:
  - `queued -> running`;
  - `queued -> cancelled` or `queued -> superseded`;
  - `running -> completed | partial | failed | cancelled | superseded`;
  - `running -> queued` on transient failure or expired lease while attempts remain (increments attempt and sets backoff);
  - `running -> failed` when attempts are exhausted, including lease expiry.
- Terminal states are immutable. Operator `retry` of a `failed` or `partial` job creates a new job (new ID, `retry_of` reference, fresh attempt budget) rather than resurrecting the terminal job.
- No ambiguous pending/accepted-wait/deadline states; details are carried in structured error/partial reasons.
- Status responses include job ID, state, stage, progress (discovered, fetched,
  succeeded, and failed pages; chunks; bytes), attempt, timestamps, retryable
  flag, sanitized error code/message, partial reason, coalesced flag, and
  optional snapshot reference.
- MCP maps `queued`/`running` jobs with no usable indexed data to `preparing` with `retryAfterSeconds`; existing active snapshots remain queryable while a refresh job runs.
- Credits follow ADR-0002: only successful committed units are charged;
  failed/cancelled/superseded unfinished work is free; partial jobs charge only
  successfully committed units. Per-unit constants remain benchmarked and
  versioned.

## Operator controls

- `estimate`/dry-run returns the normalized source plan, planned pages/depth/
  profile, caps, and estimated credits without creating a real job.
- `pause` stops leasing new jobs; running jobs continue unless separately
  cancelled; queued jobs remain persisted; new submissions return
  `queue_paused` + `retryAfterSeconds`.
- `resume` re-enables leasing and submission handling.
- `drain` rejects new submissions with `queue_draining`, stops leasing queued
  jobs, lets running jobs finish, and then idles the worker; queued jobs remain
  persisted for the next start.
- `cancel` cancels one job; `bulk-cancel` cancels queued and cooperatively cancels running jobs matching a filter (tenant/library/source/state) and returns counts; `retry` creates a new job (new ID, `retry_of` reference, fresh attempt budget) for a failed/partial job.
- Hard-cap/deep-profile overrides and bulk operations require operator
  authorization and audit records.

## Embedding recovery, retry, and fallback

- Embeddings and related model/runtime services are optional worker/sidecar
  capabilities. Lexical BM25 retrieval and ingestion never depend on them, and
  query paths fall back to BM25 when embedding is unavailable.
- On embedding connection/model/runtime failure, affected chunks/batches are
  retained in a **durable standard retry queue** backed by the same storage
  adapter/queue infrastructure (`embedding_pending` state) with content hash,
  chunk ID, model revision, attempts, and last error. They are not dropped or
  permanently failed.
- Immediate retries use exponential backoff + jitter (configured deployment default: up to 3 rapid attempts), then items remain in the deferred retry queue with a capped/longer backoff for periodic reattempts until the provider recovers, the item succeeds, or an operator cancels it.
- A per-provider/deployment circuit breaker opens after 5 consecutive failures, cools down for 60 seconds (configured deployment default), and probes half-open; while open, the durable queue retains pending work. Metrics/logs expose queue depth, retry counts, and circuit state.
- When the embedding/model service returns, the worker automatically drains
  the retry queue. Enqueue/drain is idempotent by content hash + model revision;
  duplicate pending entries coalesce; batch progress is checkpointed and
  resumable.
- Model revisions are stored; changing model enqueues a background re-embedding
  job in the standard queue, keeps old vectors until new vectors are complete,
  and ignores stale model revisions on query.

## Structured logs, metrics, and health

- Structured JSON logs include timestamp, level, event, tenant/scope, job ID,
  attempt, library ID, source type, profile, stage, state, outcome, error code,
  duration, page/chunk/byte counts, queue depth, and lease age. Raw docs,
  queries, secrets, tokens, and sensitive URLs/paths are never logged; URLs/paths
  are sanitized per telemetry/privacy policy.
- Metrics via `pkg/metrics` (Prometheus/OpenMetrics): queue depth by
  priority/tenant, active jobs, job counts by state/outcome, queue-wait/job/stage
  duration histograms, page success/failure counts, coalescing/dedupe hits,
  lease-expiry/heartbeat failures, embedding pending-queue depth/retries/circuit
  state, and error counts by code.
- Health endpoints expose liveness and readiness for the database adapter,
  queue/worker heartbeat, and optional Firecrawl/embedding dependencies with
  independent status. Admin diagnostics expose queue, worker, and recent-job
  state.

## Consequences and follow-ups

- Contract and integration tests cover Postgres and custom SQLite adapters: claim/lease/heartbeat/expiry, transient-failure/lease requeue and attempt exhaustion, operator retry as a new job, coalescing, priority/fair-share, pause/drain/resume, cancel/bulk-cancel and superseded cancellation outcomes, crash recovery, configured resource-budget utilization, crawl early-stop and cancellation state, job states, and durable embedding-queue recovery.
- Concrete schema/migrations/snapshot/chunk/retrieval details and search-stack benchmarks belong to [#12](https://github.com/xirothedev/vessel/issues/12); composition/codemod content belongs to [#13](https://github.com/xirothedev/vessel/issues/13); deployment/resource-limit profiles, worker process shape, optional sidecar configuration, and the hosted resource budget are fixed in [ADR-0008](0008-deployment-topology-operator-workflows.md).
- Fixed low concurrency/queue caps were rejected in favor of resource-budget
  scheduling that uses deployed capacity up to its limits; an external
  Redis/RabbitMQ queue was rejected for the core v1 queue to keep self-host
  lightweight, while Firecrawl remains an external optional crawler.
