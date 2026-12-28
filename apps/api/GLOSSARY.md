# API backend Glossary

Resolved domain terms for this context. Keep definitions free of implementation details.

- **API process**: The application process role that exposes the public API, admin API, remote MCP endpoint, health endpoints, and protected metrics.
- **Liveness probe**: A process health check that does not depend on external services.
- **Readiness probe**: A dependency-aware health check for database connectivity, migrations/schema compatibility, writable storage, queue access, and essential runtime state.
- **Admin API**: The admin-authorized API surface shared by the admin web, operator CLI, and automation.
- **Deployment profile**: Startup configuration selecting self-host/local versus hosted behavior, database backend, budgets, sidecars, and auth adapters without a domain fork.
- **Credential metadata**: Scoped credential record storing hash/metadata, MCP mode, scopes, tool allowlist, experimental tool flags, creation/last-used/revocation timestamps; raw secrets are shown once and never stored.
- **Tool exposure endpoint**: Account/API/CLI contract for reading and changing per-credential tool allowlist and experimental tool settings within tenant policy caps.
