# Contracts package Glossary

Resolved domain terms for this context. Keep definitions free of implementation details.

- **VesselAnswer**: The shared versioned agent-facing response envelope with optional docs, composition, upgrades, and code sections, citations, warnings, pagination, next steps, and credit metadata.
- **Code answer section**: Optional `code` section of VesselAnswer carrying source-code tool results, snapshot/commit/path/line/symbol citations, pagination offsets, staleness warnings, and untrusted-content notices.
- **Tool exposure configuration**: Versioned credential and tenant-policy metadata controlling the effective MCP tool allowlist and experimental flags across direct/code mode and tool discovery.
- **Source-code index contract**: Versioned code index, file, symbol, reference, and diff shapes shared by storage, retrieval, API, MCP, and documentation.
