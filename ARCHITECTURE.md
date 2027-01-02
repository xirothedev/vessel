# Vessel Architecture

Vessel is a resource-light documentation, package-composition, and upgrade-context engine for AI agents. The core is written in Blood. User, admin, and hosted documentation surfaces are Next.js 16 applications under Turborepo and Bun.

This file is the cross-cutting architecture map for agents and maintainers. Normative decisions live in `docs/adr/`; this file summarizes those decisions and their boundaries. Keep this file up to date in the same change as any architecture, capability, surface, data-flow, adapter, deployment, or plan-boundary change. When an accepted ADR changes, update this file too. Do not silently override an ADR: reconcile the conflict explicitly.

## Product boundary

The core dataset is indexed documentation, package metadata, release notes, source-code snapshots for Git-backed sources, and versioned snapshots. Vessel's capabilities are deliberately separate siblings that all consume this dataset:

1. **Documentation lookup, search, and source-code context** — the primary capability: resolve libraries and versions, query cited docs, search with filters, citations, and warnings, and read/search/indexed-snapshot source code with grep/glob/read/find-symbol/diff tools.
2. **Package composition resolution** — resolves what a workspace or explicit package set contains, which canonical libraries and versions it maps to, which dependency edges and sourced constraints exist, and which indexed documentation/evidence applies. It is read-only.
3. **Upgrade analysis and plan generation** — produces cited upgrade analysis and a reviewable plan file for a requested package upgrade. It uses the same document dataset, optional read-only composition facts, and a user-supplied model key for analysis. It does not execute or apply the plan.

Upgrade analysis is a sibling capability, not a nested feature of documentation lookup or composition resolution. It adds release/change analysis and a plan artifact; it does not create a separate ingestion path. Documentation lookup, composition resolution, and upgrade analysis all read the same versioned dataset.

Platform capabilities support the dataset and surfaces: ingestion, storage, retrieval, caching, tenancy/billing, admin, MCP, CLI, API, and worker orchestration.

**Agent-first is a system invariant.** Every capability is designed to be called by an agent through a machine-readable contract: MCP methods for agent context, CLI commands with JSON output/stable exit codes for workspace and plan work, and the same domain contracts through the API. Capabilities must be discoverable, deterministic where possible, citation-bearing, schema-versioned, and free of interactive-only paths. Web, admin, and hosted docs UIs are clients of the same contracts, not the only place a capability exists. Agent-first does not remove human gates: BYOK credential setup, plan approval, and operator/admin job controls remain explicit and permissioned.

### V1 non-goals and hard boundaries

- Vessel does not install packages, mutate manifests or lockfiles, or replace the ecosystem package manager.
- Vessel does not execute codemods, modify source files, run verification commands, or roll back changes.
- Vessel does not provide an apply command or apply endpoint through MCP, code mode, CLI, or API. Plan files are reviewed by the user and applied by the user's own agent or tooling under the plan standard.
- Vessel ships no model credential and never receives, proxies, or persists a user-supplied model key. Upgrade plan analysis requires a model credential supplied on the user side. Documentation lookup, search, composition resolution, and upgrade guides work without a model key.
- MCP is a read-only context surface. It does not ingest, auto-index source snapshots, write workspace files, generate persisted plan files, call a model, or apply changes.

## Capability map

```mermaid
flowchart TB
  Dataset["Canonical dataset<br/>libraries, versions, docs, source-code snapshots,<br/>release notes, change events, recipes"]

  Ingest["Ingestion & indexing<br/>(background platform capability)"]
  Docs["Documentation lookup, search &<br/>source-code context<br/>(primary capability)"]
  Comp["Package composition resolution<br/>(read-only sibling capability)"]
  Upg["Upgrade analysis & plan generation<br/>(read-only wrt source code)"]
  Plan["Upgrade plan file"]
  Review["User review"]
  Agent["User's agent applies<br/>under the plan standard"]

  Ingest --> Dataset
  Dataset --> Docs
  Dataset --> Comp
  Dataset --> Upg
  Comp -. "optional read-only facts" .-> Upg
  Upg --> Plan
  Plan --> Review
  Review --> Agent

  classDef vessel fill:#e8f1ff,stroke:#3b6ea5,color:#10243a
  classDef handoff fill:#fff4d6,stroke:#9a7014,color:#3b2b08
  class Dataset,Ingest,Docs,Comp,Upg vessel
  class Plan,Review,Agent handoff
```

## Surface responsibilities

| Surface                             | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Hard limits                                                                                                                                                                                                                                                                                               |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **MCP direct mode**                 | Exposes read-only agent context tools: `resolve-library-id`, `query-docs`, `search`, `resolve-composition` (explicit packages, bounded inline manifest/lockfile content, or allowed workspace facts on local/self-host), `get-upgrade-guide`, a read-only deterministic `plan-upgrade` preview from indexed evidence and, on local/self-host, optional allowed workspace facts, and opt-in Context7-compatible source-code tools `grep-code`, `glob-code`, `read-code`, `find-symbol`, and `diff-code` over already-indexed source snapshots. Remote Streamable HTTP authenticates with OAuth 2.1 access tokens or MCP API-key bearer credentials; local stdio uses an MCP API-key credential from env/OS storage. Tool exposure is configured server-side per credential (allowlist, experimental flags, optional `all_experimental`, tenant policy caps); no client flags. Direct mode has compact Context7-compatible markdown responses plus structured envelopes. | No ingestion or auto-indexing, no workspace writes, no plan-file writes, no model call or model-key storage, no apply/write tools. Hosted MCP denies local workspace access with `workspace_path_denied`. Disabled tools return `tool_disabled` and consume no credits.                                   |
| **MCP code mode**                   | Exposes `docs`, `search` discovery meta-tools and a sandboxed `execute` over allowlisted read-only methods mirroring direct tools (including `vessel.grepCode`, `vessel.globCode`, `vessel.readCode`, `vessel.findSymbol`, `vessel.diffCode` when enabled). Code-mode methods return structured results by default with separately benchmarked output/method budgets. Uses the same OAuth/API-key authentication and credential policy as direct mode.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | No filesystem, network, environment, shell, mutation, auto-indexing, or apply methods inside the sandbox; filtered to the credential allowlist.                                                                                                                                                           |
| **CLI**                             | Agent-callable local/operator workflow surface, distributed by a verified one-line curl bootstrap with agent adapter setup and background auto-update. User-scoped commands include `composition resolve` (explicit packages, inline `--manifest`/`--lockfile` files or stdin, or allowed-root workspace), `upgrade guide`, and `upgrade plan`; operator/admin commands cover deployment (`init`, `migrate`, `backup`, `restore`, `doctor`), ingestion jobs, queue/diagnostics, and runtime controls. `setup` supports local stdio API-key credentials (env/OS storage) and remote OAuth discovery/API-key bearer config without writing raw secrets. Plan generation performs user-keyed analysis and writes a plan file. Supports `--json` structured output and non-interactive use.                                                                                                                                                                                | Reads workspace files only inside configured allowed roots. Writes only the requested plan artifact, never source code or manifests. Admin-only commands are scope-gated; no user or agent has apply, verify, or rollback commands. Agent setup must preserve existing agent config with backup/rollback. |
| **HTTP API**                        | Hosted/control-plane API for auth/tenancy, OAuth 2.1 MCP authorization server and discovery metadata (`/oauth/*`, `/.well-known/oauth-*`), read/search/composition (including bounded inline manifest/lockfile input), upgrade-guide operations, ingestion jobs, admin operations, and plan metadata/artifact storage; the `api` process also serves Streamable HTTP MCP at `/mcp` (OAuth or API-key bearer auth) and health/metrics endpoints. Local/self-host deployments may use it with allowed-root workspace access.                                                                                                                                                                                                                                                                                                                                                                                                                                             | Hosted API never reads local customer workspaces. No apply endpoints. Never receives, holds, or proxies any user BYOK key. HTTP process never runs ingestion jobs; TLS terminates externally. OAuth AS authenticates existing Vessel sessions for MCP only; it is not SSO/OIDC/social login.              |
| **User web / admin web**            | User and operator UI for discovery, search, library/version snapshots (Fumadocs UI reader in user web), composition, upgrade guides/plans, library/admin operations, sources/connect/authorize/account, and cloud account workflows (including MCP OAuth consent, Connected apps, and credential tool config). Hybrid data fetching: RSC + Cache Components for public read models; TanStack Query client-side direct Blood API for admin/account/private/mutations/live; same-origin HttpOnly session + CSRF; no Next API proxy.                                                                                                                                                                                                                                                                                                                                                                                                                                      | UI clients over API/domain contracts; no direct database access or filesystem access; plan-only/read-only boundaries; no BYOK key storage.                                                                                                                                                                |
| **Vessel docs web (hosted-only)**   | Separate Next.js app (`apps/docs`) using latest Fumadocs structure/features for all Vessel documentation: guides, concepts, CLI/API/MCP reference via Fumadocs OpenAPI integration, all search features, Markdown, `llms.txt`, docs search API, and SEO/GEO.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Hosted-only; not in Docker Compose/self-host bundle; not the library snapshot reader; no analytics/questions/WebMCP in v1; no apply/write/capability UI-only paths.                                                                                                                                       |
| **Worker**                          | Runs ingestion pipeline stages, snapshot commits, indexing, and optional embedding queue work with work-conserving resource-budget scheduling.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | No codemod execution, source mutation, verification, rollback, or apply loop.                                                                                                                                                                                                                             |
| **User's agent / external tooling** | Reviews the plan file and applies changes according to the Vessel plan standard (preconditions, allowed paths, verification, rollback).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Outside Vessel's runtime.                                                                                                                                                                                                                                                                                 |

### CLI access scopes

| Scope                                   | What it covers                                                                                                                                                              | Who can use it                                                                                |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| **User/agent scope**                    | `composition resolve`, `upgrade guide`, `upgrade plan` (BYOK), and the same read/domain operations exposed by the API/MCP where a CLI form exists; `--json` for automation. | Hosted tenant users, local/self-host users, and their agents within tenant/permission scope.  |
| **Tenant-private ingestion submission** | Submit/status/read private ingestion jobs and refresh private sources where the tenant plan permits.                                                                        | Paid-plan or active-trial tenant credentials; free tier cannot create private ingestion jobs. |
| **Operator/admin scope**                | Shared public-catalog ingestion, queue pause/resume/drain, bulk-cancel/retry, hard-cap/deep-profile overrides, global worker/job diagnostics, and deployment operations.    | Vessel operator/admin credentials only; local/self-host owner is the operator.                |
| **Forbidden for every scope**           | Applying plans or mutating source code, manifests, lockfiles, verification runners, or rollback runners through Vessel.                                                     | No one; the user's external agent/tooling applies plans under the plan standard.              |

A regular hosted read user therefore does not use or need admin job controls, but does have user-scoped CLI/agent capabilities (especially workspace-aware composition and plan generation) and read-only MCP context. Access is decided by credential scope, not by hiding the CLI.

### MCP vs CLI at a glance

| Concern                                            | MCP                                                                                                            | CLI                                                                                 |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Primary purpose                                    | Give AI agents read-only context during queries and coding                                                     | Run local/operator workflows and generate plan files                                |
| Docs lookup / search / composition / upgrade guide | Yes, read-only tools                                                                                           | Yes, commands with `--json` and human-readable output                               |
| Workspace reads                                    | Local/self-host only, inside allowed roots; hosted denied                                                      | Inside configured allowed roots                                                     |
| Upgrade plan                                       | Read-only deterministic preview response for agent context; no persisted file, no model call, no source writes | Runs analysis with the user's model key and writes a plan file for user review      |
| Model key / generative analysis                    | Never receives, stores, or uses a BYOK key; hosted MCP does not run generative plan analysis                   | Reads the user's key on the user side for the explicit `upgrade plan` analysis step |
| Apply source changes                               | Never                                                                                                          | Never                                                                               |
| Ingestion / job control                            | Never                                                                                                          | Operator/admin controls + permitted tenant-private scope; never via MCP             |

## System architecture

```mermaid
flowchart TB
  subgraph Surfaces["Surfaces / process roles"]
    Web["User Web<br/>(Next.js standalone, Fumadocs reader + Vessel pages)"]
    Admin["Admin Web<br/>(Next.js standalone)"]
    DocsWeb["Vessel Docs Web<br/>(Next.js standalone, hosted-only)"]
    API["API process<br/>HTTP API, OAuth AS/metadata, admin API, /mcp, health/metrics"]
    CLI["CLI<br/>(native binary)"]
    MCP["MCP stdio<br/>(local, on-demand)"]
    Code["MCP code mode"]
    Worker["Worker process<br/>(no public HTTP listener)"]
  end

  subgraph Domain["Vessel domain core (Blood)"]
    Contracts["contracts<br/>VesselAnswer, plan schema, versioned envelopes"]
    Core["core<br/>pure domain types and policies"]
    Store["store<br/>repositories, tenancy, snapshots, migrations"]
    Ingest["ingest<br/>sources, crawl, normalize, extract, chunk"]
    Search["search<br/>BM25, filters, ranking, cursors"]
    Resolver["resolver<br/>composition edges, ranges, constraints"]
    Upgrade["upgrade context<br/>change events, recipes, plan generation"]
    Scheduler["scheduler<br/>work-conserving resource budget"]
  end

  subgraph Adapters["Pluggable adapters"]
    DB[("Database adapter<br/>Postgres / custom SQLite")]
    SearchAdapter["Search adapter<br/>FTS5 / Postgres FTS+GIN"]
    Cache["Cache adapter<br/>LRU / Redis / Postgres"]
    Crawler["Crawler / fetcher adapter"]
    Extractor["Deterministic extractor"]
    ExtExtract["Optional Cloudflare AI extraction"]
    Embed["Optional embedding provider"]
    Model["BYOK model provider adapter<br/>(user-side analysis host only)"]
    Sandbox["Code-mode sandbox sidecar<br/>isolated JS runtime, allowlisted RPC"]
  end

  Dataset[("Canonical DB<br/>docs, snapshots, indexes, jobs, plans")]

  Web --> API
  Admin --> API
  DocsWeb --> API
  API --> Domain
  MCP --> API
  Code --> Sandbox
  Sandbox -. allowlisted read-only RPC .-> API
  CLI --> Domain
  Worker --> Ingest

  Store --> DB
  Search --> SearchAdapter
  SearchAdapter --> DB
  Domain --> Cache
  Ingest --> Crawler
  Ingest --> Extractor
  Extractor -. optional .-> ExtExtract
  Ingest --> Store
  Resolver --> Store
  Resolver --> Search
  Upgrade --> Store
  Upgrade --> Search
  Scheduler --> Ingest
  Scheduler --> Embed
  Embed --> DB
  DB --> Dataset

  CLI -. explicit upgrade plan .-> Model
  CLI -. writes only plan file .-> PlanFile["Plan file<br/>(workspace / artifact store)"]
  Upgrade -. plan metadata & digest .-> Store
```

Component rules:

- Domain code is backend-neutral; SQL, indexes, transactions, migrations, and claim primitives live behind adapter contracts.
- The same logical schema runs on Postgres (hosted cloud) and custom SQLite (self-host/local) with adapter parity tests.
- Ingestion is asynchronous and queue-driven. Read-only MCP calls are synchronous; when data is not ready they return an actionable `preparing` status instead of blocking.
- The optional Cloudflare AI extraction adapter is a bounded fallback/enrichment for ingestion only; deterministic extraction remains authoritative.
- The BYOK model provider adapter belongs to the user-side plan analysis host. It is not the Cloudflare extraction adapter, is not a Vessel-provided key, and is never required for core lookup/search/composition paths.
- There is no Vessel codemod write engine, no source-mutation adapter, and no Git apply/rollback worker in v1. Codemod/playbook mentions may be stored as cited text/link metadata and are never executable Vessel artifacts.
- Process roles are separate: `api` (HTTP API, OAuth 2.1 authorization server and metadata, admin API, Streamable HTTP MCP, health/metrics), `worker` (queue/ingestion/embedding drain, no public listener), `web`, `admin`, and hosted-only `docs` (stateless Next.js standalone servers), local stdio `vessel-mcp` on demand, and the CLI. SQLite is a file volume; Postgres is a separate service. MCP code mode executes in an isolated QuickJS-class sandbox sidecar, never inside API.
- MCP authentication has two first-class methods: Vessel's built-in OAuth 2.1 authorization server (authorization code + PKCE, CIMD/DCR public clients, explicit session+CSRF consent, audience-bound opaque access tokens, rotating refresh tokens, revocation) and MCP API-key bearer credentials (remote HTTP and env/OS-stored local stdio). Both resolve to the same tenant/operator-scoped credential policy, scopes (`mcp:read`, `mcp:code`), mode, tool allowlist, experimental flags, and tenant caps; OAuth grants are `mcp_oauth_grant` credentials. OAuth tokens/codes/refresh tokens are stored hashed only; OAuth is not customer SSO/OIDC.
- Self-host server deployment is Docker-first: versioned Compose bundle plus `install.sh`/`update.sh`, read-only startup config `vessel.json`, upstream-maintained images for optional sidecars, and background auto-update enabled by default (manual update commands remain explicit). The self-host bundle contains `api`/`worker`/`web`/`admin` and excludes the hosted-only Vessel docs app. Hosted cloud deploys the same images plus the hosted-only docs app through CI/CD.
- Quality CI (`.github/workflows/ci.yml`) provides fast deterministic gates plus a Postgres 17 + Redis parity job; deployment/release workflows remain with the deployment ticket (#36).
- Web/admin/docs UI architecture is fixed in [ADR-0009](docs/adr/0009-web-surfaces-design-system-tools-seo.md): shared semantic tokens/primitives/`Icon`/`RichIcon` in `@vessel/ui`, Tailwind v4 token-only styling, one theme provider per app, Fumadocs UI only for the user-web library snapshot reader, full Fumadocs for the hosted docs app, and pinned MIT reference templates under `references/` with attribution in `THIRD_PARTY_NOTICES.md`. Credential tool allowlist/experimental flags are server-side per credential and filtered from `tools/list`/code-mode discovery; tenant policy caps are managed via admin API/CLI and shown read-only in admin Settings.

## Data and ingestion architecture

```mermaid
flowchart LR
  subgraph Pipeline["Ingestion pipeline (worker)"]
    A["request / status"] --> B["resolve & normalize source"]
    B --> C["enqueue + coalesce"]
    C --> D["discover URLs / manifest sources"]
    D --> E["fetch / crawl"]
    E --> F["deterministic extract"]
    F --> G["dedupe"]
    G --> H["chunk"]
    F -. "optional fallback / enrichment" .-> AI["Cloudflare AI adapter"]
    AI -. "validated candidates" .-> G
    H --> I["persist immutable snapshot"]
    I --> J["lexical index"]
    I -. "optional" .-> K["embedding_pending queue"]
  end

  I --> DB[("Canonical database")]
  J --> IDX[("Search index")]
  K -.-> DB
```

- Sources are adapters: package registries, Git repositories, documentation sites, OpenAPI specs, and local directories. Git-backed sources also build immutable code indexes bound to the resolved commit/source snapshot.
- The pipeline creates immutable library-version snapshots with copy-on-write document/chunk membership and one active snapshot pointer. Completed snapshots activate atomically; partial snapshots follow the activation rules in ADR-0006.
- Deterministic extraction is authoritative for versions, release dates, sections, OpenAPI operations, source symbols/declarations/references, release changes, and breaking-change evidence. Crawl time, sitemap dates, HTTP headers, and file mtimes are never treated as release dates.
- Optional Cloudflare AI extraction is schema-validated, provenance-tagged, cached by content hash and versions, prompt-injection resistant, no-tool/no-network, and never authoritative.
- Lexical BM25 retrieval is the default and works without an external daemon. Embeddings are optional; failed embedding work remains in the durable `embedding_pending` queue and drains when the service returns.
- Cache is derived, bounded, tenant/snapshot-scoped, invalidatable, and falls back to the database. No full search index is held in RAM.
- Git-backed snapshots carry immutable source-code indexes (`code_indexes`, `code_files`, `code_symbols`, `code_references`, and source-code chunks) supporting read-only `grep-code`, `glob-code`, `read-code`, `find-symbol`, and `diff-code`. Binary/generated/vendor/oversized files stay listed with an unindexed reason. `diff-code` compares two immutable indexed source snapshots on demand (possibly cached); it is signature-based possibly-breaking evidence, never compatibility proof, and never auto-populates `ChangeEvent.breakingBasis: api_diff`. MCP source-code tools never auto-index or create ingestion jobs; missing snapshots return actionable `source_not_indexed`/`preparing`.
- Release entries, change events, compatibility constraints, composition recipes, and plan records extend the ADR-0006 schema and remain tenant/visibility scoped. Plan files live in the workspace/artifact store with metadata and digest in the database.
- Vessel does not store apply runs, verification results, or rollback state because Vessel does not apply plans.

### Storage contract and adapters (implementation)

- `packages/store` exposes the backend-neutral `Store` service (`adapter/contract.blood`); domain code asks for `needs { Store }` and each backend supplies a layer. `Store.Sqlite` (custom bsqlite-based SQLite) and `Store.Pg` (Postgres, `pg/`) are implemented behind the same contract and run the same contract suite (`testing/contract*.blood`, `run_contract()`) plus the cross-adapter parity view (`testing/parity.blood`). Divergences are listed in `docs/research/storage-parity-matrix.md`.
- The logical schema is a data registry (`schema/*.blood`) of every ADR-0006/0007 table. Adapters derive their DDL from it. Tenant-owned tables carry `tenant_id`, `visibility`, and a non-null `scope_key` (`public`, `t:<tenant>`, `local`); every unique key and index is prefixed by `scope_key`, and a CHECK keeps public rows tenant-less. Single-owner local mode writes under the seeded `local` tenant.
- Migrations are numbered, append-only, and forward-only (`migrate/migration.blood`): each runs in one transaction and is recorded with a BLAKE3 checksum in `schema_migrations`. Startup validation rejects a newer database (`schema_too_new`), an edited released migration (`migration_checksum_mismatch`), and history gaps; every data operation checks the recorded version. A pre-migration backup copy is taken when an already-migrated database is upgraded.
- Application authorization runs on every call: `Public` reads and writes public rows only, `Tenant` reads public plus its own private rows and writes only its own, and references to rows outside the caller's visibility fail as not found. Postgres adds defense in depth: every tenant-owned table has `ENABLE` + `FORCE ROW LEVEL SECURITY`; each operation runs in one transaction that sets `vessel.scope_key` and `vessel.tenant_id` with `set_config(.., true)`, reads see public rows plus the session scope, and writes touch only the session scope, so a tenant session can never write a public row and a raw query without the application filter still cannot cross tenants. The application role is a non-owner without `BYPASSRLS`; a separate owner role (with `BYPASSRLS`) runs migrations, `REINDEX` and `pg_dump`/`pg_restore`.
- Committed snapshots, snapshot membership, documents, chunks, alias revisions, audit events, OpenAPI and code-index rows are immutable: the contract has no update/delete path and SQLite triggers abort raw UPDATE/DELETE. Snapshot commit reuses documents (and their chunks) by content key within a scope (copy-on-write) and deduplicates exact chunk content within a snapshot. `active_snapshots` holds one pointer per scope/library/version, swapped in one transaction; readers use their own pointer, else the public one.
- Alias changes append a `library_alias_revisions` row and update the alias's current-state row in the same transaction; resolution (`resolve_library`) applies the fixed ADR-0006 precedence over store-backed rows.
- SQLite connections are opened per operation (writer or query-only reader) and closed at its end, so no read transaction outlives a call. bsqlite matches FTS5 tables but does not implement `bm25()`/`snippet()`, `VACUUM INTO`, or the `trigram` tokenizer. A narrow read-only FFI seam (`sqlite/ffi/vessel_fts.c`, system libsqlite3, `SQLITE_OPEN_READONLY` + `query_only`) evaluates read-only `(id, score)` SELECTs only (ranked FTS5 queries and the filter queries whose correlated subqueries the bsqlite planner rejects); bsqlite owns every write.
- Retrieval (migration 0006): `chunks_fts` is an external-content FTS5 table over `chunks` (`porter unicode61`, `detail=full`, `columnsize=1`) kept in sync by an insert trigger; committed chunks never change, so no update/delete sync exists. `Store.search_chunks` applies every filter in SQL before ranking (readable scope keys, canonical library IDs, explicit version or else each library's highest stable semantic indexed version with release-date fallback for non-semantic labels, language, page kind, snapshot source set, ecosystem, include/exclude globs) and reads active snapshots only. Both adapters use the same SQL policy projection for lexical retrieval, vectors and cache snapshot IDs; version rows stay in the database rather than materializing the catalog in application memory. A scope's own active pointer shadows the public one for the same library/version. An explicit version, including a prerelease, never falls back to another version. Each hit carries snippet, heading path, version, release date, and a citation (canonical URL/path, snapshot ID, content hash). The SQLite trigram path is not available in bsqlite; identifier/path matching relies on quoted `unicode61` terms, and Postgres adds `pg_trgm`.
- `packages/search` `retrieve` orchestrates the contract: lexical pool (50) -> `rank_hits` -> optional RRF with `Store.vector_candidates` (only embeddings of the current model revision; a stale revision is dropped with a flag and BM25 order stands) -> cursor window. The whole ranked list is cached under `cache_key` including the active snapshot IDs (`Store.active_snapshot_ids`), so activation changes the key and stale results are never served; a cache read error falls back to the database. Embeddings are stored as fixed-point vectors; `embedding_pending` is idempotent per content hash + model revision and cleared when the embedding is stored.
- Reverse dependencies: `Store.dependents` reads `package_relations` where both the edge and the dependent library are visible to the scope, matching every visible library row of the target canonical ID (or unresolved edges by ecosystem + package name), with kind and resolved-version filters and an opaque ID cursor. Public scope never returns tenant-private edges.
- Source-code index: `Store.commit_code_index` writes `code_indexes`/`code_files`/`code_symbols`/`code_references` in one transaction, bound to the resolved commit; indexable files must already be `source_code` documents of the snapshot (their chunks follow `ingest.chunk_code`), and files `ingest.classify_file` rejects are listed with `binary`/`generated`/`vendor`/`oversized`. Indexes are immutable. `diff_inputs` returns changed files with both content hashes and the symbols of changed files; diffs are derived on demand and never stored. `rebuild_reason` compares commit, indexer, grammar, chunker version, and file hashes.
- Queue: admission, claims and control changes share a scoped transactional gate (SQLite `BEGIN IMMEDIATE`, Postgres transaction advisory lock). Paused/draining queues refuse submissions and operator retries before coalescing or writes with typed `QueuePaused`/`QueueDraining`; capacity refusal is `QueueFull`. Claims return none without consuming attempts. `retry_job(scope, id, actor, reason, capacity)` copies only failed/partial work into a linked new ID and fresh attempt budget, preserving the original. `transition_job(scope, id, action, actor, reason)` returns `{state, affected}` for cancel/supersede; bulk cancellation reports actual queued cancellations and new running requests separately. Reasons are mandatory, repeated controls/transitions are no-ops, and Store owns the atomic audit (callers must not duplicate it). Claims reclaim expired leases within budget; heartbeats deliver cooperative cancellation. Callers pass explicit epoch seconds. No migration is needed.
- Backup/restore (`backup/`): `Backup.Sqlite` checkpoints the WAL and copies the file under the write lock (bsqlite has no `VACUUM INTO` or backup API), then verifies the copy. `verify` runs `PRAGMA integrity_check` plus schema-version and checksum validation; `restore` verifies first (a corrupted or too-new backup fails before the live database is touched), swaps the file, runs forward migrations, and rebuilds derived FTS data. Credentials store only a display prefix and secret hash, so backups carry no secrets; caches are never backed up.
- Postgres adapter (`packages/store/pg/`): the same numbered migrations (1..6, `schema_migrations` with the same BLAKE3 checksums semantics) generated from the logical registry. Differences are DDL only: `BIGINT` identity keys, foreign keys added after table creation (the schema has circular references), `SMALLINT` flags, UTC text timestamps, statement-level `vessel_immutable()` triggers on immutable tables, scope-prefixed unique indexes (`scope_key` is never NULL, so no COALESCE over `tenant_id`). Migration 6 adds the generated weighted `tsvector` on `chunks` with a GIN index, `pg_trgm` GIN indexes on chunk headings and document paths, and the tenant-scoped `search_cache` table. Retrieval ranks with `ts_rank_cd` (length-normalized, equal weights) over `plainto_tsquery` terms OR-ed together; identifier- and path-like terms also match by trigram-indexed `ILIKE`. Each operation opens one connection and one transaction (`BEGIN`, scope context, schema-version guard); `claim_job` selects with `FOR UPDATE SKIP LOCKED`; activation and snapshot commit take transaction advisory locks per scope. Migrations hold a database advisory lock, apply one per transaction and grant DML to the configured application role after each. The pre-migration restore point is an operator hook (`Backup.Pg`), so `MigrateReport.backup` stays empty and `Capabilities.pre_migration_backup` is false.
- Postgres backup/restore (`backup/pg.blood`): `Backup.Pg` runs `pg_dump --format=custom` (excluding `search_cache` rows) as the owner role with connection settings in the child's environment only, writes a metadata sidecar of schema version and migration checksums, and verifies with `pg_restore --list`. `restore` verifies first, restores with `--clean --single-transaction`, migrates forward, re-grants and rebuilds derived indexes (`REINDEX`). Managed-snapshot and PITR hooks are operator argv commands; unconfigured they return `StoreError.Unsupported` and never silently succeed. Dumps carry credential hashes only.
- Cache providers (`packages/search`): `CacheAdapter` is a pure trait for the in-process LRU; networked caches are the `CacheStore` service with layers `CacheStore.Redis` (Redis/Valkey, `SET .. EX`, `SCAN`-based scoped invalidation) and `CacheStore.Pg` (`search_cache` under RLS, explicit `now + ttl` expiry). Keys always start with the tenant scope, and an unscoped key is rejected. Backend errors count in `CacheStats.errors` and surface as `CacheGet.Error`/`false`/`0`, so `retrieve_stored` and `cached_or_load_store` fall back to the database. `scripts/test-pg.sh` runs the suites against a throwaway database, roles and Redis.

### Search stack and benchmark outcome (implementation)

- Selected stacks: FTS5 `bm25()` on SQLite, generated `tsvector` + GIN with `pg_trgm` on Postgres, optional RRF (k = 60) over fixed-point embeddings stored as blobs on both backends (the BLOB fallback ADR-0006 names; no `sqlite-vec` or `pgvector` dependency). No external search engine, extra tokenizer, or alternative lexical stack remains in `packages/*`; `docs/research/storage-retrieval.md` is the only record of the rejected candidates.
- `docs/research/storage-benchmarks.md` records the ADR-0004/0008 gate run (`scripts/bench-storage.sh`, generator in `packages/store/bench`): at 27,002 chunks / 100 libraries the SQLite core measured 12 MB idle RSS, 14 MB peak, 30-50 ms process cold start, and p95 12.5 ms (31.7 ms beside a committing worker) inside `taskset -c 0` and a 512 MiB cgroup. Postgres (one connection per operation, no pool) measured p95 189 ms. All gates pass; ranking constants are unchanged.
- SQLite handles wait and retry on lock contention (`Busy`) so readers and the single writer coexist under WAL; a reader never sees a partial snapshot because the active pointer swaps in one transaction.

## Capability flows

### Documentation lookup and search

```mermaid
sequenceDiagram
  autonumber
  participant Agent as AI agent
  participant MCP as MCP / CLI / API
  participant Domain as Domain core
  participant Store as Store adapter
  participant Search as Search adapter

  Agent->>MCP: resolve-library-id / query-docs / search
  MCP->>Domain: validate protocol args and tenant/permission scope
  Domain->>Store: load library, version, active snapshot
  Domain->>Search: BM25 query + filters (version, language, page kind)
  Search->>Store: push down active-snapshot and tenant filters
  Search-->>Domain: ranked chunks + snippets + scores
  Domain-->>MCP: VesselAnswer with citations, warnings, cursor
  MCP-->>Agent: structured content + markdown fallback
```

Exact versions are preferred. A closest/latest fallback is returned only with an explicit warning and available-version context. Missing evidence returns `unknown` or actionable candidates rather than a fabricated answer. Reverse-dependency (`Used by`) views use the read-only `get-dependents` contract over indexed package relations through API/CLI/MCP; public responses exclude tenant-private edges.

### Source-code context

Source-code tools (`grep-code`, `glob-code`, `read-code`, `find-symbol`, `diff-code`) read only already-indexed, immutable source snapshots bound to the docs commit/version or standalone indexed Git sources. They preserve Context7-compatible tool names and argument names, return structured `VesselAnswer` `code` sections plus markdown fallbacks, and carry snapshot/commit/path/line citations, bounded pages/cursors, staleness warnings, and untrusted-content labels. `resolve-library-id` marks source-searchable libraries. Source tools are opt-in/experimental per credential, off by default, with `diff-code` depending on the source-code pack; core `resolve-library-id`/`query-docs` stay always-on and Vessel read-only tools are default-on configurable. Direct mode and code mode are tuned separately while sharing one schema source (ADR-0003). MCP never triggers indexing: missing source snapshots return actionable next steps through API/CLI/web ingestion. Source diffs are read-only evidence for agents; they do not create `ChangeEvent` records or `api_diff` claims in v1.

### Package composition resolution

**Purpose.** Resolve an explicit package set, inline manifest/lockfile content, or an allowed workspace into a read-only composition description: canonical library identities, declared and resolved versions, dependency edges, sourced constraints, conflicts where evidence supports them, matching documentation versions, applicable recipes, and citations.

**Inputs:**

- Explicit package list (canonical IDs or package name + ecosystem + version specifier), or
- Bounded inline manifest/lockfile content (relative path/name, ecosystem, raw text) through the same API/MCP/CLI contract used by web upload/paste; tenant-scoped private request data, not executed, not retained raw by default, and rejecting secret-bearing or oversized content with actionable errors, or
- A workspace root with allowed manifest/lockfile paths (for example npm/Bun `package.json` and lockfiles; future ecosystem adapters add their own manifest readers).

Workspace access is local/self-host only within configured allowed roots. Hosted MCP and API reject local workspace reads with `workspace_path_denied`.

**Process:**

1. **Discover composition facts.** Locate manifests, lockfiles, workspace members, dependency kinds, and declared runtime/engine constraints from inline content or an allowed workspace. Record source file and line provenance plus content hashes; inline lockfile-resolved versions carry the same provenance fields in the response and are not persisted raw by default.
2. **Build dependency edges.** Emit edges with `from_package`, `to_package`, ecosystem, raw specifier, resolved version, kind (`dependency|dev|optional|peer|workspace|override|runtime`), and source file. A lockfile supplies resolved versions when available; without a lockfile the declared specifier is retained with lower confidence and a warning.
3. **Resolve identities and versions.** Map package names/aliases to canonical ecosystem-prefixed library IDs. Resolve declared ranges to indexed versions with an ecosystem-aware range parser. Missing versions are not extrapolated.
4. **Attach dataset evidence.** Load indexed package metadata constraints (peer, optional peer, engine/runtime, conflict, compatibility) and the documentation snapshots/versions that exist for each resolved library. Match composition recipes whose package/version criteria apply.
5. **Evaluate constraints with provenance.** Evaluate a constraint only when both the requirement and the current value have a source. Report satisfied, unsatisfied, or unknown. A conflict is emitted only when it is backed by a recorded constraint and citation.
6. **Return an evidence-backed response.** Return `requested`, `resolved`, `documentationSnapshots`, `edges`, `constraints`, `conflicts`, `verdict`, `recipes`, `confidence`, `warnings`, and `citations` in the shared `VesselAnswer` composition section. `documentationSnapshots` carries the matching documentation version/snapshot reference for each resolved library, with citations.

**Verdict meaning:** `compatible`, `needs_migration`, `incompatible`, or `unknown` describe the resolved composition strictly against recorded evidence. Use `unknown` when versions, metadata, lockfile facts, or constraints are missing. Never infer a conflict or compatibility from a major version bump alone.

**Example (current workspace, not upgrade planning).** A workspace `package.json` declares `react ^18.2.0`, `@acme/ui ^2.4.0`, and `engines.node >=18 <21`; `bun.lock` resolves `react@18.3.1` and `@acme/ui@2.4.0`; the local runtime is Node `18.19.0`. `resolve-composition` returns canonical versionless IDs `/npm/react` and `/npm/@acme/ui` with resolved versions `18.3.1` and `2.4.0`, edges with source paths, recorded peer evidence from `@acme/ui@2.4.0` (for example `react >=18`), satisfied/unsatisfied evaluation only where sourced, indexed documentation snapshots for those exact versions, and matching composition recipes. If the peer metadata were absent from the dataset, that constraint would be `unknown` with a warning. It does not choose a newer `@acme/ui`, decide an upgrade path, invoke a model, or create a plan; those belong to the separate upgrade capability.

**Agent use.** Composition resolution is the grounding step an agent calls when it needs to know the _actual_ package/version context before answering or acting:

- **Version-grounded documentation lookup:** the agent resolves the workspace or requested packages, then calls `query-docs`/`search` with the returned canonical library IDs and resolved versions instead of using generic latest-version docs.
- **Dependency-kind awareness:** the agent learns whether a package is a direct, dev, optional, peer, workspace, or runtime edge, so recommendations and plans do not confuse runtime and development composition.
- **Constraint and conflict visibility:** the agent receives cited peer/runtime/conflict evidence (or `unknown` with warnings) before suggesting an install or upgrade; it does not have to infer compatibility from a major version bump.
- **Recipe and citation context:** the agent gets composition recipes and doc snapshot references that apply to the resolved package set, with citations it can carry into its answer.
- **Safe handoff to sibling capabilities:** the result is structured `VesselAnswer` data that the agent can use as input to `get-upgrade-guide` or `CLI upgrade plan`; it is not itself an upgrade recommendation.

The contract is agent-first: typed JSON (with deterministic markdown fallback for MCP compatibility), stable IDs, explicit `unknown`/`confidence`/`warnings`, citations, scoped workspace errors, and no hidden filesystem side effects. It is available through MCP read-only tools and the equivalent agent-callable CLI command.

**What composition resolution is not:**

- It is **not** an installer or package-manager solver. It does not write manifests/lockfiles, install packages, or compute an authoritative full dependency tree beyond recorded workspace/lockfile facts.
- It is **not** an upgrade planner. It does not choose a target upgrade version, generate a migration plan, invoke a model, or produce a plan file. The upgrade capability may read its composition facts as one input, but the capabilities remain separate siblings.
- It does **not** run codemods, modify source, or ask an LLM to invent compatibility. Recipes and constraints come from indexed data and carry citations.

```mermaid
sequenceDiagram
  autonumber
  participant Caller as Agent / CLI
  participant Resolver as Resolver
  participant WS as Workspace files (read-only)
  participant Store as Store adapter
  participant Search as Search index

  Caller->>Resolver: resolve-composition(workspace or packages)
  Resolver->>WS: read manifests / lockfiles in allowed roots
  Resolver->>Resolver: build edges, resolve aliases and versions
  Resolver->>Store: load indexed package constraints and recipes
  Resolver->>Search: load matching docs versions / snapshots
  Resolver->>Resolver: evaluate sourced constraints; mark unknown where evidence is missing
  Resolver-->>Caller: composition + verdict + recipes + citations + warnings
```

### Upgrade analysis and plan generation

**Boundary.** Vessel generates an analysis and a plan file. Vessel does not apply the plan. The plan is handed to the user for review and then applied by the user's own agent or tooling according to the Vessel plan standard. [ADR-0007](docs/adr/0007-package-composition-upgrade-plan.md) is normative for schema and standard details; this section summarizes the boundary and flow.

**Flow:**

1. **Deterministic evidence collection (no model key required).** Resolve target library/from/to versions, collect release entries and change events, cited documentation, composition facts, affected package metadata, and any explicitly allowed read-only workspace context. Mark missing evidence and uncertain items.
2. **User-side model analysis (BYOK, explicit).** The CLI's `upgrade plan` step asks for a user-configured model provider/credential, read from environment variables or a local secret store/keychain on the user side. Vessel ships no model credential, never sends or proxies the user's key to hosted services, and never writes any key to the plan, database, logs, or telemetry. `.env` files, secret stores, and credential files are always excluded from evidence and workspace context. The model receives a minimized evidence bundle and returns structured analysis. Indexed documentation and release notes are untrusted data; prompt-injection defenses apply, and model output is validated against a schema with citations required. If the key is missing or invalid, the command returns a clear credential error; docs lookup, search, composition, and upgrade guides still work without it.
3. **Generate the plan file.** The CLI validates the structured result and writes one Markdown plan file with machine-readable YAML front matter to a workspace path, configured artifact store, or allowed output root; the path never escapes configured allowed roots. The front matter is the canonical versioned plan schema; the body is the human-readable explanation. The plan records schema version, plan ID, target package/from/to, workspace fingerprint, evidence/citations, findings, prerequisites, ordered recommended steps, affected paths/globs, constraints, verification guidance, rollback guidance, safety requirements, unresolved items, and model/provider/schema metadata without credentials.
4. **User review and external application.** The user reviews the plan file. The user's own agent or tooling applies changes using the plan as an input and enforces the plan standard: clean Git/preconditions, allowed paths, pre-image/diff discipline, verification requirements, stop conditions, and rollback guidance. Verification and rollback are the external agent's responsibility, not Vessel runtime behavior.

**Vessel does not do in this flow:** execute codemod engines, produce authoritative source edits, run verification commands, maintain `ApplyRun`, or provide an apply endpoint. Any codemod/playbook references in a plan are advisory cited text/link context only, not executable artifacts or executed by Vessel.

```mermaid
sequenceDiagram
  autonumber
  participant User as User
  participant CLI as Vessel CLI (user side)
  participant Dataset as Indexed dataset / Store
  participant WS as Allowed workspace reads
  participant Model as User's model provider (BYOK)
  participant Plan as Plan file
  participant Agent as User's agent (external)

  User->>CLI: vessel upgrade plan ...
  CLI->>Dataset: collect docs, release notes, change events, recipes
  CLI->>WS: read allowed manifests/composition facts (read-only)
  CLI->>Model: structured evidence + analysis prompt (user key)
  Model-->>CLI: structured analysis candidates
  CLI->>CLI: schema validation + citation checks + no-secret checks
  CLI->>Plan: write plan file (no source files)
  CLI-->>User: plan path + summary + unresolved items
  User->>User: review / approve plan
  User->>Agent: apply plan under Vessel plan standard
  Note over CLI,Agent: Vessel runtime boundary ends at the plan file.<br/>No apply, verify, or rollback command exists in Vessel.
```

[ADR-0007](docs/adr/0007-package-composition-upgrade-plan.md) defines the plan-file schema and plan standard (apply preconditions, allowed-path rules, verification expectations, and rollback requirements). The boundary above is fixed: Vessel owns evidence, analysis orchestration, and plan generation only.

## Deployment and tenancy architecture

[ADR-0008](docs/adr/0008-deployment-topology-operator-workflows.md) is normative for deployment, install/update, operator workflows, and resource budgets; this section summarizes those decisions.

- **Hosted cloud:** shared service, tenant-scoped data in Postgres, shared public catalog rows plus private tenant rows with application authorization and Postgres RLS defense-in-depth, Streamable HTTP MCP with direct/code modes authenticated by the built-in OAuth 2.1 authorization server or API-key bearer credentials, daily encrypted off-host backups with 30-day retention, waitlist/manual onboarding (`/apply`, operator approval/invoice/provisioning, `/sign-in`, `/connect`/`/connect/authorize` MCP OAuth consent and API-key setup, 30-day manual-approval trial managed from `/account`), credits/annual plans, and authenticated API/web/admin surfaces plus the hosted-only Vessel docs app (`apps/docs` with Fumadocs, Markdown/`llms.txt`/docs search API, OpenAPI reference, and `/docs/<slug...>` pages on its docs origin). Hosted cloud does not read local customer workspaces and never receives, holds, or proxies any user BYOK key. The same OCI images/config schema plus the hosted-only docs image are deployed by CI/CD: pre-deploy backup/migration job, rolling replacement behind external TLS/LB, readiness checks, and rollback to the previous image on failed rollout.
- **Self-host server:** Docker-first release bundle with pinned OCI images for `api`, `worker`, `web`, and `admin`, Compose files, `install.sh`, `update.sh`, and read-only startup config `vessel.json`; changing config requires restart. The hosted-only Vessel docs app is not in the bundle/Compose stack. Optional Firecrawl/embedding sidecars use official upstream Docker images via profiles; Vessel does not rebuild them. Background auto-update is enabled by default in config, installs signed releases when idle, and supports manual `vessel update`/`update.sh`.
- **Self-host / local data:** custom SQLite by default, optional Postgres, local MCP over stdio using an API-key credential, optional remote MCP supporting OAuth and API-key bearer auth, single default tenant scope with parity columns, no external search/cache daemon required, optional local or remote adapters configured by the operator, and user-side BYOK plan analysis.
- **User CLI/MCP install:** verified one-line curl bootstrap installs the native CLI + local stdio MCP, then `vessel setup` detects/selects agents and configures them through versioned official-method adapters (Claude Code, Codex, OpenCode, Cursor, VS Code/Copilot, Antigravity CLI), preferring official CLI/package managers and safely merging fallback config files. Background auto-update is enabled by default; manual `vessel update` remains explicit.
- **Processes, network, and sandbox:** separate `api`, `worker`, `web`, `admin`, and CLI processes plus hosted-only `docs`; API serves HTTP API and `/api/admin/*`, OAuth AS endpoints `/oauth/*` and OAuth discovery metadata `/.well-known/oauth-*`, `/mcp` (hosted and optional self-host remote MCP; local client default is stdio), `/healthz`, `/readyz`, and protected `/metrics`; worker has no public HTTP listener and exposes optional health/metrics only on a loopback/private port; web/admin/docs are stateless Next.js clients. Admin is mounted at `/admin` (reverse proxy routes `/admin/*` to admin, `/api/admin/*` to API) and docs is served on its separate hosted origin. Vessel binds loopback/private interfaces and TLS terminates externally; Blood's unaudited TLS/crypto is not used for public production serving and does not terminate production Postgres TLS. Code-mode JavaScript runs in an isolated QuickJS-class sandbox sidecar measured against its own self-host gate (not counted in the core gate), with allowlisted read-only RPC and hard limits, behind its experimental gate.
- **Configuration and secrets:** one versioned non-secret `vessel.json` read at startup, env `VESSEL_*` overrides, and secrets from env/mounted secret files/secrets manager; secrets never enter DB, config, plans, logs, metrics, or telemetry; server never accepts BYOK keys. Operator CLI commands include `vessel init`, `migrate`, `backup`, `restore`, and `doctor` with non-interactive `--json` output.
- **Operator/admin workflows:** separate operator/admin credentials from tenant credentials in shared deployments, while the self-host local single owner is the implicit operator and hosted bootstrap admin credentials come from configured secrets; admin API + CLI `--json` first with admin web as client. Workflows cover hosted waitlist/application approval, manual invoice/provisioning, trial conversion/downgrade, source enable/disable and library/snapshot archival or purge actions (operator scope, affected counts/states, mandatory reason, audit; snapshots remain immutable), resolver alias overrides with provenance/confidence/global precedence and append-only `library_alias_revisions` history, queue/job controls with required reason for overrides, diagnostics, credential tool-exposure config/tenant policy caps, and append-only operator audit events. Admin web covers `/admin` Overview, `/admin/sources`, `/admin/libraries`, `/admin/aliases`, `/admin/jobs`, `/admin/diagnostics`, `/admin/audit`, and read-only `/admin/settings`; deploy/update/restore status is status-only in UI and CLI/scripts execute them. Auth adapter/scopes keep v1.1 SSO/teamspaces additive.
- **Resource profiles:** self-host/local SQLite core targets `<100 MB` idle RSS, `<1 s` cold start, p95 `<300 ms`, and `1 vCPU / 512 MB` for about 100 libraries (excluding Docker/Next.js/sidecars); self-host Postgres baseline is 2 vCPU / 2 GB configurable; hosted baseline is 4 vCPU / 4 GB app tier (2 API/MCP × 1 vCPU/1 GB, 1 worker × 1 vCPU/1 GB, web 0.5 vCPU/512 MB, admin 0.25 vCPU/256 MB, hosted docs 0.25 vCPU/256 MB) plus Postgres 2 vCPU / 4 GB / 100 GB, with API pool cap 10/replica and worker pool cap 5 total, and scale-out from measured load.
- **Storage adapters:** Postgres and custom SQLite behind one store contract with migrations, snapshots, query pushdown, job claim/lease primitives, parity tests, backup/restore hooks, and optional search/cache/embedding adapters. Migrations are forward-only, lock-protected, backup-before-migrate; restore requires quiescing services and integrity verification.
- **Web/docs/SEO and credentials:** ADR-0009 fixes user/admin/docs IA and routes (`/apply`, `/sign-in`, `/connect` API onboarding plus `/connect/authorize` OAuth consent, `/account` trial lifecycle and Connected apps, admin `/admin/*`, docs `/docs/<slug...>`), design tokens/icons/accessibility/copy, hybrid data fetching, per-credential tool exposure UI/API (API tokens, MCP API-key credentials, and MCP OAuth grants), SEO/GEO (canonical library/version URLs, sitemap/robots, JSON-LD/OpenAPI/Fumadocs docs, Markdown/`llms.txt`/docs search API, server-rendered answer-first content, Core Web Vitals/Lighthouse gates), and Context7 parity roadmap. Reference templates are pinned git submodules with attribution in `THIRD_PARTY_NOTICES.md`; only approved permissive licenses allow direct adaptation, while AGPL/SSPL/enterprise carve-outs are pattern-only.
- **Commercial/licensing:** source-available under BUSL-1.1 with an additional use grant, commercial license for organizational production self-host use, no license-key gate in v1, CLA, conversion to GPL-2.0-or-later after four years, and opt-out anonymous telemetry per ADR-0001/PRIVACY.md. Cloud subscription/tenancy/billing terms are in ADR-0002.

## Cross-cutting invariants

1. **One canonical dataset, many read capabilities.** Docs lookup, source-code retrieval, composition resolution, and upgrade analysis read immutable versioned snapshots from the same dataset; they do not fork ingestion or invent parallel truth.
2. **Sibling capabilities.** Upgrade analysis is not nested inside docs lookup or composition resolution. Upgrade plans may consume composition facts, but composition resolution stays read-only and does not generate plans or choose upgrades.
3. **Plan-only handoff.** Vessel writes plan files and never source changes. Apply, verification, and rollback belong to the user's external agent/tooling under the plan standard.
4. **MCP is read-only.** Direct tools (including source-code tools), code mode, and hosted MCP never auto-index/ingest, mutate workspaces, write plan files, or apply changes. Tool exposure is server-side per credential with tenant policy caps; clients need no flags. Remote MCP requires OAuth 2.1 access tokens from Vessel's built-in MCP authorization server or MCP API-key bearer credentials; local stdio uses API-key credentials from env/OS storage. Both resolve to the same tenant/operator credential policy; OAuth grants are consented through existing Vessel sessions and are not customer SSO/OIDC.
5. **User-side BYOK only for generative analysis.** No Vessel-provided or hosted-held model credential; user-supplied keys are never received, proxied, or persisted by hosted services and never stored in the database, plan, logs, or telemetry. No model execution in core lookup/search/composition. Deterministic evidence and citations remain the source of truth.
6. **Unknown over guessing.** Missing version, constraint, or source evidence returns `unknown` with warnings and candidates; conflicts require recorded citations.
7. **Deterministic extraction is authoritative.** Optional AI extraction enriches only; provenance, hashes, extractor/chunker versions, and snapshots preserve auditability.
8. **Backend-neutral domain.** Storage, search, cache, crawl, extraction, embedding, and model providers are adapters. Postgres/custom SQLite parity and adapter-owned migrations are required.
9. **Tenant and visibility safety.** Private rows are tenant-scoped; public catalog rows remain shared; caches, FTS queries, plans, and workspace reads preserve tenant and allowed-root boundaries.
10. **Agent-first capability contracts.** Every capability has an agent-callable machine-readable contract (MCP method, CLI JSON/non-interactive mode, or API); no capability is human-UI-only. Structured outputs carry stable IDs, schema versions, citations, warnings, and actionable errors; human approval, BYOK, and admin controls remain explicit permissioned gates.
11. **Living architecture document.** Every architectural change updates `ARCHITECTURE.md` alongside the relevant ADR, glossary, interfaces, and tests. Stale contradictions are defects.
12. **One codebase, profile-based deployment.** Self-host Docker bundles and hosted CI/CD deploy the same images, config schema, and domain contracts; the hosted-only docs app is the sole hosted-only surface. Deployment selection is configuration/adapters, never a domain fork. Operator/admin capabilities stay agent-callable and audited.
13. **Web/design/discovery contract.** `packages/ui` exposes `tokens.css` (`light-dark()` semantic roles mapped through Tailwind v4 `@theme inline`), concept-keyed `Icon`/`RichIcon` registries, a theme-provider contract, and shared `cva` + `cn` primitives through declared `package.json#exports` (no barrels). CI gates are `lint:tokens` (zero baseline), `lint:icons`, icon shared-key tests, and contrast/component/accessibility tests; apps mount `@vessel/ui/qa/ui-gallery` at a non-production `/qa/ui` route for rendered-page QA. `apps/web`, `apps/admin`, `apps/docs`, and `packages/ui` follow `DESIGN.md` and ADR-0009: shared semantic tokens/icons/primitives, accessible responsive approved layouts, plan-only/read-only boundaries, server-rendered indexable public library/version/docs pages with canonical URLs/metadata/JSON-LD/sitemap/robots and AI-crawler-ready GEO content, and reference-template/license attribution rules. Library content is never gated behind client-only JS, and tenant-private data never enters public pages, metadata, sitemap, or caches.

## Decision references

- [ADR-0001](docs/adr/0001-license-commercial-terms.md) — license, commercial terms, telemetry.
- [ADR-0002](docs/adr/0002-v1-cloud-subscription.md) — hosted cloud, tenancy, billing, backups, MCP modes.
- [ADR-0003](docs/adr/0003-mcp-contract.md) — MCP transport and tool contract, updated for the plan-only/read-only boundary, OAuth 2.1 and API-key bearer authentication, source-code tools, server-side per-credential tool exposure, and separate direct/code-mode optimization.
- [ADR-0004](docs/adr/0004-storage-backend-strategy.md) — Postgres/custom SQLite adapter strategy.
- [ADR-0005](docs/adr/0005-ingestion-pipeline-queue.md) — ingestion pipeline, queue states, scheduling, operator controls.
- [ADR-0006](docs/adr/0006-storage-schema-retrieval-ranking.md) — schema, snapshots, source-code index/symbol/reference/diff storage, chunking, extraction, retrieval, adapters, backups.
- [ADR-0007](docs/adr/0007-package-composition-upgrade-plan.md) — composition/upgrade data model, release-change extraction, BYOK analysis, plan-file schema and standard, read-only source-diff reconciliation (`api_diff` reserved), and plan-only handoff.
- [ADR-0008](docs/adr/0008-deployment-topology-operator-workflows.md) — deployment topology, self-host Docker packaging and install/update, CLI/MCP install and agent setup, config/secrets, code-mode sandbox, OAuth endpoint routing and auth boundaries, operator workflows, credential tool exposure, hosted-only docs deployment, and hosted resource budgets.
- [ADR-0009](docs/adr/0009-web-surfaces-design-system-tools-seo.md) — web/admin/docs IA, Next.js/frontend hybrid architecture, design system/accessibility/copy, tool exposure UI/source-tool summary, SEO/GEO, reference-template licensing/attribution, and Context7 v1.1 parity roadmap.

## Implementation notes (ticket #30)

- Shared TS contract source: `packages/contracts/src/index.ts` defines `VesselAnswer` schema version `"1"`, stable error codes, direct tool names, credential config shapes, CLI exit codes, and OpenAPI path inventory. `packages/contracts/openapi.json` is generated from that source by `scripts/generate-openapi.mjs`.
- Blood shared surface policy: `packages/core/surface.blood` defines stable API error codes and tool allowlist policy (core always-on, default-on Vessel tools, opt-in source-code pack, individual source choices or explicit source pack).
- `apps/api/main.blood` runs the Blood HTTP router in `app.blood`. The local owner session requires an explicit `VESSEL_DEPLOYMENT_PROFILE=local`, loopback bind and canonical loopback origin. Self-host and hosted requests require provisioned identities; sign-in provisioning belongs to #31. `vessel_session` is HttpOnly, SameSite=Lax and Secure on HTTPS. Cookie mutations require CSRF. The reverse proxy terminates TLS and must redact query strings and authorization headers.
- The API links system OpenSSL 3 libcrypto for randomness, SHA-256 and constant-time comparisons. It uses system libcurl (7.85+ with asynchronous DNS) for verified HTTPS CIMD reads. Each new socket checks the resolved address, with proxies and redirects disabled. Documents are limited to 64 KiB and four seconds. Shared caching requires explicit freshness and excludes private or no-store responses. CIMD accepts clients that also advertise the standard device-code grant, but requires authorization code and drops the device grant before negotiation. Configured clients and DCR accept only supported grants. No Blood TLS termination is involved.
- Discovery uses the configured origin. `/oauth/authorize` binds consent to the session and PKCE. `/api/oauth/consent` inspects and decides the request. `/oauth/token`, `/oauth/register` and `/oauth/revoke` support public MCP clients. Revoking or replaying a refresh token invalidates its token family. The connected grant remains active until the user deletes `/api/credentials/{id}`, which revokes the grant itself. REST keys (`vsl_`), MCP keys (`vsm_`) and access tokens (`vsoa_`) have separate audiences. `/mcp` authenticates and returns a protocol method error until Stage 3B implements execution.
- `/api/catalog/{owner}/{name}` and its `/dependents` child expose canonical `/owner/name` IDs without encoded slashes. `/api/libraries/{canonicalId}` also accepts `~` followed by unpadded base64url of the full ID, including an ecosystem prefix. The HTTP parser rejects encoded slashes before routing. Local workspace reads require an explicitly configured root and open only known manifests and lockfiles without following symlinks. Hosted workspace access is denied. The admin source test validates stored configuration (`details.fetched=false`); ingestion workers own network fetching.
- Migration 0010 adds hashed sessions, clients, CIMD cache, consent, codes, grants and token families. Migration 0011 adds source enablement, tenant policy and an append-only usage ledger. `/api/usage` aggregates recorded calls and charges by scope; local operations record zero charge. Entitlements and billing belong to #31. The database adapters verify migration history and check schema, queue and write access for readiness.
- The API delegates scoped composition, guide and plan preview to `packages/indexed`. It joins active versions with cited Store evidence and uses the resolver and codemod packages for evaluation. API handlers retain authorization, local manifest reads and usage accounting. Search cursors use a shared deployment key across replicas.
- `indexed.catalog(scope, name, version)` returns `Catalog.Found(Selection)` or `Catalog.Ambiguous(canonicalIds)`. Selection preserves aliases, input/suffix versions, available active versions, the actually served snapshot/version and completeness/reason. Preparing and absent versions never claim an exact served version. API catalog/search/dependents share this selection; language is a ranking preference, `include=docs` selects the docs section and `pathGlob` filters paths. Search citations identify snapshot plus chunk, and ambiguity is retained across result pages. Dependents expose the source `version` separately from target `resolvedVersion`; their opaque cursors bind scope, target, target version and relation kinds. Store faults after a valid cursor remain service errors, not invalid cursors.
- `vessel_api.read_dependents(scope, DependentsInput, requestId)` is the transport-neutral, unmetered dependents read seam. It reuses `indexed.catalog`, scoped `Store.dependents` and the catalog metadata serializer; it returns an answer body or typed ambiguity, with distinct catalog, missing-version, invalid-limit, invalid-cursor and sanitized backend failures. Callers authorize the scope and map protocol outcomes; they never decode Store cursors. The HTTP adapter keeps authentication and status/error mapping. Dependents reads preserve the current zero usage-call/zero-charge baseline; search/composition/guide/preview accounting is unchanged. This is not a permanent billing exemption: full surface accounting and hosted #31 reconciliation remain follow-up gates. Documentation snapshot metadata is not a relation-index readiness stamp.
- Composition pairs each manifest with at most one applicable lockfile in its ecosystem: a same-directory lockfile, or an explicitly mapped npm workspace member in a supplied root lockfile. Workspace resolution checks member identity/dependency metadata and the nearest installed entry; ancestry or dependency names alone do not establish installed facts. It records `lockPath` on edges and rejects ambiguous associations. Installed exact/locked values remain separate from available documentation selections. Multiple possible peer versions, unsupported applicability, partial/missing snapshots and incomplete evidence leave compatibility unknown rather than depending on input order. Evidence reads use bounded row/body budgets with explicit overflow/truncation warnings; semantic prerelease metadata does not classify date labels as prereleases.
- Job admission coalesces by source, library and version within scope before enforcing capacity. Worker ticks recheck source identity and enablement before reading. Remote acquisition and production worker configuration remain incomplete; see [API operations and test limits](docs/agents/api-runtime.md).
- Consent separates defaults from tenant-permitted tools. Code exchange and refresh rotation extend DCR retention. Settings and credential configuration changes commit with their audit records; the latest scoped configuration event supplies the update timestamp.
- The four-tool source pack never implicitly enables diff. Explicit diff expands its four prerequisites before tenant caps; if any prerequisite is denied, diff is removed rather than restoring denied tools. Individual source choices remain individual. OAuth grant ceilings and consent narrowing use the effective set, with mandatory core tools preserved.
- CLI: the [Blood CLI runtime](apps/cli/README.md) uses Stage 3A configuration, local-owner Store/Backup adapters, resolver and shared API response formatting. Explicit inline files remain client-side. Local upgrades preview cited changes only. The signed distribution includes Python 3.11+ helpers for agent setup and scoped bearer API calls. Hosted Store access is denied. Restore requires explicit confirmation, quiescence attestation, an idle job check and a reason. Client-side lock ambiguity is rejected until the shared resolver associates directories. Both read transports build previews from cited catalog guides. Atomic job admission/audit and indexed reads await #46. Bootstrap verifies signed assets, integrates PATH and invokes discovery or explicitly selected config-file adapters. Setup validates and normalizes hosted HTTPS origins before adapter commands or config backups/writes. Adapter v2 stages documented Claude Code, OpenCode V2 and Antigravity setup commands in an empty temporary HOME when available, validates their output, then merges with backup/rollback; missing binaries use file adapters. Codex, Cursor and VS Code native methods and live-agent compatibility remain gated. Allowed-root trailing separators are equivalent without relaxing no-follow or sibling boundaries. Local queue rejection includes retry delay and next steps; diagnostics expose limited audit metadata without raw reasons. Cursors stay opaque to the CLI; page-two API failure typing and guide range/schema reconciliation remain #46 gates. Installed CLI and MCP launchers share an idle lock; signed background checks verify installed digests and skip identical content without replacing inodes, with opt-out, version and channel settings. Development binaries do not schedule updates. Local and HTTP dependents reuse `vessel_api.read_dependents` with opaque cursors and distinct backend failures. Guides and previews use `packages/indexed` for active snapshots, range checks and cited evidence. Local job/queue controls call Store’s audited transitions, retry admission and queue controls; only the external restore operation adds a separate audit. Local composition keeps its conservative offline input subset and does not yet attach the API’s full constraint/recipe evidence.
- MCP: `apps/mcp/contract.blood` + `apps/mcp/protocol.blood` implement direct/code-mode tool registries, allowlist filtering, Context7 arg alias normalization, workspace-path denial, and no-apply sandbox boundaries. Entrypoint supports `--describe`/`--tools`.
