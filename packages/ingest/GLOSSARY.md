# Ingest package Glossary

Resolved domain terms for this context. Keep definitions free of implementation details.

- **Ingestion job**: A persistent unit of source discovery, fetch/crawl, extraction, dedupe, chunking, persistence, and optional embedding with an explicit lifecycle state.
- **Resource-budget scheduler**: A work-conserving scheduler that derives concurrency from configured CPU, memory, I/O, connection, and storage limits to maximize throughput.
- **Coalescing key**: The tuple of tenant scope, library, canonical source locator, version/ref, and profile used to reuse an active ingestion job.
- **Crawl profile**: A named bounded configuration for source discovery and crawling, such as quick, default, or operator-approved deep.
- **Partial ingestion**: A terminal job outcome where some work succeeded and some was skipped or failed, with a recorded reason and usable committed results.
- **Embedding pending queue**: A durable retry queue that retains chunks or batches when embedding/model services are unavailable and replays them when service returns.
- **Source adapter**: A boundary that discovers/fetches one source type and normalizes it without exposing backend-specific crawler fields to the domain.
