# Core package Glossary

Resolved domain terms for this context. Keep definitions free of implementation details.

- **Scope key**: The stable text form of a tenant scope (public, one tenant, or the single local owner) that prefixes every cache and index key so tenants never share entries.
- **Canonical ID**: The `/owner/name` identity of a library, optionally prefixed by its ecosystem.
- **Release-date precedence**: The fixed order that prefers registry, Git, OpenAPI, and docs metadata over crawl time, sitemap, HTTP headers, and file mtime; never inferred by a model.
- **Versioned constants**: The ranking, pool, chunk-size, and confidence values (candidate pool 50, top 10, RRF k 60) that change only with benchmark evidence and a version bump; the benchmark record shows they are unchanged.

- **Surface policy**: Shared tool allowlist and API error-code rules used by API/CLI/MCP.
- **Answer schema v1**: Versioned `vessel.answer/v1` envelope with citations, warnings, next steps, and paging.
