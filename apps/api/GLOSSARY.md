# API backend Glossary

Resolved domain terms for this context. Keep definitions free of implementation details.

- **API process**: The application process role that exposes the public API, admin API, remote MCP endpoint, health endpoints, and protected metrics.
- **Liveness probe**: A process health check that does not depend on external services.
- **Readiness probe**: A dependency-aware health check for database connectivity, migrations/schema compatibility, writable storage, queue access, and essential runtime state.
- **Admin API**: The admin-authorized API surface shared by the admin web, operator CLI, and automation.
- **Deployment profile**: Startup configuration selecting self-host/local versus hosted behavior, database backend, budgets, sidecars, and auth adapters without a domain fork.
- **Credential metadata**: Scoped credential record for API tokens, MCP API-key credentials, and MCP OAuth grants that stores hashed secret material and metadata such as scopes, MCP mode, tool allowlist, and experimental tool flags.
- **MCP OAuth grant**: Tenant/user-scoped credential created by consented authorization-code + PKCE flow; it stores redacted metadata and token-family hashes, never raw tokens.
- **Protected resource metadata**: RFC 9728 discovery document for the `/mcp` resource naming its authorization server, scopes, and bearer method.
- **Authorization server metadata**: RFC 8414 discovery document for the built-in MCP OAuth authorization server naming its endpoints, PKCE/grant support, and client registration capabilities.
- **Consent request**: Short-lived single-use OAuth authorization request bound to a signed-in session, client, redirect URI, PKCE challenge, resource, and scopes until approved or denied.
- **Token family**: Access and rotating refresh tokens tied to one grant; refresh-token reuse revokes the whole family. A grant stays connected until separately revoked.
- **Tool exposure endpoint**: Account/API/CLI contract for reading and changing per-credential tool allowlist and experimental tool settings within tenant policy caps.

- **Handler contract**: Request-to-response mapping that enforces auth/scope/path boundaries and returns versioned `VesselAnswer` or error envelopes.
- **Workspace path denial**: Hosted composition/preview rejects local workspace paths with `workspace_path_denied`; inline manifests/lockfiles are accepted.
- **Permitted tools**: Choices available at consent under the current tenant policy. Default tools are the initial selection; source tools require explicit consent.
