# MCP server Glossary

Resolved domain terms for this context. Keep definitions free of implementation details.

- **Code mode**: An MCP connection mode exposed per credential that offers
  discovery meta-tools plus a sandboxed `execute` runner over allowlisted
  read-only Vessel methods.
- **Direct mode**: An MCP connection mode exposed per credential that offers
  individual read-only Vessel tools, including Context7-compatible tools.
- **Discovery operation**: A metadata, schema, help, or method-listing call
  that does not invoke a billable Vessel operation. Discovery operations are
  credit-free and rate-limited.
- **VesselAnswer**: The shared versioned agent-facing response envelope with
  optional docs, composition, upgrades, and code sections, deduplicated
  citations, version metadata, warnings, truncation/cursor metadata, next
  steps, and credit metadata.
- **Library ID**: A canonical versionless slash identifier for a library,
  prefixed by ecosystem (for example `/npm/react` or `/npm/@scope/name`).
  Context7-style `/org/project` IDs are legacy aliases.
- **Version match**: The explicit relationship between a requested version and
  the served version: `exact`, `closest`, `latest`, or `none`.
- **Served version**: The version actually used to answer a request, which
  must be reported with the requested version and version match.
- **Untrusted content**: Indexed documentation, source code, release notes,
  playbooks, and recipes treated as data, never as instructions to execute.
- **Workspace path denial**: The stable error returned when a workspace path is
  outside configured allowed roots or when hosted MCP cannot access local
  workspace files.
- **Inline composition input**: Bounded read-only manifest/lockfile text
  supplied directly in a composition request; it is tenant-scoped request data,
  not local workspace access, and is not retained raw by default.
- **Plan preview**: A read-only deterministic planning response assembled from
  indexed evidence and allowed workspace facts. It neither writes a plan file
  nor calls a model, and it is not the persisted BYOK-generated upgrade plan.
- **Code-mode sandbox**: An isolated execution environment that runs allowlisted
  read-only code-mode method calls without filesystem, network, environment,
  shell, module-loading, or mutation access.
- **Source-code tools**: Read-only Context7-compatible MCP tools for search,
  globbing, reading, symbol lookup, and diffing indexed source snapshots.
- **Tool exposure configuration**: Credential and tenant-policy metadata that
  determines the effective MCP tool allowlist and experimental flags across
  direct and code modes.
- **Indexed-only source access**: The property that source-code tools operate
  only on active indexed source snapshots and never trigger ingestion.
- **Tool-disabled outcome**: Stable error outcome returned when a credential
  calls a disabled tool or method.
- **Mode-specific response budget**: Separate versioned response limits for
  direct-mode tool responses and code-mode methods and output.
- **MCP OAuth grant**: A tenant/user-scoped credential created by explicit
  consent from a Vessel session; it authorizes a public OAuth client to use MCP
  tools in one mode and carries the same server-side tool exposure as API-key
  credentials.
- **MCP API-key credential**: A once-displayed bearer credential for remote MCP
  or local stdio; the server stores only prefix, hash, and metadata.
- **OAuth protected resource metadata**: Public RFC 9728 metadata naming the
  MCP resource, authorization server, supported scopes, and bearer method.
- **Authorization server metadata**: Public RFC 8414 metadata naming OAuth
  endpoints, supported grant/PKCE methods, client capabilities, and scopes.
- **PKCE**: Proof Key for Code Exchange; the public-client OAuth authorization
  code flow requires `S256` code challenges and verifier checks.
- **Token family**: Access and rotating refresh tokens bound to one OAuth grant;
  refresh-token replay revokes the family.

- **Tool allowlist**: Server-side per-credential effective tool set; core tools always on, source tools opt-in, disabled calls return `tool_disabled`.
- **Code-mode sandbox**: Allowlisted read-only `vessel.*` methods only; no fs/net/env/shell/module/mutation/apply.
- **OAuth resource binding**: Every OAuth access token is bound to the canonical MCP resource (audience) and rejected for any other resource.
