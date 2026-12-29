# CLI Glossary

Resolved domain terms for this context. Keep definitions free of implementation details.

- **User/agent scope**: The CLI permission scope for workspace-aware read and plan workflows available to tenant users and their agents.
- **Tenant-private ingestion scope**: The permission scope for submitting and inspecting a tenant's own ingestion jobs where the subscription plan permits.
- **Operator/admin scope**: The CLI permission scope for shared public-catalog ingestion, queue controls, overrides, diagnostics, and deployment operations.
- **Agent-first surface**: A capability contract that is machine-callable, schema-versioned, non-interactive, and citation-bearing, with human UI as a client rather than the only path.
- **Installer bootstrap**: The one-line user installation entry point that verifies a signed release and installs the CLI and local MCP server.
- **Agent adapter**: A versioned integration that detects an agent, uses its official install or MCP configuration method when available, and otherwise safely merges its documented config file.
- **Background auto-update**: The enabled-by-default background behavior that installs signed releases for user CLI/MCP installations when idle and makes the new version active on restart or next operation.
- **Server auto-update**: The enabled-by-default background behavior for self-host deployments that installs a signed release when the server is idle, runs backup/migration, and restarts services with health verification.
- **Self-host server bundle**: The versioned self-host release artifact containing the server services, startup config template, and installer/updater tooling.
- **Operator lifecycle command**: A non-interactive, JSON-capable operator command such as `init`, `migrate`, `backup`, `restore`, or `doctor` run against the shared deployment config.

- **Command dispatch**: `command.blood` parses argv into typed commands with `--json` and stable exit codes.
- **Bootstrap installer**: User-side script that installs CLI/MCP binaries and points to `vessel setup`; BYOK keys remain user-side.
