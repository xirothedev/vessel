# Search package Glossary

Resolved domain terms for this context. Keep definitions free of implementation details.

- **Search engine stack**: One retrieval/ranking implementation behind the search contract, maintained only as long as needed to benchmark and select the most effective default.
- **Lexical retrieval**: BM25-style term-based retrieval that must work without an external model or search daemon.
- **Hybrid ranking**: Ranking that combines lexical candidates with optional vector or other signals after evaluation shows improvement.
- **Search contract**: The backend-neutral boundary for query normalization, candidate retrieval, ranking, snippets, and optional vectors.
- **Search adapter/provider**: One implementation of the search contract, selected per deployment or backend/deployment profile and evaluated alongside its storage adapter.
- **Cache adapter**: A replaceable derived, non-authoritative cache with tenant/snapshot invalidation, bounded size/TTL, metrics, and database fallback.
- **Reciprocal Rank Fusion (RRF)**: A rank-fusion method combining lexical and optional vector rankings without cross-score calibration.
- **Resolution confidence**: The versioned threshold/margin policy deciding whether exact or fuzzy library matches auto-resolve or return candidates.

- **Candidate pool**: The fixed-size set of top lexical hits (50) that final ranking and optional fusion reorder before the top results are returned.
- **Opaque cursor**: A signed pagination token bound to one tenant scope and one query, rejected when altered or reused elsewhere.
- **Scope key (cache)**: See core; every cache key starts with it so invalidation by tenant is a prefix match.
- **BM25 fallback**: Returning the lexical order unchanged when no usable vector list exists or its model revision is stale.
- **Retrieval page**: One cursor window over the cached, fully ranked result list of a query.
- **Cache provider**: A networked cache layer (Redis/Valkey or Postgres-backed) behind the cache-store contract; backend errors degrade to database reads and never raise.
- **Scoped invalidation**: Removing cache entries by tenant-scope prefix, optionally narrowed to one snapshot, without touching other tenants' entries.
- **Search stack**: The lexical retrieval implementation a backend ships: FTS5 BM25 on SQLite, full-text plus trigram on Postgres, with optional RRF over vectors. No other engine is part of the product.
- **Planted fact**: A token, phrase, or heading the benchmark corpus places in one known chunk so recall can be checked against a known expected hit.
