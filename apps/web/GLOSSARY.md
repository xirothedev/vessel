# User web Glossary

Resolved domain terms for this context. Keep definitions free of implementation details.

- **Library**: Canonical ecosystem-prefixed identity for a package or documentation set.
- **Library version**: One released or documented version of a library with its snapshot and provenance metadata.
- **Snapshot**: Immutable indexed representation of a library version's documentation and optional source-code context.
- **Alias**: Alternate name or path that resolves to a canonical library ID.
- **Source**: Indexed origin (registry, documentation site, Git repository, OpenAPI spec, or local directory) plus its provenance.
- **Composition**: Read-only description of an explicit package set, inline manifest/lockfile content, or allowed workspace: resolved libraries and versions, edges, constraints, conflicts, recipes, verdict, and citations.
- **Recipe**: Cited, non-executable guidance for composing or configuring packages.
- **Upgrade guide**: Cited generic change guidance for a library version range.
- **Plan preview**: Read-only deterministic upgrade-plan preview assembled from indexed evidence and optional allowed workspace facts.
- **Plan file**: User-reviewed Markdown plan with versioned YAML front matter whose creation happens on the user side.
- **Verdict**: Compatibility result for a composition: `compatible`, `needs_migration`, `incompatible`, or `unknown`.
- **Citation**: Stable reference to an indexed source and version/path/section with an ID that can be copied and opened.
- **Breaking change**: Cited change that affects compatibility; evidence determines the tri-state `yes|no|unknown`.
- **Used by**: Read-only reverse-dependency view showing indexed libraries that depend on the selected library or version, backed by the shared `get-dependents` API/CLI/MCP contract over public or tenant-scoped package relations.
- **Credential**: Scoped access record issued as an API token (stable/versioned scopes), MCP API-key credential (mode and effective tool exposure), or MCP OAuth grant (consented connected app with mode and effective tool exposure), used to authenticate a client.
- **Connected app**: An MCP OAuth grant authorized by a signed-in Vessel user for a specific OAuth client, showing its scopes, mode, tool exposure, and lifecycle metadata.
- **MCP OAuth consent**: The session-authenticated, CSRF-protected approval step where a user authorizes an MCP client to access Vessel on their behalf within a mode and tool allowance.
- **MCP API-key credential**: A once-displayed bearer credential for remote MCP or local stdio; only its prefix and hash are stored.
- **Workspace path denial**: Actionable error when a hosted request asks for local workspace access or a path falls outside allowed roots.
- **Search answer preview**: Cited summary with ranked snippets, facets, pagination, and warnings derived from a VesselAnswer.
- **Tenant-private source**: A private indexed origin scoped to a paid-plan or active-trial tenant; the free tier cannot create private sources.
- **OAuth protected resource metadata**: Public discovery metadata that tells MCP clients which authorization server protects the MCP resource and which scopes and bearer method it accepts.
- **Token family**: The related access and rotating refresh tokens of one OAuth grant; replay of a rotated refresh token revokes the family.
