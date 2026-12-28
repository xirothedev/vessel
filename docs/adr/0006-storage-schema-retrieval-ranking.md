# V1 storage schema, retrieval, ranking, and pluggable service adapters

Vessel v1 uses a backend-neutral storage schema and adapter boundary so the
same domain behavior works across Postgres and custom SQLite while allowing
additional databases, search engines, caches, crawlers, extractors, embedding
providers, and AI providers to be selected per deployment. This ADR resolves
schema, snapshot, chunking, retrieval, ranking, migration, backup/restore,
cache, extraction-provider, and search-benchmark decisions for
[#12](https://github.com/xirothedev/vessel/issues/12). It builds on
[ADR-0004](0004-storage-backend-strategy.md) and
[ADR-0005](0005-ingestion-pipeline-queue.md), keeps the self-host/local resource
gates, and keeps the hosted transactional database on Postgres for v1 with a
later migration path through the adapter boundary.

## Service adapters and configuration

- Every replaceable service family sits behind a domain contract with a
  capability descriptor, configuration schema, health check, metrics, and
  secrets handling: storage/database, search/retrieval, cache, extractor,
  crawler, embedding provider, AI extraction provider, and optional future
  providers.
- Domain code depends only on those contracts. Provider-specific SQL, ranking
  primitives, locking, TTLs, model calls, retries, and missing capabilities live
  in that adapter, not in shared domain logic. Provider selection is per
  deployment, not per request or per tenant.
- Hosted cloud uses one shared Postgres database with a shared public schema and
  tenant-scoped private rows. Postgres is the stable v1 hosted transactional
  choice; the adapter boundary allows migrating to another backend later if
  measured operational or quality needs require it. Self-host/local defaults to
  custom SQLite from bsqlite and may optionally select Postgres.
- Multiple search-engine stacks and cache providers may coexist behind their
  contracts during construction for benchmarking. After evidence selects the
  best implementation per backend/deployment profile, redundant stacks are
  removed from the shipping footprint and the benchmark record is retained.
- Lexical BM25-style retrieval remains available without an external model or
  search daemon. Optional service providers must degrade cleanly when absent.

## Shared logical schema

The shared schema is expressed as logical tables with adapter-owned DDL,
indexes, partitions, and extensions. Internal numeric/UUID identifiers are
stable; canonical public IDs remain the ecosystem-prefixed slash IDs from
ADR-0003.

- **Tenants:** `tenants` stores tenant identity/scope, status, plan/config metadata, timestamps, and references to settings and credential metadata; raw secrets are not stored. Private rows reference a tenant, while shared public catalog rows use `tenant_id NULL`.
- **Tenancy and visibility:** private rows carry `tenant_id` and `visibility = 'private'`; shared public catalog rows use `visibility = 'public'` and `tenant_id NULL`. Application authorization runs on every private read and write, and Postgres RLS is a defense-in-depth policy using the request tenant context. Unique and coalescing indexes include tenant scope so public and private records cannot collide. Self-host single-owner mode keeps the same columns with a default local scope for parity.
- **Libraries and aliases:** `libraries` stores canonical ID, ecosystem, package name, display name, metadata, and latest-version pointer. `library_aliases` stores alias/package-name variants, alias kind, source/provenance, confidence, and canonical library reference. Resolution precedence remains canonical ID, exact alias/package name, then candidate ranking.
- **Package relationships:** `package_relations` stores edge source and target package/library references, relation kind (dependency, peer, optional, dev, conflict, compatibility), specifier, resolved version, ecosystem, source/provenance, and metadata for composition/upgrade use.
- **Sources and versions:** `sources` stores source kind (`registry`, `docs_site`, `git`, `openapi`, `local_dir`), raw and canonical locator, crawl profile, source-specific metadata, content validators, and provenance. `library_versions` stores raw and normalized version, version source, latest/prerelease flags, release date plus precision and source, resolved commit, registry/Git refs, docs URL, and extraction confidence. Crawl time, sitemap `lastmod`, HTTP `Last-Modified`, and file mtime are never stored as library release dates.
- **Snapshots:** `snapshots` stores immutable snapshot identity, library version, source-set/composition key, schema/extractor/chunker versions, completeness (`completed` or `partial`), reason/warnings, ingestion job reference, commit time, and activation metadata. `snapshot_documents` links snapshots to reusable documents/chunks copy-on-write by content hash, so unchanged content is not duplicated. `active_snapshots` is the atomic pointer per tenant scope, library, and version. Candidate and superseded snapshots are retained per configured rollback window and garbage-collected only after they are no longer active or referenced.
- **Documents and chunks:** `documents` stores normalized document metadata and Markdown/text, source provenance, canonical URL or relative path, title, description, language, page kind, section path, headings, raw/content hashes, fetched/last-modified metadata, extractor identifiers/versions, warnings, and confidence. `chunks` stores document reference, ordinal, heading path, documentation section, text, token count, content hash, character offsets, language, page kind, chunker version, and metadata. Exact duplicate chunk content is deduplicated by hash within a snapshot.
- **OpenAPI:** `openapi_specs` stores spec hash, OpenAPI/Swagger version, normalized `info`, servers, tags, security schemes, external docs, unresolved refs, extraction warnings, and raw-spec reference or hash within size caps. `openapi_operations` stores one row per operation with method, path, operation ID, summary, description, tags, deprecation, parameter names/locations, request-body media types and schema refs, response statuses/schema refs, security requirements, and an operation fingerprint.
- **Embeddings:** `embedding_models` stores provider/model name, revision, dimension, normalization, tokenizer revision, and metadata. Backend-specific vector storage is either a vector extension table/index or a normalized vector BLOB table keyed by chunk and model revision. Embedding rows are derived/rebuildable and are ignored when their model revision is stale.
- **Jobs and queue:** `ingestion_jobs` stores tenant scope, coalescing key, priority, queue control state, state/stage, progress counts, attempt and attempt budget, retryable flag, sanitized error/partial/cancellation reason, lease owner/expiry/heartbeat, timestamps, optional snapshot reference, and audit fields. `ingestion_job_attempts` records attempt history; `embedding_pending` stores durable idempotent pending/retry work keyed by content hash plus model revision, with chunk reference, attempts, `last_error`, `next_retry`, and resumable batch checkpoint per ADR-0005. Backend-specific claim/lease primitives use Postgres `FOR UPDATE SKIP LOCKED` row locking and SQLite short transactions with configured `busy_timeout`, not a domain assumption of single-writer SQLite.
- **Migrations and parity:** every adapter owns append-only numbered migrations recorded in `schema_migrations`, checks schema compatibility at startup, backs up before migration, and treats released migrations as forward-only. Rollback uses a backup/snapshot or a new forward migration, not automatic down migrations. A shared contract test suite and parity matrix run identical fixtures and scenarios across Postgres and custom SQLite, including FTS/ranking, transactions, tenant isolation, queue claim/lease, backup/restore, and failure behavior.

## Snapshot, versioning, and dedupe rules

- A snapshot is immutable once committed. New ingestion builds new document/chunk rows or reuses content-addressed rows, then commits snapshot membership atomically.
- A query reads only the active snapshot for the selected tenant scope, library, and version. An explicit version is never silently merged with another version; identical content across versions is linked through `content_equivalent_to` while both versions remain stored.
- A `completed` snapshot atomically becomes active. A `partial` snapshot activates automatically only when no active snapshot exists for that version; otherwise it remains a candidate that an operator may activate or retry. A cancelled running job retains committed pages (when any exist) as a partial snapshot carrying a cancellation reason and follows the same partial activation rule.
- The existing active snapshot remains queryable until a new snapshot commits; superseded snapshots are retained for the configured rollback window and garbage-collected once no longer active or referenced. Re-chunking happens only when document hash, extractor version, or chunker version changes.
- Dedupe layers from ADR-0005 map to stored hashes, canonical locators, alias/provenance records, `content_equivalent_to` links, and OpenAPI spec/operation fingerprints. Cross-source duplicates keep the highest-quality representation and provenance.

## Chunking and extraction policy

- V1 chunking is deterministic and structure-aware. Markdown/docs split on heading boundaries and preserve the full heading path, section path, language, page kind, and character offsets. Oversized sections split at paragraph, list, or table boundaries; default target is about 256 model tokens with a 512-token ceiling and no default overlap.
- OpenAPI produces one chunk per operation (method, path, summary, description, parameters, request body, responses, tag context) with the spec hash and operation fingerprint stored separately. Code chunks prefer symbol/declaration boundaries from available grammar data and fall back to deterministic paragraph/size boundaries. Release-note/release-change extraction follows the deterministic rules in [ADR-0007](0007-package-composition-upgrade-plan.md).
- **Deterministic extraction is authoritative.** Version, release date, document section, OpenAPI structure, release/change markers, and breaking-change evidence are extracted deterministically from registry/Git/OpenAPI/docs metadata and always retain raw provenance, extractor identifier/version, warnings, and confidence. No LLM output may overwrite those authoritative fields.
- **Cloudflare AI extraction adapter:** an optional `cloudflare-ai` extraction provider is supported for hosted cloud and explicitly configured deployments. Browser Run `/json` can extract fallback structured metadata from `url` or `html` using a prompt and JSON Schema; its default Workers AI model is `@cf/meta/llama-3.3-70b-instruct-fp8-fast`, and `custom_ai` supports ordered model fallback/BYO provider keys. Workers AI `toMarkdown` or Browser Run `/markdown` can convert HTML/PDF/image content to Markdown with CSS content selection; image conversion may invoke Workers AI models. Cloudflare AI is suitable for bounded fallback extraction/enrichment where deterministic extraction is missing or low confidence, not as the sole or authoritative extractor.
- AI extraction results are candidates: require strict JSON Schema and enum/length validation, record provider/model/prompt/schema versions, content hash, confidence, warnings, and raw provenance, treat page content as untrusted data with prompt-injection defenses, no tool or network access, and no instruction following from page content, and never treat model output as trusted citations or code. Cache by content hash plus provider/model/prompt/schema version, enforce per-page budgets/cost limits, retry with backoff/circuit breaker, and account for provider cost/credits per ADR-0002. Cloudflare's Workers AI data-usage terms state zero data retention/no training for standard inference, but Vessel still treats the provider as an external subprocessor, discloses it in privacy terms, and never sends secrets or private tenant content without configured consent. Self-host/local default extraction stays deterministic and works without Cloudflare credentials.
- Generative LLM use is not required for V1 core: no mandatory LLM summaries, query rewriting, reranking, chat synthesis, or codemod/plan generation in core API/MCP paths. Upgrade plan analysis follows the explicit user-side BYOK rules in [ADR-0007](0007-package-composition-upgrade-plan.md); other future LLM features must be optional provider plugins disabled by default. Embedding models are optional retrieval components, not generative LLM dependencies.

## Lexical retrieval, ranking, and resolution confidence

- V1 default retrieval is lexical BM25 behind the search contract. The SQLite adapter uses external-content FTS5 (`detail=full`, `columnsize=1`) with `porter unicode61` for English and `unicode61` for other languages, sync triggers, FTS snippets, and an optional trigram index for code identifiers or paths. The Postgres adapter uses generated `tsvector` columns with GIN indexes, language-appropriate text-search configurations, `ts_rank`/`ts_rank_cd`, and optional `pg_trgm` for identifier/path matching. Raw query text is parsed into safe terms/phrases and bound as parameters.
- Filters are pushed into storage before ranking: tenant/public visibility, library IDs, explicit version, active snapshot, language, and optional page kind. Exact version matches are preferred; docs/search may fall back to closest/latest only with an explicit warning per ADR-0003. Composition/upgrade never asserts compatibility from a fallback version.
- Ranking combines BM25 score with heading/title matches, exact identifier/code-token matches, documentation-section context, and page-kind signals. Language matching ranks matching-language snippets first without excluding other languages. Deterministic tie-breakers are heading/title match, exact identifier match, language match, release date, then chunk ordinal. Recency is only a tie-breaker or a release/changelog-intent signal and never overrides an explicit version filter.
- Candidate pool defaults are versioned constants (initial lexical pool 50, top-k 10) with opaque cursor pagination; benchmark results may adjust them. Library resolution has a conservative default: exact canonical ID or exact normalized alias/package-name match may auto-resolve; fuzzy matches return ranked candidates unless benchmarked confidence thresholds prove otherwise. Confidence thresholds, ambiguity margins, and score normalization are versioned and covered by tests.
- Optional hybrid retrieval keeps lexical results authoritative: if semantic retrieval is enabled and healthy, vector candidates are fused with lexical candidates using Reciprocal Rank Fusion (`k=60`), preferring lexical on ties and rejecting stale model revisions. If embedding/model service is unavailable, query returns BM25 results. Vector storage stays behind backend adapters (`sqlite-vec` or BLOB fallback on SQLite, `pgvector` or equivalent on Postgres), with all embedding work in optional workers/sidecars and durable retries in `embedding_pending` per ADR-0005.

## Search-stack benchmark plan, indexes, and Postgres scale

- Candidate search stacks behind the contract are: SQLite FTS5/BM25; Postgres built-in full-text search with GIN and optional trigram; optional hybrid lexical plus vector; and an approved external/extension adapter only if built-in stacks fail measured quality or latency goals.
- Fixed benchmark fixtures include the ~100-library/24k-chunk baseline and larger synthetic/representative corpora, with query sets covering API identifiers, prose questions, exact versions, sections, multilingual docs, tenant/library filters, empty/ambiguous cases, and concurrent reads with worker writes. Measure relevance/recall, p50/p95 latency, idle/peak RSS, cold start, disk size, ingest/index throughput, concurrency, large-corpus behavior, cost, and failure modes.
- Select the default stack per backend/deployment profile from recorded evidence; hosted cloud selects the best measured quality/efficiency implementation. Remove redundant experimental stacks after selection and retain benchmark records. Filtered FTS and vector validation must run before locking performance assumptions.
- Postgres indexes emphasize tenant/visibility, `(library_id, version_id)`, active snapshot, document/chunk foreign keys, content hashes, and search indexes. Large append-only tables such as documents, chunks, operations, jobs, and embedding pending rows may be partitioned by tenant/public scope, library, or time after benchmark evidence; partition choice is adapter-owned and never leaks into domain code. RLS policies and application filters are tested together.
- Self-host/local SQLite keeps the gates: `<100 MB` idle RSS, `<1 s` cold start, p95 query `<300 ms`, and `1 vCPU / 512 MB` for about 100 libraries. The design stays within them by using external-content FTS without a full in-memory index, lazy connections, bounded in-process cache, no resident embedding/model/search daemon by default, short read transactions, and optional/off-by-default vector and AI providers. Hosted Postgres has its separate resource budget fixed in [ADR-0008](0008-deployment-topology-operator-workflows.md).

## Query cache and service adapters

- Cache is a derived, non-authoritative cache behind a `cache` adapter contract: get/set/delete, tenant and snapshot invalidation, TTL, bounded size, metrics, and DB fallback on error. Cache keys include normalized query, filters, active snapshot IDs, tenant scope, ranking/search/schema/chunker versions, and permission scope; cache entries never cross tenant boundaries and expose only authorized data.
- Supported cache providers are native Blood in-process LRU (default self-host/local, bounded memory, process-local), Redis/Valkey adapter (optional distributed/multi-instance cloud caching), and a Postgres-backed cache/plugin adapter (optional tenant-scoped table or approved extension with TTL and invalidation). Cloud hosted selects the best measured provider; self-host may use native or optionally configure Redis/Postgres. No external cache is required for v1, and stale or unavailable cache must fall back to the database.
- Invalidate caches on snapshot activation, tenant permission/visibility change, schema/ranking/chunker/search-config version change, and restore. Use request coalescing/stampede protection and expose hit/miss/eviction/error metrics. API/search connections are read-only or `query_only`; worker is the writer; reads stay short so SQLite WAL checkpoints are not delayed.

## Backup, restore, export, delete, and rebuild

- SQLite backups use a consistent backup API or `VACUUM INTO` after checkpoint; restore verifies `PRAGMA integrity_check`, runs migrations, checks schema compatibility, and rebuilds derived FTS/vector data if needed. Postgres backups use managed encrypted snapshots/PITR where available and a logical dump baseline; hosted backups follow ADR-0002 (daily encrypted off-host, 30-day retention, RPO <= 24 hours, RTO <= 1 business day, quarterly restore tests).
- Backups include canonical libraries/versions/sources/snapshots/documents/chunks/OpenAPI/relations/jobs and schema metadata. FTS, vector, and cache data are derived and rebuildable; restore verifies extractor/chunker/schema versions and rebuilds derived indexes as required.
- Tenant export/deletion follows ADR-0002's 30-day window. Export includes tenant-owned documents, metadata, sources, versions, OpenAPI and job/history records in a documented portable format without secrets; deletion removes tenant-scoped private rows and associated derived indexes, validates counts, and leaves shared public records untouched.

## Consequences and follow-ups

- Implementation must provide shared contract/parity tests for Postgres and custom SQLite covering schema, migrations, snapshots, chunking, retrieval/ranking, tenant isolation/RLS, queue claim/lease, cache, backup/restore, and failure paths.
- Embedding model/provider selection, final benchmarked batch policy, and concrete vector latency measurements remain benchmarked implementation details; optional vector/hybrid behavior and storage are fixed here. Search-stack benchmark results and final stack selection remain versioned benchmark outcomes; concrete deployment resource budgets, process shape, and TLS/connection orchestration are fixed in [ADR-0008](0008-deployment-topology-operator-workflows.md).
- Composition, release-change, compatibility, recipe, plan, and codemod-metadata data models are fixed in [ADR-0007](0007-package-composition-upgrade-plan.md). Concrete numeric ranking/candidate/confidence constants are versioned and adjusted only with benchmark/test evidence.
- The earlier SQLite/FTS5 research and prototype remain measured baselines; Postgres and alternate search-stack performance must be benchmarked before locking any non-FTS stack as default.
