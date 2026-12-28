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
- **Plan preview**: A read-only deterministic planning response assembled from
  indexed evidence and allowed workspace facts. It neither writes a plan file
  nor calls a model, and it is not the persisted BYOK-generated upgrade plan.
- **Code-mode sandbox**: An isolated execution environment that runs allowlisted
  read-only code-mode method calls without filesystem, network, environment,
  shell, module-loading, or mutation access.
- **Source-code tools**: Opt-in read-only Context7-compatible tools
  `grep-code`, `glob-code`, `read-code`, `find-symbol`, and `diff-code` over
  already-indexed source snapshots; `diff-code` requires the source-search pack.
- **Tool exposure configuration**: Server-side per-credential MCP mode, tool
  allowlist, experimental tool flags, and optional `all_experimental` flag,
  constrained by tenant policy caps; MCP clients need no client-side flags.
- **Indexed-only source access**: Source-code tools query active indexed
  snapshots only; MCP never triggers ingestion or auto-indexing, and missing
  snapshots return actionable `source_not_indexed`/`preparing` responses.
- **Tool-disabled outcome**: Stable error returned for a disabled tool/method
  in direct or code mode; it consumes no credits.
- **Mode-specific response budget**: Versioned benchmarked limits for
  direct-mode tool responses and code-mode method/output/call budgets, tuned
  separately while sharing one schema source.
