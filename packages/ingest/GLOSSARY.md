# Ingest package Glossary

Resolved domain terms for this context. Keep definitions free of implementation details.

- **Ingestion job**: A persistent unit of source discovery, fetch/crawl, extraction, dedupe, chunking, persistence, and optional embedding with an explicit lifecycle state.
- **Resource-budget scheduler**: A work-conserving scheduler that derives concurrency from configured CPU, memory, I/O, connection, and storage limits to maximize throughput.
- **Coalescing key**: The tuple of tenant scope, library, canonical source locator, version/ref, and profile used to reuse an active ingestion job.
- **Crawl profile**: A named bounded configuration for source discovery and crawling, such as quick, default, or operator-approved deep.
- **Partial ingestion**: A terminal job outcome where some work succeeded and some was skipped or failed due to an early-stop/profile rule or partial failure, with a recorded reason and usable committed results. `partial_reason` is `profile_early_stop` or `partial_failure`; `none` means no partial condition was recorded.
- **Cancelled ingestion**: A terminal job outcome reached by explicit cancellation after cooperative cleanup; already committed pages may remain in a partial snapshot/result carrying a cancellation reason.
- **Embedding pending queue**: A durable retry queue in the storage adapter that retains chunks or batches whose embedding failed and replays them when the embedding service returns.
- **Source adapter**: A boundary that discovers/fetches one source type and normalizes it so source-specific fetch and crawler details do not leak into domain records.
- **Deterministic extractor**: The authoritative extraction path that derives versions, release dates, sections, OpenAPI structure, and release-change evidence from reproducible metadata and content.
- **Extraction provider**: A replaceable adapter that converts raw source content into normalized Markdown and candidate structured metadata, with provider/model/schema versions and provenance.
- **AI extraction candidate**: A schema-validated, confidence-tagged fallback field produced by an optional extraction provider that never overrides deterministic authoritative fields.

- **Chunk**: The retrievable unit of text with its heading path, offsets, token estimate, and content hash; chunks never overlap and stay within the 512-token ceiling.
- **Unindexed reason**: The recorded cause (vendor, binary, generated, or oversized) for listing a source file without indexing its content.
- **Benchmark corpus**: The deterministic synthetic documentation set (about 270 chunks per library) the storage benchmark generates through the production chunker, so chunking changes show up in benchmark numbers.
- **Firecrawl sidecar**: An external public-HTTP crawler service referenced by configuration and never rebuilt or vendored by Vessel.
- **Circuit breaker**: A per-provider guard that opens after consecutive embedding failures, cools down, and probes half-open while pending work stays durable.
