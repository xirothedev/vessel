# API backend Glossary

Resolved domain terms for this context. Keep definitions free of implementation details.

- **API process**: The stateless Blood HTTP process serving the HTTP API, admin API, Streamable HTTP MCP endpoint, health endpoints, and protected metrics.
- **Liveness probe**: A process health check that does not depend on external services.
- **Readiness probe**: A dependency-aware health check for database connectivity, migrations/schema compatibility, writable storage, queue access, and essential runtime state.
- **Operator API**: The admin-authorized API surface shared by the admin web, operator CLI, and automation.
- **Deployment profile**: Startup configuration selecting self-host/local versus hosted behavior, database backend, budgets, sidecars, and auth adapters without a domain fork.
