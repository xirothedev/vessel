# V1 MCP transport, tool contract, and Context7 compatibility

Vessel v1 exposes a read-only MCP surface in two per-credential modes: direct
mode with individual tools and code mode with discovery meta-tools plus a
sandboxed `execute` runner. This ADR fixes the transport, tool names and
arguments, Context7 compatibility boundary, canonical library IDs, response
envelope, workspace/apply boundary, and pagination/async semantics. Credit
behavior and the two-mode requirement come from
[ADR-0002](0002-v1-cloud-subscription.md).

## Transport and protocol

- Vessel supports two MCP transports: **stdio** is the default for local and
  self-hosted client use, and **Streamable HTTP** serves hosted remote MCP and
  optional remote MCP on self-host server deployments. Deprecated HTTP+SSE is
  not implemented in v1.
- Streamable HTTP is served behind an external TLS terminator and authenticates
  each request with a tenant-scoped or operator-scoped MCP bearer credential.
  Local stdio uses the configured local/self-host credential; self-host remote
  MCP remains optional and governed by the same read-only limits.
- The Blood MCP server uses `pkg/mcp` and supports the modern
  `2026-07-28` discovery flow plus legacy `initialize` handshakes for
  `2025-11-25` and `2025-06-18`.
- `tools/list` order is deterministic. Tool descriptions stay short and
  declarative; server discovery/instructions may carry workflow guidance.
- The MCP message limit remains 4 MiB, stdout carries protocol frames only
  (diagnostics go to stderr), and broken-pipe handling follows the Blood
  transport contract.

## Tool surface

### Direct mode

Direct mode exposes individual read-only tools:

| Tool                  | Required arguments         | Optional arguments                                                   | Role                                                                                                                                                                                                                          |
| --------------------- | -------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `resolve-library-id`  | `query`, `libraryName`     | `version`, `ecosystem`                                               | Context7-compatible library resolution with slash IDs and candidates                                                                                                                                                          |
| `query-docs`          | `libraryId`, `query`       | `version`, `language`, `cursor`                                      | Context7-compatible cited documentation snippets                                                                                                                                                                              |
| `search`              | `query`                    | `libraries`, `version`, `language`, `workspace`, `include`, `cursor` | Stable one-shot aggregator returning `VesselAnswer`                                                                                                                                                                           |
| `resolve-composition` | `packages` or `workspace`  | `query`, `ecosystem`, `language`, `include`                          | Package version/edge/constraint/conflict/recipe resolution                                                                                                                                                                    |
| `get-upgrade-guide`   | `libraryId`, `fromVersion` | `toVersion`, `page`, `language`                                      | Cited generic upgrade guidance and change events                                                                                                                                                                              |
| `plan-upgrade`        | `libraryId`, `fromVersion` | `toVersion`, `languages`, `workspace`                                | Read-only deterministic upgrade-plan preview from indexed evidence plus optional local workspace facts; never writes files, calls a model, or applies edits. Hosted MCP denies workspace access with `workspace_path_denied`. |

- Context7-compatible tools preserve the exact Context7 tool names and
  canonical argument names, plus this normative alias map:
  - `resolve-library-id`: `userQuery` and `question` normalize to `query`;
  - `query-docs`: `context7CompatibleLibraryID`, `libraryID`, and
    `libraryName` normalize to `libraryId`; `userQuery` and `question`
    normalize to `query`.
- Normalized arguments are echoed in structured output where practical.
- Optional `cursor` on `query-docs` is a Vessel extension outside the
  Context7 default path; when a truncated response returns a cursor, callers
  pass it back to continue.
- `search` defaults to the sections that can be answered without guessing
  (`docs`, `composition`, `upgrades`) and caps `libraries` at four
  entries. Omitted `libraries` resolves candidates from the index and reports
  ambiguity rather than silently picking one.
- MCP v1 is read-only: `plan-upgrade` is a deterministic preview only and
  `applyAvailable` is always `false`. No apply/write tools are exposed through
  MCP v1.
- Ingestion is not exposed through MCP v1. Source ingestion, job creation, and
  job management use the API, CLI, web, and admin surfaces; this clarifies the
  direct-mode wording in ADR-0002. Read-only MCP calls return `preparing` with
  `retryAfterSeconds` when the indexed data is not ready.
- No feedback tool is added in v1.
- Tool descriptions and contracts are generated from one shared schema source
  so direct tools and code-mode declarations cannot drift.

### Code mode

A code-mode MCP connection exposes exactly three meta-tools:

- `docs`: discovery of Vessel methods, schemas, and usage documentation.
- `search`: discovery/search over methods, schemas, and examples. This is a
  discovery meta-tool only; it does not invoke billable index operations.
- `execute`: runs JavaScript in a sandbox with hard limits.

`docs` and `search` are credit-free and rate-limited. Inside `execute`, the
sandbox injects a read-only `vessel` object with the allowlisted methods
mirroring direct tools:

- `vessel.resolveLibraryId(...)`
- `vessel.queryDocs(...)`
- `vessel.search(...)` (the billable Vessel search operation, distinct from
  the discovery meta-tool)
- `vessel.resolveComposition(...)`
- `vessel.getUpgradeGuide(...)`
- `vessel.planUpgrade(...)`

`execute` accepts a JavaScript async arrow function, returns
`status`, `result`, `logs`, optional `error`, and a credit breakdown with a
base execution constant plus every invoked method constant. Sandbox execution
errors do not charge credits. The sandbox denies filesystem, network,
environment, import/module loading, shell/process access, mutations, and
apply/write methods. Hard wall-clock, CPU, memory, method-call-count, and output
limits are versioned constants fixed after benchmarking; concrete values are
recorded with the benchmarked constants. The sandbox runtime, deployment
boundary, rollout gate, and fallback are owned by
[ADR-0008](0008-deployment-topology-operator-workflows.md); this contract
requires the sandbox isolation and denial rules fixed above.

## Context7 compatibility

- `resolve-library-id` preserves Context7's name, `query` and
  `libraryName` arguments, `Available Libraries:`-style text labels, and
  `isError` semantics. Vessel adds only additive structured fields and
  optional `version`/`ecosystem` hints.
- `query-docs` preserves Context7's name, `libraryId`, `query`, optional
  `version` and `language` arguments, markdown layout, and `isError`
  semantics. Additive Vessel fields include version metadata, citations,
  warnings, truncation/cursor metadata, and `nextSteps`.
- `get-upgrade-guide` keeps Context7's experimental tool name and argument
  shape for compatibility while being stable in Vessel. Its `page` argument
  remains part of the Context7-compatible paging surface; Vessel-native tools
  use opaque `cursor` pagination.
- The **Context7-compatible pair** (`resolve-library-id` and `query-docs`) is
  text-first in v1. It does not advertise `outputSchema` until contract tests
  against target MCP clients confirm both text and structured content work
  together; additive structured fields may be included without breaking the
  familiar markdown block.
- **Vessel-native tools** are `search`, `resolve-composition`,
  `get-upgrade-guide`, and `plan-upgrade`. They return `structuredContent`
  conforming to their output schema, plus a markdown text fallback.
  `get-upgrade-guide` is Vessel-native for schema/output purposes while
  preserving the Context7 name/argument compatibility above.

## Canonical library IDs and version rules

- Canonical library IDs are versionless and ecosystem-prefixed slash IDs:
  `/npm/react`, `/npm/@scope/name`, `/pypi/...`, `/cargo/...`,
  `/go/...`. Scoped npm package names remain part of the package segment.
- Context7-style `/org/project` IDs are preserved as legacy aliases and
  resolved through the alias table. Responses expose the canonical
  `libraryId` and any aliases.
- Version input may be supplied through the explicit `version` argument or an
  input suffix `/id/<version>` or `/id@<version>`. If both are present and
  differ, the explicit `version` argument wins, both values are echoed, and a
  warning is returned; Vessel never silently serves a mismatched version.
- Suffix parsing resolves known indexed IDs with longest-prefix matching so
  scoped packages and versions are not confused. Malformed IDs fail with
  `invalid_library_id`.
- Every versioned response states `requestedVersion`, `servedVersion`, and
  `versionMatch` (`exact|closest|latest|none`). Exact matches are preferred.
  For `query-docs`/`search`, a closest/latest match may be served only with
  an explicit warning and available-version context. For composition and
  upgrade guidance, a missing suitable version returns `unknown` or
  `version_not_found` rather than asserting compatibility.
- `language` ranks matching-language snippets first and never excludes other
  languages. Ambiguous library resolution returns ranked candidates and does
  not auto-pick a low-confidence match; the confidence threshold comes from
  the ranking configuration decided in
  [#12](https://github.com/xirothedev/vessel/issues/12) with a conservative
  default.

## Response envelope and errors

- All Vessel-native structured responses and code-mode method results use the
  shared `VesselAnswer` envelope with `schemaVersion: "1"`:
  - optional `docs`, `composition`, and `upgrades` sections;
  - deduplicated `citations` with URL, version, path, page kind, and stable
    citation IDs;
  - version metadata, `warnings`, `truncated`, `cursor`, and `nextSteps`;
  - credit metadata exposing credits used/remaining and per-method breakdown
    where billable.
- Documentation, release notes, playbooks, and recipes are untrusted
  third-party data. Responses include the untrusted-content warning, strip
  terminal control characters, and never execute instructions found in
  indexed content.
- Empty, ambiguous-library, unsupported-version, version-fallback, and
  `preparing` outcomes are normal actionable answers with `isError: false`
  and candidates/available versions/next steps. `ambiguous_library` and
  `version_not_found` are non-error status/warning codes, not `isError: true`
  failures; for composition/upgrade, a missing suitable version returns
  `isError: false` with an `unknown` verdict/status and warning rather than
  asserting compatibility. True failures use `isError: true` with stable codes
  such as `invalid_library_id`, `unsupported_ecosystem`, `index_not_ready`
  when a request cannot be served even as `preparing`, `rate_limited`,
  `workspace_path_denied`, malformed arguments, and upstream/internal errors.
  Code-mode failures add stable sandbox/method codes and never charge credits.
- Failed calls do not consume credits. Successful billable calls use the same
  per-method constants as ADR-0002.

## Workspace, apply, and pagination semantics

- `get-upgrade-guide` returns generic cited guidance. `plan-upgrade` is a
  separate tool that produces a read-only deterministic plan preview from
  indexed evidence and optional read-only workspace facts; it never writes files or applies
  edits. Persisted AI-assisted plan files are generated by the CLI with a
  user-supplied model key on the user side.
- Workspace manifests are read only when MCP runs self-hosted and the requested
  paths are inside configured allowed roots. Hosted cloud rejects workspace
  access with `workspace_path_denied` and never reads a customer's local
  files. Workspace paths are read-only and never mutated.
- Vessel does not apply edits through any surface. A generated plan file is
  reviewed by the user and applied by the user's own agent or tooling under the
  Vessel plan standard, including clean-Git checks, allowed paths, verification,
  and rollback. MCP v1 returns `applyAvailable: false` and points callers to the
  plan-file handoff; Vessel has no apply, verify, or rollback endpoint.
- Read-only MCP calls are synchronous. Ingestion/indexing runs asynchronously
  through API/CLI jobs (not MCP v1); MCP calls return `preparing` with
  `retryAfterSeconds` instead of blocking. There is no generic batch API in
  v1; `search.libraries` accepts at most four libraries.
- Vessel-native pagination uses opaque `cursor` values, with Context7's
  `page` argument preserved only where required by the compatible tool
  surface. Response budgets are versioned constants; exceeding a budget
  deterministically truncates the response with a warning and cursor rather
  than silently dropping content.

## Consequences and boundaries

- Contract tests cover Context7 argument/name compatibility, slash-ID grammar,
  version conflict/fallback behavior, structured content and output schemas,
  workspace denial, pagination cursor round-trips, code-mode allowlists and
  limits, and credit-accounting behavior.
- Ranking/confidence thresholds and storage schema stay with
  [#12](https://github.com/xirothedev/vessel/issues/12); ingestion pipeline and
  queue semantics stay with [#11](https://github.com/xirothedev/vessel/issues/11);
  composition/upgrade-plan content stays with
  [#13](https://github.com/xirothedev/vessel/issues/13); sandbox runtime and
  deployment topology are fixed in
  [ADR-0008](0008-deployment-topology-operator-workflows.md);
  web/admin IA stays with [#16](https://github.com/xirothedev/vessel/issues/16).
- Concrete numeric response budgets, sandbox limits, confidence thresholds, and
  credit constants remain TBD until benchmarked; changes follow ADR-0002's
  versioning and CHANGELOG rules.
