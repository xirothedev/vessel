# CLI Glossary

Resolved domain terms for this context. Keep definitions free of implementation details.

- **User/agent scope**: The CLI permission scope for workspace-aware read and plan workflows available to tenant users and their agents.
- **Tenant-private ingestion scope**: The permission scope for submitting and inspecting a tenant's own ingestion jobs where the subscription plan permits.
- **Operator/admin scope**: The CLI permission scope for shared public-catalog ingestion, queue controls, overrides, diagnostics, and deployment operations.
- **Agent-first surface**: A capability contract that is machine-callable, schema-versioned, non-interactive, and citation-bearing, with human UI as a client rather than the only path.
- **Installer bootstrap**: The one-line curl installation entry point that verifies a signed release and installs the user CLI and local MCP server.
- **Agent adapter**: A versioned integration that detects an agent, uses its official install or MCP configuration method when available, and otherwise safely merges its documented config file.
- **Background auto-update**: The enabled-by-default background process that installs signed new releases when the user installation is idle and makes the new version active on restart or next operation.
- **Self-host server bundle**: The Docker-first release artifact containing Compose files, pinned images, startup config template, and installer/updater scripts.
- **Operator lifecycle command**: A non-interactive, JSON-capable operator command such as `init`, `migrate`, `backup`, `restore`, or `doctor` run against the shared deployment config.
