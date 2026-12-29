# Contracts package Glossary

Resolved domain terms for this context. Keep definitions free of implementation details.

- **VesselAnswer**: The shared versioned agent-facing response envelope with optional docs, composition, upgrades, and code sections, citations, warnings, pagination, next steps, and credit metadata.
- **Code answer section**: Optional `code` section of VesselAnswer carrying source-code tool results, citations, pagination, and warnings.
- **Tool exposure configuration**: Versioned credential and tenant-policy metadata controlling effective MCP tool allowlists and experimental flags across modes and discovery.
- **Source-code index contract**: Versioned data shapes for source-code indexes, files, symbols, references, and diffs.

- **Contract source**: TypeScript source defining answer/plan/error/tool/CLI/API shapes and OpenAPI inventory.
- **OpenAPI artifact**: Generated JSON spec derived from shared contracts for drift checks.
