# Admin web Glossary

Resolved domain terms for this context. Keep definitions free of implementation details.

- **Source management**: Operator workflows for creating, updating, enabling, disabling, refreshing, and inspecting indexed sources.
- **Resolver alias override**: An operator-managed alias record with provenance, confidence, and precedence rules, distinct from canonical library IDs.
- **Queue control**: Operator actions over ingestion jobs and worker leasing, including pause, resume, drain, cancel, bulk-cancel, retry, and overrides.
- **Operator diagnostic**: Read-only health, queue, worker, sidecar, migration, backup, and resource information shown to authorized operators without exposing secrets or raw private data.
- **Operator audit event**: An append-only record of an operator action with actor, scope, target, reason when required, timestamp, result, and sanitized error code.
