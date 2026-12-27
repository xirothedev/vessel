# Search package Glossary

Resolved domain terms for this context. Keep definitions free of implementation details.

- **Search engine stack**: One retrieval/ranking implementation behind the search contract, maintained only as long as needed to benchmark and select the most effective default.
- **Lexical retrieval**: BM25-style term-based retrieval that must work without an external model or search daemon.
- **Hybrid ranking**: Ranking that combines lexical candidates with optional vector or other signals after evaluation shows improvement.
- **Search contract**: The backend-neutral boundary for query normalization, candidate retrieval, ranking, snippets, and optional vectors.
