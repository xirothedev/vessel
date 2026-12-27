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
