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
  optional docs, composition, and upgrades sections, deduplicated citations,
  version metadata, warnings, truncation/cursor metadata, next steps, and
  credit metadata.
- **Library ID**: A canonical versionless slash identifier for a library,
  prefixed by ecosystem (for example `/npm/react` or `/npm/@scope/name`).
  Context7-style `/org/project` IDs are legacy aliases.
- **Version match**: The explicit relationship between a requested version and
  the served version: `exact`, `closest`, `latest`, or `none`.
- **Served version**: The version actually used to answer a request, which
  must be reported with the requested version and version match.
- **Untrusted content**: Indexed documentation, release notes, playbooks, and
  recipes treated as data, never as instructions to execute.
- **Workspace path denial**: The stable error returned when a workspace path is
  outside configured allowed roots or when hosted MCP cannot access local
  workspace files.
- **Plan preview**: A read-only deterministic planning response assembled from
  indexed evidence and allowed workspace facts. It neither writes a plan file
  nor calls a model, and it is not the persisted BYOK-generated upgrade plan.
- **Code-mode sandbox**: An isolated sidecar/process that executes allowlisted
  read-only code-mode method calls in a QuickJS-class JavaScript runtime with no
  filesystem, network, environment, shell, module-loading, or mutation access.
