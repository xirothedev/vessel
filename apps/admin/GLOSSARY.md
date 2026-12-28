# Admin web Glossary

Resolved domain terms for this context. Keep definitions free of implementation details.

- **Source management**: Operator workflows for creating, updating, enabling, disabling, refreshing, and inspecting indexed sources.
- **Resolver alias override**: An operator-managed alias record with provenance, confidence, and precedence rules, distinct from canonical library IDs.
- **Queue control**: Operator actions over ingestion jobs and worker leasing, including pause, resume, drain, cancel, bulk-cancel, retry, and overrides.
- **Drain**: Queue control that stops claiming new work while preserving already queued jobs.
- **Operator diagnostic**: Read-only health, queue, worker, sidecar, migration, backup, and resource information shown to authorized operators without exposing secrets or raw private data.
- **Operator audit event**: An append-only record of an operator action with actor, scope, target, reason when required, timestamp, result, and sanitized error code.
- **Documentation snapshot**: Immutable indexed documentation/content for a library version and source set, with completeness and provenance metadata.
- **Source-code index**: Immutable snapshot-scoped code files, symbols, references, and source chunks supporting read-only source-code MCP tools; MCP never triggers indexing.
- **Credential tool configuration**: Server-side per-credential MCP mode, tool allowlist, experimental tool flags, and optional `all_experimental` flag; core `resolve-library-id`/`query-docs` are always on and MCP clients need no flags.
- **Tenant tool policy cap**: Runtime operator/admin restriction on credential tool exposure in v1, shown read-only in admin Settings; the full Policies UI is v1.1.
- **Tool-disabled outcome**: Stable error returned when a credential requests a tool outside its effective allowlist; it consumes no credits.
- **Vessel docs app**: Hosted-only Vessel documentation site built with Fumadocs; it is not included in the self-host Docker/Compose bundle.
