# Search package Glossary

Resolved domain terms for this context. Keep definitions free of implementation details.

- **Search engine stack**: One retrieval/ranking implementation behind the search contract, maintained only as long as needed to benchmark and select the most effective default.
- **Lexical retrieval**: BM25-style term-based retrieval that must work without an external model or search daemon.
- **Hybrid ranking**: Ranking that combines lexical candidates with optional vector or other signals after evaluation shows improvement.
- **Search contract**: The backend-neutral boundary for query normalization, candidate retrieval, ranking, snippets, and optional vectors.
- **Search adapter/provider**: One implementation of the search contract, selected per deployment and benchmarked independently from the storage backend.
- **Cache adapter**: A replaceable derived-cache implementation (native in-process, Redis/Valkey, Postgres-backed, or another provider) with tenant/snapshot invalidation and database fallback.
- **Reciprocal Rank Fusion (RRF)**: A rank-fusion method combining lexical and optional vector rankings without cross-score calibration.
- **Resolution confidence**: The versioned threshold/margin policy deciding whether exact or fuzzy library matches auto-resolve or return candidates.
