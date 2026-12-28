# Admin web Glossary

Resolved domain terms for this context. Keep definitions free of implementation details.

- **Source management**: Operator workflows for creating, updating, enabling, disabling, refreshing, and inspecting indexed sources.
- **Resolver alias override**: An operator-managed alias record with provenance, confidence, append-only revision history, and audit under the documented global resolution precedence, distinct from canonical library IDs.
- **Queue control**: Operator actions over ingestion jobs and worker leasing, including pause, resume, drain, cancel, bulk-cancel, retry, and overrides.
- **Drain**: Queue control that stops claiming new work while preserving already queued jobs.
- **Operator diagnostic**: Read-only health, queue, worker, sidecar, migration, backup, and resource information available to authorized operators, excluding secrets and raw private data.
- **Operator audit event**: An append-only record of an operator action with actor, scope, target, reason when required, timestamp, result, and sanitized error code.
- **Documentation snapshot**: Immutable indexed documentation/content for a library version and source set, with completeness and provenance metadata.
- **Source-code index**: Immutable snapshot-scoped code files, symbols, references, and source chunks derived from a source snapshot.
- **Credential tool configuration**: Server-side per-credential settings that determine effective MCP tool exposure across modes.
- **Tenant tool policy cap**: An upper bound set by tenant policy on credential tool exposure.
- **Tool-disabled outcome**: Stable error outcome when a credential requests a tool outside its effective allowlist.
- **Vessel docs app**: Hosted-only Vessel documentation application built on Fumadocs.
