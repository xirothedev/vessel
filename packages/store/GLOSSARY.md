# Store package Glossary

Resolved domain terms for this context. Keep definitions free of implementation details.

- **Database adapter**: The boundary that translates the shared storage contract into one database backend's schema, transactions, dialect, migrations, and backend-specific features.
- **Storage backend**: A database engine configuration selected per deployment, such as Postgres for hosted cloud or custom bsqlite-based SQLite for self-host/local.
- **Custom SQLite backend**: The SQLite storage backend derived from bsqlite with a narrow adapter seam for features bsqlite does not yet provide.
- **Backend feature gap**: A capability missing from a database or its base library that is implemented explicitly in that backend's adapter instead of shared domain code.
- **Tenant-scoped private row**: A stored record carrying a tenant identifier and enforced by authorization on every private read, write, index, job, cache, and credential lookup.
- **Snapshot**: An immutable committed collection of document and chunk membership for a library version, with schema, extractor, and chunker versions and completeness metadata.
- **Active snapshot**: The single snapshot pointer a query reads for a tenant scope, library, and version.
- **Schema migration**: A forward-only, numbered schema change owned by one database adapter and recorded in the adapter's schema metadata.
- **Storage contract**: The backend-neutral interface covering canonical records (tenants, libraries, aliases, relationships, sources, versions, documents, chunks, OpenAPI records, and jobs), snapshot activation, retrieval query pushdown, transactions, migrations, job/queue primitives, health checks, and backup/restore hooks.
- **Scope key**: The non-null text form of a row's tenant scope (`public`, `t:<tenant>`, or `local`) that prefixes every unique key and index of tenant-owned data.
- **Logical schema registry**: The backend-neutral list of tables, columns, keys, and immutability flags from which each adapter derives its own DDL.
- **Migration checksum**: The content hash recorded for each applied migration; a mismatch means a released migration was edited.
- **Copy-on-write reuse**: Linking an already stored document and its chunks into a new snapshot instead of storing the same content again.
- **Fault point**: A named place in an adapter operation where the contract suite injects a failure to prove the operation is atomic.
- **FTS ranking seam**: The narrow read-only bridge the custom SQLite backend uses to evaluate BM25 ranking and filter queries its base library does not support.
- **Lexical candidate**: One chunk returned by storage-side BM25 retrieval with its score, snippet, and citation, before final ranking.
- **Citation**: The canonical URL or path, snapshot ID, and content hash that let an answer point at the exact stored evidence.
- **Derived data**: Indexes rebuilt from canonical rows (lexical index, trigram, vectors); excluded from backups and rebuilt on restore.
- **Dependent**: A package or version whose relation targets a given library, listed by the reverse-dependency ("Used by") query.
- **Unindexed file**: A repository file listed in a code index without being indexed, with its reason (binary, generated, vendor, oversized).
- **Diff inputs**: The changed files, content hashes, and symbols between two indexed snapshots, from which a diff is derived on demand.
- **Lease**: A worker's time-bounded claim on a queued job, extended by heartbeats and reclaimed as a new attempt when it expires.
- **Coalescing key**: The key that makes repeated requests for the same live work one job.
- **Embedding pending marker**: An idempotent record that a chunk's content still needs an embedding for one model revision.
- **Row-level security context**: The per-transaction scope key and tenant ID a Postgres session sets so database policies confine every statement to public rows plus that scope's own rows, even without the application filter.
- **Application role**: The non-owner, non-bypass database role Store operations connect as; the owner role runs migrations, index rebuilds, and dumps.
- **Operator hook**: An operator-configured command (managed snapshot, point-in-time marker) that reports unsupported until configured instead of silently succeeding.
- **Busy wait**: The bounded retry (20 ms steps, about five seconds) a SQLite handle makes when another connection holds a lock, before reporting that the database is busy.
- **Self-host resource gate**: The ADR-0004/0008 limits for the SQLite core (idle RSS, cold start, p95 query latency, one vCPU and 512 MB) that the storage benchmark must meet without relaxing.
