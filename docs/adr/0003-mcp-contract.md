# V1 MCP transport, tool contract, and Context7 compatibility

Vessel v1 exposes a read-only MCP surface in two per-credential modes: direct
mode with individual tools and code mode with discovery meta-tools plus a
sandboxed `execute` runner. This ADR fixes the transport, OAuth 2.1 and API-key
bearer authentication, tool names and arguments, Context7 compatibility
boundary, source-code tools, server-side per-credential tool exposure,
direct/code-mode optimization, canonical library IDs, response envelope,
workspace/apply boundary, and pagination/async semantics. Credit behavior and the two-mode requirement come from
[ADR-0002](0002-v1-cloud-subscription.md). Source-code tools and server-side
tool exposure were added by ticket [#16](https://github.com/xirothedev/vessel/issues/16)
and are summarized in
[ADR-0009](0009-web-surfaces-design-system-tools-seo.md).

## Transport and protocol

- Vessel supports two MCP transports: **stdio** is the default for local and
  self-hosted client use, and **Streamable HTTP** serves hosted remote MCP and
  optional remote MCP on self-host server deployments. Deprecated HTTP+SSE is
  not implemented in v1.
- Streamable HTTP is served behind an external TLS terminator and authenticates
  each request with either an OAuth 2.1 access token from Vessel's built-in MCP
  authorization server or an API-key bearer MCP credential. Both methods
  resolve to the same tenant/operator-scoped credential policy and per-request
  enforcement. Local stdio uses a configured MCP API-key credential retrieved
  from the environment or OS credential store; self-host remote MCP remains
  optional and governed by the same read-only limits.
- The Blood MCP server uses `pkg/mcp` and supports the modern
  `2026-07-28` discovery flow plus legacy `initialize` handshakes for
  `2025-11-25` and `2025-06-18`.
- `tools/list` order is deterministic. Tool descriptions stay short and
  declarative; server discovery/instructions may carry workflow guidance.
- The MCP message limit remains 4 MiB, stdout carries protocol frames only
  (diagnostics go to stderr), and broken-pipe handling follows the Blood
  transport contract.

## Authentication and authorization

Remote MCP (Streamable HTTP) supports two authentication methods. Both resolve
to the same server-side credential policy (tenant/operator scope, stable scopes,
MCP mode, tool allowlist, experimental flags, and tenant policy caps) on every
request. Stdio uses local credential retrieval from the environment or OS
credential store, not a browser OAuth flow.

1. **OAuth 2.1 access tokens issued by Vessel's built-in MCP authorization
   server.** Vessel acts as both authorization server (AS) and protected
   resource server (RS) for its `/mcp` endpoint. The AS authenticates an
   existing Vessel session (hosted `/sign-in` or self-host implicit
   single-owner session), obtains explicit user consent, and issues
   short-lived opaque bearer access tokens bound to the canonical `/mcp`
   resource. OAuth is for authorizing remote MCP clients; it does not implement
   customer SSO, OIDC, social login, or third-party identity federation, which
   remain v1.1 ([#20](https://github.com/xirothedev/vessel/issues/20)).
2. **Vessel MCP API-key bearer credentials.** A tenant or operator creates an
   `mcp_credential` through the account/admin API or CLI (`/account`); the
   secret is shown once and only its prefix and hash are stored. The key is sent
   as `Authorization: Bearer <key>` on remote Streamable HTTP, or supplied to
   local stdio through the environment/OS credential store. API keys remain a
   first-class fallback for clients that do not implement MCP OAuth and for
   local stdio. They are never placed in URLs, query strings, agent config
   files, logs, or telemetry.

Every protected MCP request presents exactly one bearer credential in the
`Authorization` header (`Authorization: Bearer ...`); tokens in query strings
are rejected. Missing, malformed, expired, revoked, wrong-resource, or
wrong-audience credentials return `401` with a `WWW-Authenticate: Bearer`
challenge. The challenge includes
`resource_metadata="<origin>/.well-known/oauth-protected-resource/mcp"` and
scope guidance (`scope="mcp:read mcp:code"`, narrowed at consent);
invalid/insufficient scope returns `403 insufficient_scope` with the required
scope and resource metadata. OAuth tokens and API keys use distinguishable
prefixes and are resolved by constant-time hash comparison; only hashed token
material, prefixes, and metadata are stored. Revocation takes effect on the
next request; tool/scope configuration changes take effect within about 60
seconds or on a new MCP session/reconnect.

### Discovery metadata

- The RS serves RFC 9728 Protected Resource Metadata at
  `/.well-known/oauth-protected-resource/mcp` and the root fallback
  `/.well-known/oauth-protected-resource`. Both return the configured canonical
  external `resource` ending in `/mcp`, at least one `authorization_servers`
  issuer, `scopes_supported: ["mcp:read", "mcp:code"]`,
  `bearer_methods_supported: ["header"]`, and documentation links. The issuer,
  resource, and endpoints are derived from configured public origin/base URL,
  never from the `Host` header.
- The AS serves RFC 8414 OAuth Authorization Server Metadata at
  `/.well-known/oauth-authorization-server` with the canonical origin as
  `issuer`. Metadata advertises `authorization_endpoint: /oauth/authorize`,
  `token_endpoint: /oauth/token`, `registration_endpoint: /oauth/register`
  (legacy fallback), `revocation_endpoint: /oauth/revoke`,
  `response_types_supported: ["code"]`, `response_modes_supported: ["query"]`,
  `grant_types_supported: ["authorization_code", "refresh_token"]`,
  `code_challenge_methods_supported: ["S256"]`,
  `token_endpoint_auth_methods_supported: ["none"]`,
  `revocation_endpoint_auth_methods_supported: ["none"]`,
  `client_id_metadata_document_supported: true`,
  `authorization_response_iss_parameter_supported: true`, and
  `scopes_supported: ["mcp:read", "mcp:code"]`. OIDC is not advertised and no
  `id_token` or UserInfo endpoint is provided.
- OAuth endpoints and metadata are served by the API process on the configured
  public origin behind the external TLS terminator. Production uses HTTPS; HTTP
  is allowed only for explicit local/self-host development loopback bindings.
  `/oauth/*` and the OAuth well-known paths route to the API process in hosted
  and self-host reverse proxies; `/mcp` remains the Streamable HTTP MCP
  endpoint.

### Client registration, authorization, and token flow

- **Client registration:** v1 accepts public clients only (native/CLI/agent
  clients); confidential client secrets are not issued and
  `token_endpoint_auth_method` is `none`. The AS supports OAuth Client ID
  Metadata Documents (draft-ietf-oauth-client-id-metadata-document-00) as the
  preferred mechanism: an HTTPS URL `client_id` with a path is fetched and
  validated (document `client_id` equals the URL, required fields, valid JSON,
  exact redirect URI match, bounded response size/time, cached per HTTP cache
  headers, and SSRF-safe HTTPS-only fetch rejecting loopback, private, and
  link-local targets after DNS resolution and unsafe redirects). Dynamic Client
  Registration (RFC 7591) at `/oauth/register` remains for backward
  compatibility with older MCP clients: it accepts only public-client metadata,
  issues a `client_id` (no client secret), and is rate-limited, field/size
  validated, and pruned when unused. Pre-registered public client IDs may be
  configured by the operator for first-party/agent adapters; no client secret
  is stored.
- **Redirect URIs:** exact-match to registered client metadata; HTTPS only
  except loopback native redirects (`http://127.0.0.1:<port>/...`,
  `http://[::1]:<port>/...`, and `http://localhost:<port>/...` with explicit
  loopback treatment). No wildcards, fragments, embedded credentials, custom
  URI schemes, or open redirects.
- **Authorization request:** `/oauth/authorize` validates `response_type=code`,
  `client_id`, exact `redirect_uri`, `code_challenge` with
  `code_challenge_method=S256`, requested scopes (subset of supported; `mcp:code`
  requires `mcp:read`), opaque `state` (preserved and echoed), and the RFC 8707
  `resource` parameter (canonical `/mcp` resource; a missing resource defaults
  to the canonical `/mcp` resource for older clients, while a mismatched or
  unknown resource fails `invalid_target`). Validation errors never redirect to
  an unvalidated redirect URI. Successful and error authorization responses
  include the RFC 9207 `iss` parameter.
- **Sign-in and consent:** if no valid same-origin session exists, the browser
  is redirected to `/sign-in?returnTo=<safe authorization path>` (or the
  self-host implicit owner session applies). `/oauth/authorize` then creates a
  short-lived, single-use consent request and redirects to the user web consent
  route `/connect/authorize?request_id=<opaque>`. The consent screen is served
  by `apps/web` as a client of the session-authenticated API contract. It shows
  the client name, redirect origin, requested scopes, selected MCP mode
  (`direct` or `code`), effective tool exposure/experimental choices allowed by
  tenant policy, tenant, and the read-only scope; approve/deny mutations require
  the session cookie and CSRF token. On approve, the AS creates a single-use,
  short-lived authorization code bound to the client, redirect URI, PKCE
  challenge, resource, scopes, user/tenant session, mode, and tool policy, then
  returns/redirects only to the validated redirect URI with `code`, `state`,
  and `iss`. On deny, it redirects with `error=access_denied`, `state`, and
  `iss`. The user can choose a narrower mode/tool exposure within tenant policy;
  a request exceeding tenant policy fails `invalid_scope` or offers only
  allowed choices, never silent escalation.
- **Token exchange:** `POST /oauth/token` accepts
  `application/x-www-form-urlencoded`, requires `client_id`, and verifies the
  single-use authorization code (60-second default lifetime), exact
  `redirect_uri`, exact client/resource match, and PKCE S256 `code_verifier` in
  constant time. It issues an opaque access token (default 15 minutes) and a
  rotating opaque refresh token bound to the same
  client/user/tenant/resource/scopes/grant. Responses are `application/json`
  with `Cache-Control: no-store`, `Pragma: no-cache`, `token_type: "Bearer"`,
  `expires_in`, `scope`, and `resource` where applicable. Refresh-token grants
  use single-use rotation with token-family reuse detection: replay revokes the
  family and returns `invalid_grant`. Codes, access tokens, refresh tokens, PKCE
  verifiers, and client metadata fetch errors never appear in logs, audit
  payloads, or telemetry. The sole URL exception is a single-use code on the
  exact validated client redirect. Tokens and verifiers never enter URLs.
- **Scopes and mode:** `mcp:read` is the baseline required scope for direct-mode
  read access; `mcp:code` adds code-mode `execute` and requires `mcp:read`. A
  direct-mode credential has scopes `["mcp:read"]`; a code-mode credential has
  `["mcp:read", "mcp:code"]`. Per-credential mode, tool allowlist, experimental
  flags, and tenant policy caps further restrict effective tools; no client flag
  or scope can bypass the allowlist or core/experimental rules.
- **Revocation and grant management:** `POST /oauth/revoke` follows RFC 7009
  for public clients (`client_id` + `token`, no client secret), accepting access
  or refresh tokens; revoking a refresh token revokes the token family, and
  revocation is idempotent. OAuth grants appear as redacted `mcp_oauth_grant`
  credentials in the existing credential list/revoke/config contracts
  (`/api/credentials`, `/api/credentials/{id}`,
  `/api/credentials/{id}/config`) and `/account` Connected apps; revoking the
  grant invalidates all access and refresh tokens immediately and removes access
  on the next request. Tool/experimental config changes update the grant
  metadata and apply within about 60 seconds or on reconnect/new session.
  Grants are tenant-scoped; client registration metadata is non-secret and
  shared, while codes, tokens, grants, consent requests, and audit events are
  tenant-scoped and protected by Postgres RLS and application authorization.
- **Security and isolation:** OAuth authorization authenticates only existing
  Vessel hosted/self-host user or implicit owner sessions; it does not create
  tenants/users, offer self-service signup, accept third-party IdPs, or provide
  SSO/OIDC. Operator/admin auth remains separate; REST API tokens remain scoped
  API credentials and are not accepted at `/mcp`; MCP API-key credentials are not
  session credentials and cannot manage accounts. Tokens are audience-bound to
  the canonical `/mcp` resource (RFC 8707/9728) and validated on every request;
  arbitrary token pass-through or token exchange from other issuers is rejected.
  Rate limits apply to registration, authorization, token, refresh, and
  revocation endpoints; body/header sizes are bounded; origin/issuer is fixed
  from configuration.
- **Stdio and setup:** local/self-host stdio uses an MCP API-key credential read
  from `VESSEL_MCP_API_KEY` or the OS credential store; OAuth browser flows are
  not used for stdio. `vessel setup` writes configuration that references
  environment/OS credential storage (never raw secrets) and supports remote
  Streamable HTTP OAuth discovery as well as remote API-key bearer setup.

### OAuth persistence

OAuth state is additive and tenant-scoped where it belongs to a tenant:
non-secret client registration metadata and CIMD cache, `mcp_oauth_grant`
credential metadata (user/tenant, client, resource, scopes, mode, tool
allowlist/experimental flags, status, timestamps), short-lived single-use
consent requests and authorization codes, and hashed access/refresh tokens with
token-family, expiry, resource, scope, and last-used metadata. Raw codes,
tokens, and PKCE verifiers are never stored; only prefixes and cryptographic
hashes are stored and looked up in constant time. Expired rows are cleaned up,
and forward-only migrations follow the current migration registry without
colliding with pending migrations. SQLite and Postgres adapters have parity
tests, and tenant-owned OAuth rows are covered by Postgres RLS and application
authorization.

## Tool surface

### Direct mode

Direct mode exposes individual read-only tools:

| Tool                  | Required arguments                                         | Optional arguments                                                   | Role                                                                                                                                                                                                                                                      |
| --------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `resolve-library-id`  | `query`, `libraryName`                                     | `version`, `ecosystem`                                               | Context7-compatible library resolution with slash IDs and candidates                                                                                                                                                                                      |
| `query-docs`          | `libraryId`, `query`                                       | `version`, `language`, `cursor`                                      | Context7-compatible cited documentation snippets                                                                                                                                                                                                          |
| `search`              | `query`                                                    | `libraries`, `version`, `language`, `workspace`, `include`, `cursor` | Stable one-shot aggregator returning `VesselAnswer`                                                                                                                                                                                                       |
| `get-dependents`      | `libraryId`                                                | `version`, `cursor`                                                  | Read-only reverse-dependency (`Used by`) view over indexed package relations: dependent packages/libraries, relation kinds, specifiers, resolved versions, evidence/citations, and pagination. Never scans a workspace, solves dependencies, or installs. |
| `resolve-composition` | `packages`, inline `manifests`/`lockfiles`, or `workspace` | `query`, `ecosystem`, `language`, `include`                          | Package version/edge/constraint/conflict/recipe resolution over explicit packages, bounded inline manifest/lockfile content, or allowed local workspace facts; hosted rejects `workspace` with `workspace_path_denied`.                                   |
| `get-upgrade-guide`   | `libraryId`, `fromVersion`                                 | `toVersion`, `page`, `language`                                      | Cited generic upgrade guidance and change events                                                                                                                                                                                                          |
| `plan-upgrade`        | `libraryId`, `fromVersion`                                 | `toVersion`, `languages`, `workspace`                                | Read-only deterministic upgrade-plan preview from indexed evidence plus optional local workspace facts; never writes files, calls a model, or applies edits. Hosted MCP denies workspace access with `workspace_path_denied`.                             |

Direct mode also exposes the read-only Context7-compatible source-code tools
`grep-code`, `glob-code`, `read-code`, `find-symbol`, and `diff-code` when
they are enabled for the credential (see [Source-code tools](#source-code-tools-context7-compatible)
and [Per-credential tool exposure](#per-credential-tool-exposure)).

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
- `get-dependents` backs the library page `Used by` tab through the same
  versioned read model exposed by API/CLI. It reads indexed
  `package_relations` (and optional tenant-scoped composition metadata) and
  includes private edges only for the owning tenant; public responses never
  expose tenant-private edges. Results carry cited relation provenance and
  return `preparing` when no index is available rather than crawling or
  inventing edges.
- MCP v1 is read-only: `plan-upgrade` is a deterministic preview only and
  `applyAvailable` is always `false`. No apply/write tools are exposed through
  MCP v1.
- Ingestion is not exposed through MCP v1. Source ingestion, job creation, and
  job management use the API, CLI, web, and admin surfaces; this clarifies the
  direct-mode wording in ADR-0002. Read-only MCP calls return `preparing` with
  `retryAfterSeconds` when the indexed data is not ready.
- Inline `manifests`/`lockfiles` for `resolve-composition` carry bounded raw
  text with relative path/file name and ecosystem, are tenant-scoped private
  request data, are never executed or retained raw by default, and reject
  secret-bearing or oversized content with actionable errors. Hosted MCP
  accepts inline content but denies local workspace paths with
  `workspace_path_denied`.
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
- `vessel.getDependents(...)`
- `vessel.resolveComposition(...)`
- `vessel.getUpgradeGuide(...)`
- `vessel.planUpgrade(...)`
- `vessel.grepCode(...)`
- `vessel.globCode(...)`
- `vessel.readCode(...)`
- `vessel.findSymbol(...)`
- `vessel.diffCode(...)`

Only methods present in the credential's effective tool allowlist are injected
and discoverable; calling a disabled method fails with `tool_disabled` and
charges no credits. `execute` accepts a JavaScript async arrow function, returns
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

### Per-credential tool exposure

Tool exposure is configured **server-side** per credential; MCP clients need
no flags or configuration changes. Both MCP API-key credentials
(`mcp_credential`) and OAuth grants (`mcp_oauth_grant`) carry the same
server-side metadata: MCP mode (`direct` or `code`), stable scopes
(`mcp:read`, and `mcp:code` for code mode), tool allowlist, experimental tool
flags, optional `all_experimental` flag, and creation/last-used/revocation
metadata; raw secrets are shown once and only hashes/metadata are stored. OAuth
grants are created through the consent flow in [Authentication and
authorization](#authentication-and-authorization) and managed through the
credential/account contracts. Tenant policy caps (v1 runtime configuration
managed through admin API/CLI and shown read-only in admin Settings) can disable
OAuth or API-key MCP access, code mode, or experimental tools, or restrict the
effective allowlist.

- **Always-on core:** `resolve-library-id` and `query-docs` are enabled for
  every credential and cannot be disabled, matching the Context7 core pair.
- **Vessel read-only tools:** `search`, `get-dependents`,
  `resolve-composition`, `get-upgrade-guide`, and `plan-upgrade` are
  default-on and configurable per credential (subject to tenant policy caps).
  `get-upgrade-guide` stays stable in Vessel.
- **Source-code pack:** `grep-code`, `glob-code`, `read-code`, and
  `find-symbol` are opt-in experimental tools and off by default in v1.
  `diff-code` is opt-in experimental, requires the source-code pack, and
  enables/assumes the source-code pack when switched on. `all_experimental`
  enables the current and future experimental tools allowed by tenant policy.
- **Discovery and errors:** `tools/list` is deterministic and filtered to the
  effective allowlist; code-mode `docs`/`search` reflect the same allowlist and
  schemas. Calling a disabled tool or method returns stable `tool_disabled` with
  next steps and consumes no credits. Server-provided tools are authoritative;
  no client-side `experimental=1` style flag is supported in v1.
- **Propagation:** remote Streamable HTTP applies changes within about 60
  seconds or immediately on reconnect/new session; local stdio reads the
  credential configuration at startup and applies changes after restart. The
  account UI (`/account` credential detail and Connected apps) and inspect/set
  API/CLI contract are the configuration paths; the full Policies UI is v1.1.
  Revoking an API-key credential or OAuth grant takes effect on the next
  request.

## Source-code tools (Context7-compatible)

Vessel v1 exposes five read-only source-code tools. Names and argument names
preserve Context7 compatibility. They operate **only on already-indexed source
snapshots** for Git-backed libraries/versions (and standalone indexed Git
sources); MCP never triggers ingestion, auto-indexing, or job creation. A
missing source snapshot returns an actionable `source_not_indexed` or
`preparing` response with next steps through API/CLI/web ingestion; a missing
version/tag returns actionable `version_not_found` with available versions.

### Common selectors

- `repo` (required): canonical library ID backed by a Git source (for example
  `/npm/zod`), legacy alias, `owner/repo`, or Git URL for an indexed source.
  `libraryId` is accepted as a legacy alias and normalizes to `repo`. Redirected
  library IDs follow to the current canonical library. `/websites/...` and
  `/llmstxt/...` sources have no searchable source code and return
  `source_not_searchable`.
- `version` (optional): Git tag, release version, or commit selector. Without
  it, or with `latest`, use the newest indexed release or the indexed commit the
  docs snapshot describes. Accept `tag`, `libraryVersion`, `commit`,
  `revision`, `ref`, and `sha` as aliases; all revision selectors must agree
  with any revision in a repository URL. Conflicting or ambiguous selectors are
  rejected before lookup with `invalid_arguments` (this is the Context7
  source-tool behavior; the general doc-tool explicit-version rule above is
  unchanged). Commit prefixes (7–11 hex digits) resolve only when unique in the
  index. A ref containing a slash must use `repo: "owner/repo"` with `version:
"release/v1"`; ambiguous URLs such as `/tree/release/v1` are rejected.
- Resolved `repo`/`version`, canonical library ID, snapshot ID, commit, and
  `versionMatch` are echoed in structured output and citations. A default-branch
  snapshot whose commit and docs snapshot are both older than 30 days includes a
  staleness warning with commit age and docs update date.
- `resolve-library-id` marks libraries whose source is searchable with a
  Context7-compatible notice such as `Source code: searchable with grep-code,
glob-code and read-code`; `diff-code` availability is marked when enabled.

### Tool contracts

| Tool          | Purpose                                                                      | Fields                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `grep-code`   | Search file contents, like ripgrep, over indexed code chunks/files.          | `pattern` (regex, required); `path` (one path, up to 4 files/folders; line ranges rejected); `glob` (leading `!` excludes); `type`; `output_mode` (`content`, `files_with_matches`, `count`); `include_owner` (`content` only; enclosing declaration when available); `-A`, `-B`, `-C`; `-i`, `-F`, `-w`, `-o` (matching text only), `-v` (non-matching lines; not with `-o`); `multiline`; `head_limit`; `offset`. Unsupported fields are rejected.                                                                                                                                                                                                                             |
| `glob-code`   | Find files/folders by name; with `path` and no `pattern`, lists that folder. | `pattern` (for example `**/*client*.ts`); `path`; `head_limit`; `offset`. Marks files excluded from indexing with a reason such as generated/vendor/binary/oversized.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `read-code`   | Read numbered lines of an indexed file.                                      | `file_path` (accepts `#L10-L400`, `src/a.ts:10-20`, and `#L10C2-L20C5` line anchors/ranges; reads the shorter of a conflicting `limit` and range); `offset` (first line, 1-based; `0` is accepted as line 1 for compatibility); `limit` (up to 200 lines per page; no-range reads also stop at 8,000 characters). Reject negatives, fractions, `limit: 0`, or conflicting offsets; return next-page hints.                                                                                                                                                                                                                                                                       |
| `find-symbol` | Find a symbol's definition, references, or outline.                          | `operation` (`definition`, `references`, `outline`); `symbol` (omit for `outline`); `path`; `at` (declaration/use site such as `src/client.ts#L40`); `scope` (file/folder); `target` (binding selector from an ambiguous result); `glob`; `output_mode`; `head_limit` (outline defaults to 50); `offset`. References group by enclosing symbol; unresolved/location-only matches are marked; outlines order main source trees before examples/tests/docs.                                                                                                                                                                                                                        |
| `diff-code`   | Compare two indexed source snapshots between a base and target revision.     | `repo`; `base` (older tag/version); `version` (newer target; explicit target takes precedence over an optional copied `commit`; omitted target uses the latest docs version); `view` (`api` default lists changed exported symbols with possibly breaking first, `name-status`, `stat`, `patch`); `only_breaking` (with `api`, signature-based possibly-breaking filter, not compatibility proof); `symbol` (with `api`/`patch`); `grep`; `path`; `glob`; `scope` (`package` default excludes tests/examples/docs; `repo` whole repository); `head_limit` (default 50, max 500 symbols/files/hunks per page); `offset`. Incomplete results include next-page/narrowing guidance. |

### Source-code response and error rules

- Source-code tools are Vessel-native structured tools: they return
  `structuredContent` conforming to their output schema plus a markdown text
  fallback preserving readable Context7-compatible layout (headers, numbered
  lines, match context, `Next:` guidance where compatible). All results use the
  `VesselAnswer` envelope with an additive optional `code` section containing
  resolved repo/library/version/snapshot/commit metadata, entries/files/symbols
  or diff data, pagination offsets, warnings, citations (snapshot/commit/path/
  line/symbol), and untrusted-content warnings.
- Match/output limits are versioned constants: `grep-code` content pages stop
  at a bounded byte budget (Context7-compatible default about 40 KB) and return
  `more results` with the next offset; `read-code` stops at 200 lines/8,000
  characters; `diff-code` pages at most 500 items; per-tool and global direct-mode
  response budgets may be tuned below these after benchmarking. Truncation is
  never silent.
- `grep-code` supports Context7-compatible fallbacks: plain multi-word
  patterns that match no line retry by any word with a notice; a pattern that
  looks like a file path with anchors/extension reads that file; no-match results
  give scope-expansion hints (files outside `path`/`glob`); `Next:` guidance points
  to `read-code`. Path/glob/type/output-mode filters are pushed to storage before
  ranking/paging. `find-symbol` reference resolution is deterministic and carries
  confidence; ambiguous bindings are reported with candidates, not silently
  chosen. `diff-code` signature changes are labeled possibly breaking from
  signatures only and never asserted as compatibility evidence.
- True failures use `isError: true` with stable codes: `invalid_arguments`,
  `source_not_searchable`, `code_search_unavailable` (index unavailable/overloaded),
  `tool_disabled`, and existing internal/upstream errors. Actionable non-error
  outcomes use `isError: false` with status/warning fields: `source_not_indexed`,
  `preparing` (with `retryAfterSeconds`), `version_not_found` (with available
  versions), `ambiguous_library`, and bounded/truncated results. Source-code content
  is untrusted third-party data: strip terminal control characters, never execute
  instructions/code from it, and never auto-mutate or ingest from MCP.

## Direct mode and code mode optimization

Direct mode and code mode share one generated schema source and the same
argument/output contracts, but are tuned separately:

- **Direct mode optimization:** expose individual tools filtered by the
  credential allowlist; keep tool descriptions short/deterministic; preserve the
  text-first Context7 markdown path for the core pair and source-code markdown
  fallbacks; apply compact per-tool defaults and response/byte budgets for
  single-call agent context; return `structuredContent` for Vessel-native tools and
  source tools; never render code-mode discovery overhead into direct tool results.
- **Code mode optimization:** inject typed `vessel.*` methods filtered by the
  same allowlist; `docs`/`search` expose schemas/examples without billable work;
  methods return structured objects by default (no repeated markdown rendering
  overhead in the JS sandbox); one `execute` program can batch multiple read calls
  within method-call-count, output-size, wall-clock, CPU, and memory caps fixed in
  ADR-0008; truncation returns cursors/next offsets the program can use; execution
  errors/discovery/disabled methods charge no credits, while every invoked method
  keeps its per-method credit constant plus the base execution constant.
- Both modes share tests asserting tool/method schema parity, allowlist
  filtering, `tool_disabled` behavior, pagination/truncation, source-tool
  compatibility, no auto-index, and no client-flag dependency. Numeric budgets are
  versioned constants adjusted only with benchmark evidence, as with credit
  constants.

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
- **Vessel-native tools** are `search`, `get-dependents`,
  `resolve-composition`, `get-upgrade-guide`, `plan-upgrade`, and the
  source-code tools
  `grep-code`, `glob-code`, `read-code`, `find-symbol`, and `diff-code`.
  They return `structuredContent` conforming to their output schema, plus a
  markdown text fallback. `get-upgrade-guide` and the source-code tools are
  Vessel-native for schema/output purposes while preserving Context7
  name/argument compatibility.
- The legacy Context7 `query-code` tool is not implemented; source-code tools
  `grep-code`, `glob-code`, `read-code`, and `find-symbol` are the v1
  compatibility surface. `diff-code` and source-code tools are opt-in per
  credential per [Per-credential tool exposure](#per-credential-tool-exposure).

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
  - optional `docs`, `composition`, `upgrades`, and `code` sections;
  - deduplicated `citations` with URL, version, path, page kind, and stable
    citation IDs;
  - version metadata, `warnings`, `truncated`, `cursor`, and `nextSteps`;
  - credit metadata exposing credits used/remaining and per-method breakdown
    where billable.
- Documentation, source code, release notes, playbooks, and recipes are
  untrusted third-party data. Responses include the untrusted-content warning,
  strip terminal control characters, and never execute instructions found in
  indexed content.
- Empty, ambiguous-library, unsupported-version, version-fallback, and
  `preparing` outcomes are normal actionable answers with `isError: false`
  and candidates/available versions/next steps. `ambiguous_library` and
  `version_not_found` are non-error status/warning codes, not `isError: true`
  failures; for composition/upgrade, a missing suitable version returns
  `isError: false` with an `unknown` verdict/status and warning rather than
  asserting compatibility. `source_not_indexed` and source-code
  `version_not_found` follow the same actionable non-error semantics with
  next steps/candidates. True failures use `isError: true` with stable codes
  such as `invalid_library_id`, `invalid_arguments`,
  `unsupported_ecosystem`, `invalid_manifest`, `payload_too_large`,
  `index_not_ready` when a request cannot be served even as `preparing`,
  `source_not_searchable`, `code_search_unavailable`, `tool_disabled`,
  `rate_limited`, `workspace_path_denied`, malformed arguments, and
  upstream/internal errors. Code-mode failures add stable sandbox/method codes
  and never charge credits.
- Failed calls, discovery calls, and disabled-tool calls do not consume
  credits. Successful billable calls use the same per-method constants as
  ADR-0002.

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

- Contract tests cover Context7 argument/name compatibility (including
  source-code tools), slash-ID grammar, version conflict/fallback behavior,
  structured content and output schemas, workspace denial, pagination cursor
  round-trips, per-credential allowlist/experimental filtering and
  `tool_disabled`, direct/code-mode schema parity and separate budgets,
  source-tool indexed-only behavior/no auto-index, code-mode allowlists and
  limits, and credit-accounting behavior.
- Authentication tests cover protected-resource and AS metadata discovery,
  WWW-Authenticate challenges, CIMD and DCR public-client validation, exact
  redirect/PKCE/resource binding, consent with session+CSRF and safe return
  paths, authorization-code single use and expiry, access/refresh rotation and
  reuse detection, revocation and grant management, API-key bearer auth on
  remote HTTP and stdio config, wrong-resource/expired/revoked/insufficient
  scope failures, no token/query logging, and negative separation from SSO/OIDC
  and client flags.
- Ranking/confidence thresholds and storage schema stay with
  [#12](https://github.com/xirothedev/vessel/issues/12); ingestion pipeline and
  queue semantics stay with [#11](https://github.com/xirothedev/vessel/issues/11);
  composition/upgrade-plan content stays with
  [#13](https://github.com/xirothedev/vessel/issues/13); sandbox runtime and
  deployment topology are fixed in
  [ADR-0008](0008-deployment-topology-operator-workflows.md);
  web/admin/docs IA, design system, tool-config UI, and SEO/GEO are fixed in
  [ADR-0009](0009-web-surfaces-design-system-tools-seo.md).
- Concrete numeric response budgets, sandbox limits, confidence thresholds, and
  credit constants remain TBD until benchmarked; changes follow ADR-0002's
  versioning and CHANGELOG rules.
