# V1 web surfaces, design system, tool exposure, and search discovery

Vessel v1 ships three Next.js 16 surfaces built from one design system: the
public user web (`apps/web`), the operator console (`apps/admin`), and the
hosted-only Vessel documentation site (`apps/docs`). This ADR resolves ticket
[#16](https://github.com/xirothedev/vessel/issues/16): frontend stack and data
fetching, app boundaries and template bases, user/admin/docs information
architecture, design tokens and accessibility, copy ownership, MCP tool
exposure and source-code tools, SEO/GEO for library search, reference-template
licensing, and the Context7 parity roadmap. It builds on
[ADR-0002](0002-v1-cloud-subscription.md), [ADR-0003](0003-mcp-contract.md),
[ADR-0006](0006-storage-schema-retrieval-ranking.md),
[ADR-0007](0007-package-composition-upgrade-plan.md), and
[ADR-0008](0008-deployment-topology-operator-workflows.md).

## Scope and boundaries

- Vessel remains **plan-only** and **MCP read-only**. No web, admin, docs, API,
  CLI, or MCP path applies plans, mutates source, executes codemods, runs
  verification, stores `ApplyRun`/`VerificationResult`, or receives/stores BYOK
  model keys. The user web may show deterministic plan previews and hand off
  plan-file generation to the user-side CLI; it never calls a model.
- The user web and admin web are clients of the same agent-first Blood API and
  domain contracts used by CLI and MCP. No capability is UI-only, and every
  mutation has an API/CLI contract and, where operator scope requires it, an
  audit record.
- `apps/docs` is **hosted-only**: it is built and deployed by hosted CI/CD and
  is not part of the Docker Compose self-host bundle. Self-host deployments
  link to the public hosted documentation origin.
- Context7 source-code MCP capabilities (`grep-code`, `glob-code`,
  `read-code`, `find-symbol`, `diff-code`) are added to Vessel v1 behind
  server-side per-credential tool configuration. Context7-like features that
  remain outside v1 are listed in the v1.1 roadmap below; they are not
  silently pulled into v1.
- Remote MCP authentication supports both the built-in OAuth 2.1 authorization
  server and MCP API-key bearer credentials per [ADR-0003](0003-mcp-contract.md).
  OAuth consent is a user-web flow over the existing Vessel session, not
  customer SSO/OIDC/social login; customer SSO/OAuth tenant identity remains
  v1.1 (#20).
- Vessel v1 copy is English-first (`ASD-STE100` Simplified Technical English).
  Vietnamese copy, when added, uses accurate diacritics.

## Frontend stack and configuration baseline

| Area              | Decision                                                                                                                                                                                                                                                                                                  |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Runtime/framework | Next.js **16.5.3** App Router with Turbopack as the default dev/build bundler; React **19.3.1**; TypeScript; Bun 1.5 workspace and Turborepo.                                                                                                                                                             |
| Styling           | Tailwind CSS **v4.3.5** utilities only. Shared semantic tokens live in `packages/ui/tokens.css` and map through Tailwind v4 `@theme inline`; app CSS consumes tokens only. No hand-rolled CSS files or inline `style` objects outside token definitions and unavoidable SVG/canvas/media fallback values. |
| Typography        | Geist and Geist Mono via `next/font`, with 1px-consistent optical sizes and monospace for identifiers, code, versions, paths, and audit details.                                                                                                                                                          |
| Fonts/theme       | One theme provider per app supporting Light / System / Dark; system preference is the default. Shared tokens define both themes.                                                                                                                                                                          |
| Reference bases   | `references/next-shadcn-admin-dashboard` (MIT) for `apps/admin`; `references/fumadocs` (MIT) for the Fumadocs reader layer in `apps/web` and the full docs structure in `apps/docs`. Both are pinned git submodules.                                                                                      |

### Next.js config baseline

Every Next.js app uses this baseline; where an option is experimental it stays
configurable and benchmarked:

- Top-level: `cacheComponents: true`, `partialPrefetching: true`,
  `reactCompiler: true`, `typedRoutes: true`, `output: "standalone"`,
  `poweredByHeader: false`.
- Experimental: `turbopackFileSystemCacheForDev: true`,
  `turbopackFileSystemCacheForBuild: true`, `authInterrupts: true`, and
  `optimizePackageImports` for barrel-heavy dependencies (`@sentry/nextjs`,
  `zod`, `axios`, `shiki`, `@shikijs/langs`, and any measured barrel exports).
- Removed/not used: `viewTransition` and `ppr`; do not enable deprecated
  aliases such as `experimental.cacheComponents`, `experimental.typedRoutes`,
  or `experimental.ppr`.
- Experimental policy: compatible flags may be enabled when benchmarked and
  documented, must be reversible by config, must not change public contracts,
  and must be listed with rollback notes in the implementation PR.
- `src/proxy.ts` is the request-hook convention; `middleware.ts` is never
  created. Every app has one typed route/role registry, and route state lives
  in URL search params.
- App code is server components by default with client islands only for
  interactive state, browser APIs, or TanStack Query. Async `params` and
  `searchParams` are awaited. Heavy charts, editors, and diff viewers use
  `next/dynamic` with `ssr: false` when not needed for first paint.
- Every route boundary provides per-widget Suspense/loading/empty/error states
  with a stable error code and request ID. Shared primitives live once in
  `@vessel/ui`; app-level wrappers stay thin.

### Hybrid data architecture

| Data class                                                                                                                            | Fetching model                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public read models (catalog, library pages, version snapshots, search landing, public upgrade/composition previews, docs app content) | Next.js server components plus Cache Components/Partial Prefetching; `use cache`/tagged cache invalidation on snapshot activation, alias changes, and content updates. No client-only gate for primary content.                                                                                                                                                                                                                                                           |
| Admin, account, private tenant data, mutations, live job/diagnostics/usage views                                                      | TanStack Query on the client calling the Blood HTTP API directly with same-origin authenticated session or scoped bearer credentials. Keys live in `lib/query-keys.ts`; private keys include tenant/user scope.                                                                                                                                                                                                                                                           |
| Auth/session                                                                                                                          | Same-origin **HttpOnly**, `Secure` (on HTTPS), `SameSite` session cookie issued by the Blood API; CSRF protection is mandatory for cookie-authenticated mutations. Hosted surfaces share sign-in through the API auth contract; local/self-host uses an implicit single-owner session for user and operator scopes. The API serves `/oauth/*` and OAuth discovery metadata; the user web hosts `/connect/authorize` consent UI as a client of session+CSRF API contracts. |
| Boundaries                                                                                                                            | Web/admin/docs never open the database or storage directly. There is **no Next API proxy**: RSC reads use the shared API client/server transport, and browser mutations/queries call the Blood API directly on the same origin. Domain mutations do not live in Next server actions.                                                                                                                                                                                      |
| Forms                                                                                                                                 | `react-hook-form` with Zod schema colocated next to each form and mirroring the backend contract; route editors are shared by `/new` and `/[id]`; `*FormModal` only for inline list edits. Native form submission handles IME-safe Enter.                                                                                                                                                                                                                                 |

Every app has its own `AGENTS.md` carrying these rules, the plan-only/MCP
read-only boundary, token/icon/a11y rules, rendered-page verification, and
reference-template reuse rules.

### App boundaries and template reuse

| App/package   | Owns                                                                                                                                                                                                                                                   | Must not do                                                                                                                                                                                 |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web`    | Vessel-owned pages for catalog/search, library/version snapshots, composition, upgrade guidance, connect, sources, and account. Uses **Fumadocs UI 17.x reader layer** only for rendering immutable library snapshot documentation from the Blood API. | Do not embed a second full Fumadocs docs site, call models, store BYOK keys, edit `vessel.json`, apply plans, or read tenant data outside the active tenant/session scope.                  |
| `apps/admin`  | Operator console adapted from `references/next-shadcn-admin-dashboard` (shadcn `radix-nova` / Radix primitives, Next 16.5.3, React Compiler, lucide): Overview, Sources, Libraries, Aliases, Jobs, Diagnostics, Audit, Settings.                       | No UI-only workflows; no `vessel.json` editing; no apply/verify/rollback; no secret display; no direct database access.                                                                     |
| `apps/docs`   | Full Fumadocs structure/features for **Vessel documentation** (guides, concepts, CLI/API/MCP reference, OpenAPI integration, all search features, Markdown, `llms.txt`, docs search API). Hosted-only.                                                 | Not in Docker Compose/self-host; not the library snapshot reader; no analytics, unanswered-question collection, or WebMCP in v1. Follow the `perfect-docs` skill and `apps/docs/AGENTS.md`. |
| `packages/ui` | `tokens.css`, Tailwind v4 theme mapping, shared primitives (`cva` + `cn`), `Icon`/`RichIcon` registries and icon tests.                                                                                                                                | No app-specific data fetching, route registries, or copy owned by a single screen.                                                                                                          |

The Vessel web shell is `@vessel/ui` (shadcn/Radix) around the Fumadocs UI
reader. Fumadocs UI 17 internally uses Base UI primitives; that stays
encapsulated inside the reader and is themed through Vessel tokens. Admin and
docs templates are cloned as read-only reference submodules under
`references/`; implementers read the template's own `AGENTS.md`/README first,
copy/adapt the maximum useful code, and write new code only for missing or
unfit behavior. `npmx.dev` and JSR are UX references only; no code is copied
from them.

## User web information architecture and workflows

### Global navigation and access

- Primary navigation: **Search**, **Libraries**, **Composition**, **Upgrade**,
  **Sources** (private ingestion for paid-plan or active-trial tenants only;
  gated when signed out/free), **Connect**, **Account**. Public help covers
  search, library/version pages, upgrade guides, Connect/install instructions,
  and API quickstart. Hosted onboarding starts at the public `/apply`
  waitlist/application form, then hosted sign-in at `/sign-in` after operator
  approval and manual provisioning. Paid-plan and active-trial tenants get
  private sources and account/credit/billing management; the free tier is
  read-only against the public catalog with a waitlist link and no
  self-service signup. Self-host/local uses a single-owner implicit session.
- Desktop uses a compact top navigation plus a global header search input;
  mobile uses a drawer/sheet with 100% navigation reachability below 1024px.
  URL query state is the source of truth for filters, tabs, pagination, and
  selected panes.

### Routes and flows

| Route                                              | Behavior                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/search?q=&library=&ecosystem=&version=&cursor=`  | Global header and page search. Renders cited answer preview, ranked snippets, facets (`library`, `ecosystem`, `version`), cursor load-more, and loading/empty/error states. No raw JSON response view and no model call. Ambiguous/missing versions show candidates, warnings, and next steps.                                                                                                                                                                                                                                                                                                                      |
| `/libraries`                                       | Public catalog index with pagination and ecosystem/version filters; links to canonical library and version pages.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `/libraries/<ecosystem>/<name>`                    | Versionless canonical library page. Alias paths redirect (308) to the canonical path. Shows overview, latest stable snapshot metadata, and tabs `Docs`, `Composition`, `Upgrades`, `Used by` when the selected version is available. `Used by` is a client of the shared read-only `get-dependents` API/CLI/MCP contract over indexed package relations (no UI-only capability); public responses exclude tenant-private edges.                                                                                                                                                                                     |
| `/libraries/<ecosystem>/<name>/versions/<version>` | Immutable version snapshot page (Q15): canonical self URL, active snapshot/provenance metadata (snapshot ID, source commit/ref, extraction/chunker versions, completeness, timestamps), docs reader, tabs `Docs`, `Composition`, `Upgrades`, `Used by` (same shared `get-dependents` read contract scoped to the version); version switcher warns on closest/latest fallback. Partial/preparing snapshots show an explicit warning and are not indexed.                                                                                                                                                             |
| `/composition`                                     | Explicit package list by default; optional manifest/lockfile upload/paste sends bounded inline content through the shared composition API contract (same contract as API/CLI/MCP inline inputs). Self-host/local may use an allowed-root workspace path; hosted rejects path input with `workspace_path_denied` instead of reading local files. Read-only verdict, packages, documentation snapshots, edges, constraints, conflicts, recipes, citations. No install, solver execution, manifest mutation, or apply; inline content is tenant-scoped request data and is not retained raw by default.                |
| `/upgrade` and library `Upgrades`                  | Filters by range/library. Breaking tri-state/category/date timeline with cited release, migration, and codemod text (as untrusted data) and matching recipes. Deterministic `plan-upgrade` preview with `applyAvailable: false`. Plan file generation is only via CLI BYOK handoff; no model/secret/apply/verify/rollback UI.                                                                                                                                                                                                                                                                                       |
| `/sources`                                         | Gated private ingestion for paid-plan or active-trial tenants: submit/status/refresh private sources, inspect snapshot/job status, warnings, and provenance; the free tier shows upgrade/waitlist guidance and cannot create private jobs.                                                                                                                                                                                                                                                                                                                                                                          |
| `/connect`                                         | API onboarding (hosted API base URL, session and scoped API token authentication, curl/REST examples, OpenAPI/docs links) plus public install command for the CLI/MCP curl bootstrap and `vessel setup`, agent adapter checklist (Claude Code, Codex, OpenCode, Cursor, VS Code/Copilot, Antigravity CLI), stdio vs hosted Streamable HTTP configuration, OAuth discovery/consent setup and API-key bearer setup, and links to docs.                                                                                                                                                                                |
| `/connect/authorize?request_id=<opaque>`           | OAuth consent screen for a pending MCP authorization request (session + CSRF required): shows client name, redirect origin, requested scopes, selected MCP mode (`direct` or `code`), effective tool allowlist/experimental choices allowed by tenant policy, tenant, and read-only scope; approve or deny returns the validated redirect. Safe return paths only; no secrets or tokens are shown.                                                                                                                                                                                                                  |
| `/apply`                                           | Public hosted waitlist/application form (email, organization, intended use, requested plan/trial/free tier, abuse checks) with a confirmation reference ID; no self-service account creation. Operator approval, manual invoice, and provisioning follow ADR-0002.                                                                                                                                                                                                                                                                                                                                                  |
| `/sign-in`                                         | Hosted user sign-in through the Blood API auth contract with safe return paths; self-host/local skips hosted sign-in for the implicit single-owner session.                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `/account`                                         | Hosted plan/trial lifecycle (trial active, conversion pending, paid, or downgraded to free, with next steps), credits, usage ledger, invoices, PayPal hosted links, and top-up status. Create/revoke API tokens with stable/versioned scopes, MCP API-key credentials (`mcp_credential`), and connected OAuth apps/grants (`mcp_oauth_grant`); secrets show once and only hash/metadata remain stored. MCP credential and OAuth grant detail includes per-credential tool allowlist and experimental-tool switches with server-side effect; revoking a grant invalidates its access and refresh tokens immediately. |

Search and library pages use Linear-style URL filters, a peek/preview panel
that preserves the result list, keyboard navigation, and a command palette for
search/navigation quick actions. Citations are precise chips/links that open
the cited section/path at the served snapshot version; copying a citation
copies its stable ID and provenance.

## Admin web information architecture and workflows

- **Base path and ownership:** admin is mounted under the `/admin` base path
  (for example `/admin`, `/admin/sources`); its Next config sets
  `basePath: '/admin'`, while web and docs have no basePath. Hosted and
  self-host reverse proxies route `/admin/*` to the admin process;
  `/api/admin/*` stays on the API process. If hosted uses a dedicated admin
  origin, the same `/admin` base path and auth contract apply. Admin sign-in is
  `/admin/sign-in`; local/self-host single-owner mode has an implicit operator
  session and skips it.
- **Layout:** desktop sidebar; mobile topbar plus drawer. A persistent
  environment banner identifies profile (`local-sqlite`, `self-host-postgres`,
  hosted), environment, and release/update status. Signed-in hosted admin uses
  the shared auth contract.
- **Routes:** `/admin` Overview; `/admin/sources`, `/admin/sources/new`,
  `/admin/sources/[id]` Sources; `/admin/libraries` and
  `/admin/libraries/<ecosystem>/<name>` (with
  `/versions/<version>` snapshot views) Libraries; `/admin/aliases` Aliases;
  `/admin/jobs`, `/admin/jobs/[id]` Jobs; `/admin/diagnostics` Diagnostics;
  `/admin/audit` Audit; `/admin/settings` Settings. Filter/tab/selection
  state lives in URL query parameters.
- **Sections:** **Overview**, **Sources**, **Libraries**, **Aliases**, **Jobs**,
  **Diagnostics**, **Audit**, **Settings**.
- Every capability is built on the admin API/CLI contract; admin web adds no
  UI-only path. Mutations require operator scope and produce append-only audit
  events with actor, scope/tenant, target, reason when required, timestamp,
  result, and sanitized error code.

| Section     | Workflow                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview    | Readiness/health summary, queue/job counts, worker activity, sidecar health, recent diagnostics, backup age, hosted waitlist/onboarding and trial status summaries, and links to actionable sections.                                                                                                                                                                                                                                                             |
| Sources     | List/read/create/update/enable/disable sources via shared route editor at `/admin/sources/new` and `/admin/sources/[id]`: source kind (`registry`, `docs_site`, `git`, `openapi`, `local_dir`), locator/crawl profile, verify/test action before enable, refresh/submit job, status icon plus label, warnings, and destructive confirmations.                                                                                                                     |
| Libraries   | Library/version/snapshot provenance inspection: canonical IDs, aliases, active/partial snapshots, extraction/index metadata, completeness, and citation preview. Operator-scope destructive/archival actions: archive/remove library from catalog, activate/retire candidate snapshots, purge superseded snapshots; snapshots stay immutable (pointer/archival/GC, not mutation) and each action shows affected counts/states, requires a reason, and is audited. |
| Aliases     | Alias CRUD/search with provenance, confidence, documented global resolution precedence, append-only revision history (`library_alias_revisions`), and audit records; canonical IDs are never silently overridden and per-alias precedence is not editable.                                                                                                                                                                                                        |
| Jobs        | Queue/job list and detail with filters in URL state. Controls: estimate, pause, resume, drain, cancel, bulk-cancel, retry, and hard-cap/deep-profile overrides. `drain` keeps queued jobs; `retry` creates a new job with `retry_of`; queued cancel is immediate and running cancel is cooperative; confirmations show affected counts/states and require a reason.                                                                                               |
| Diagnostics | Panels for readiness, workers/leases/heartbeats, circuit breaker, `embedding_pending`, migrations/schema, backups, sidecars, resources/cache, recent sanitized errors. Reproducible URL state for time range, filters, selected panel/tab. Never exposes secrets, raw private documents, or unsanitized paths/URLs.                                                                                                                                               |
| Audit       | Append-only operator audit table with filters in URL state, actor/target/reason/result/error code; export/list via admin API/CLI.                                                                                                                                                                                                                                                                                                                                 |
| Settings    | Read-only filtered effective configuration (`vessel.json` + `VESSEL_*` env + defaults), validation warnings, update/auto-update state, and runtime tenant policy caps. No editing of `vessel.json`; runtime changes go through admin API/CLI and DB. Deploy/update/restore status is status-only in admin UI; CLI/scripts execute those operations.                                                                                                               |

- Hosted waitlist/application review, approval, manual invoice/provisioning,
  trial start/conversion/downgrade, and tenant policy changes are operator
  actions through admin API/CLI with audit; v1 admin web shows status summaries
  and read-only caps, while tenant-management screens remain v1.1.

## Docs app information architecture and routes

`apps/docs` is a hosted-only, separate-origin documentation site built with the
full Fumadocs structure/features and `perfect-docs` rules. Routes relative to
the hosted docs origin:

| Route                         | Behavior                                                                                                                                                                                                                                                                                             |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                           | Docs landing page with quick starts and links to main sections.                                                                                                                                                                                                                                      |
| `/docs/<slug...>`             | Fumadocs pages for quick starts, Learn/Guides/Concepts, CLI/API/MCP reference, OpenAPI-generated endpoint reference, and a dedicated MCP authentication guide covering OAuth discovery/consent/token/revocation and API-key bearer/stdio setup. Stable heading anchors and answer-first SSR content. |
| `/docs/<slug...>.md`          | Per-page Markdown representation matching the canonical docs page, with canonical HTML as the primary URL.                                                                                                                                                                                           |
| `/llms.txt`                   | Curated machine-readable index of public docs and key links.                                                                                                                                                                                                                                         |
| `/api/search`                 | Typed/versioned docs search API using all enabled Fumadocs search features; excludes admin and private pages.                                                                                                                                                                                        |
| `/sitemap.xml`, `/robots.txt` | Generated for public docs only; canonical URLs and `lastmod` from doc/content metadata, not crawl time.                                                                                                                                                                                              |

Redirects cover moved docs URLs. The docs app contains no admin, account,
private tenant, or tenant API/MCP routes; those remain on their owning
surfaces.

## Design system, accessibility, and copy

- Aesthetic direction: **technical editorial docs plus operator console**.
  Generous typography and readable prose in docs/library views; denser, scannable
  tables, badges, and key-value metadata in the operator console. Flat borders,
  minimal shadows, restrained elevation, one accent color, semantic
  success/warning/danger/info tones, and citation/provenance highlights.
- Tokens live in `packages/ui/tokens.css`; Tailwind v4 `@theme inline` maps
  them into utilities. Raw hex values and arbitrary pixel literals are not
  allowed outside token definitions/fallback exceptions (`lint:tokens`
  zero-baseline ratchet). Spacing, radius, typography, color, focus ring, and
  motion tokens are semantic, not screen-specific.
- Icons: functional icons use `lucide-react` only through the `Icon` registry
  (`ICON` concept keys) in `@vessel/ui`; decorative/hero/empty-state icons use
  Phosphor Duotone through `RichIcon`. App code never imports `lucide-react`
  directly and never draws Unicode/emoji icons in JSX. Icon-only controls have
  `aria-label`/`aria-labelledby`; `Icon`/`RichIcon` are `aria-hidden` and
  `focusable="false"`. Shared icon concepts are tested (`ICON_SHARED_KEYS` and
  duplicate-key test).
- Responsive breakpoints: 375px mobile, 768px tablet, 1024–1440px desktop.
  Navigation is fully reachable below 1024px; split panes become drawer/sheet
  drilldowns; dense tables become stacked cards on narrow screens or scroll in
  `overflow-x-auto` containers; breakpoints use CSS-first utilities, never
  `window.innerWidth` state.
- Accessibility: WCAG 2.2 AA contrast, visible `:focus-visible` rings, keyboard
  operation for every control/command palette/peek/table, semantic landmarks
  and heading order, skip link, `aria-live` for async status, forced-colors
  support, reduced-motion support, no color-only status (icon + label + text),
  form controls use `aria-invalid`/`:user-invalid` after interaction, touch
  targets at least 44px.
- Motion is purposeful and short; respect `prefers-reduced-motion`; public
  docs/library pages avoid decorative motion and client-side animation gates.
- File and component rules: domain-role component names (not wizard step
  numbers), flat domain-grouped folders, target <=250 formatted lines and hard
  cap 300 lines, one screen = one file, shared primitives once in `@vessel/ui`
  using `cva` + `cn`, deep workspace imports through declared `package.json`
  exports, no folder barrels, hooks run unconditionally before early returns.
- Copy contract: English-first v1 in ASD-STE100 Simplified Technical English;
  Vietnamese later uses accurate diacritics. The canonical term table and the
  end-user vs admin-console copy boundary live in `DESIGN.md`; feature authors
  draft copy in the PR and the owner gives final approval. Error copy states
  the outcome and next step, includes a stable technical code key, and never
  includes secrets, stack traces, SQL, or raw private data.

### Adopted UX principles (Q15)

1. **Library catalog and immutable snapshots** — canonical library/page URLs,
   versioned snapshots, active-snapshot visibility, provenance metadata, and
   redirects from aliases; never mutate or silently replace a snapshot.
2. **Typed directional relations** — package edges, constraints, conflicts,
   and relations show direction and kind explicitly with source citations;
   never infer compatibility from a version bump alone.
3. **Precise citation UX** — every answer, preview, guide, and plan view
   carries stable citation IDs pointing to snapshot/version/section/path;
   citations open the exact source and can be copied.
4. **Linear-style search** — URL query state, keyboard-first facets/filters,
   result peek without losing list state, cursor load-more, and command palette.
5. **Plan-only upgrade timeline handoff** — tri-state breaking changes,
   categories, dates, cited release/migration text, recipes, deterministic
   preview, and CLI BYOK plan handoff; no apply/verify/rollback or model UI.
6. **Stripe-style credits/usage/keys** — clear plan, credit balance, usage
   ledger, invoices/PayPal links, top-ups, and scoped credential lifecycle with
   one-time secret display and server-side tool configuration.
7. **Vessel queue semantics** — drain keeps queued jobs; retry creates a new
   job with `retry_of`; queued cancel is immediate and running cancel is
   cooperative; confirmations show affected counts/states and require a reason.
8. **Versioned alias override and audit** — alias CRUD carries provenance,
   confidence, the documented global resolution precedence, append-only
   revision history, and audit; canonical IDs win through documented rules and
   per-alias precedence is not editable.
9. **Reproducible diagnostics and audit URL state** — time range, filters,
   tabs, and selection live in the URL; copy/share links faithfully reproduce
   the view; secrets and private content stay redacted.
10. **Source onboarding verify/test** — validate/test a source before enabling
    it, show status as icon plus label, surface actionable warnings/errors, and
    require confirmation, affected counts/states, mandatory reason, and audit
    for destructive source/library actions.
11. **Cross-cutting accessibility and responsive behavior** — focus order,
    keyboard paths, `aria-live`, forced colors, reduced motion, and
    drawer/stack-card responsive layouts apply to every workflow above.

## MCP tool exposure and source-code tools

The normative MCP contract is in [ADR-0003](0003-mcp-contract.md); this ADR
records the product/UI side:

- Vessel v1 adds Context7-compatible read-only source-code tools `grep-code`,
  `glob-code`, `read-code`, `find-symbol`, and `diff-code`; `get-upgrade-guide`
  already exists and stays stable. Source tools operate only on already-indexed
  source snapshots for Git-backed libraries/versions and standalone indexed Git
  sources; MCP never triggers ingestion or auto-indexing. Missing source
  snapshots return actionable `preparing`/`source_not_indexed` responses with
  next steps through API/CLI/web ingestion.
- Direct mode and code mode are optimized separately while sharing one schema
  source. Direct mode exposes individual tools filtered by the credential's
  allowlist with compact Context7-compatible markdown responses and per-tool
  budgets; code mode exposes typed `vessel.*` methods (including
  `vessel.grepCode`, `vessel.globCode`, `vessel.readCode`,
  `vessel.findSymbol`, `vessel.diffCode`), structured results, batching inside
  one sandbox execution, and separate benchmarked response/output budgets.
  Constants are versioned after benchmarking.
- Tool configuration is **server-side per credential**: mode, scope, tool
  allowlist, experimental tool flags, and optional `all_experimental` flag are
  stored in credential metadata (hash/metadata only; raw secret shown once).
  `resolve-library-id` and `query-docs` are always-on; Vessel's existing
  read-only tools are default-on and configurable; source-code tools are
  opt-in/experimental and off by default, with `diff-code` requiring the
  source-code pack. Tenant policy caps (v1 runtime config via admin API/CLI,
  shown read-only in admin Settings) can disable experimental tools; the full
  Policies UI is v1.1. MCP clients need no flags or config changes.
- Changes apply within about 60 seconds or on reconnect for remote Streamable
  HTTP; local stdio reads the credential configuration at startup and applies
  changes on restart. `tools/list` and code-mode discovery reflect the
  effective allowlist; calling a disabled tool returns `tool_disabled` with
  next steps and consumes no credits. `/account` credential detail and
  `/connect` show the effective tools and setup steps; no client-side flags are
  supported in v1.

## SEO and GEO strategy

The goal is for Vessel's public library/version pages and hosted docs to
compete directly with npm and GitHub for library documentation/search queries
and to be citable by generative answer engines.

- **Indexability and canonical URLs:** indexability is classified by page
  type. Canonical `apps/web` library/version pages are indexable only when they
  show a completed, active, public snapshot; partial/preparing snapshots are
  `noindex`. Public catalog `/libraries`, `/connect`, `/apply`, and public
  `apps/docs` pages are indexable independently of any library snapshot state.
  Canonical ecosystem library URL is `/libraries/<ecosystem>/<name>`;
  immutable version URL is `/libraries/<ecosystem>/<name>/versions/<version>`
  with self-canonical URL. Alias paths 308-redirect to canonical URLs and are
  excluded from sitemaps. Tabs/query state canonicalize to the canonical
  library/version URL; `/search?...` and filtered result pages are
  `noindex,follow`. Admin, account, credentials, API/MCP, audit, tenant-private
  sources, and partial/preparing snapshots are `noindex`/disallowed. Self-host
  instances default to noindex unless the operator explicitly configures a
  public origin.
- **Metadata:** `metadataBase` from deployment config, title/description
  templates naming the library, ecosystem, version, and docs page; canonical
  links; Open Graph/Twitter metadata with deterministic generated images;
  `lang="en"` for v1; stable `robots` directives; favicon/manifest; no
  keyword stuffing or fabricated claims.
- **Structured data (JSON-LD):** server-generated from the same typed API data
  as the page: `WebSite` + `SearchAction` pointing to `/search?q={query}`;
  `SoftwareSourceCode` for libraries/versions (`identifier`, `version`,
  `programmingLanguage`, `codeRepository`, `license`, `url`, `sameAs`,
  `datePublished`/`dateModified`); `TechArticle` for library/version docs and
  Vessel docs; `BreadcrumbList`; `ItemList` for catalog/collection pages;
  `FAQPage`/`HowTo` only when visible content genuinely matches. No fake
  ratings/reviews. Validate JSON-LD and metadata in CI.
- **Crawl controls:** `robots.txt` and sitemap indexes generated per profile,
  with `lastmod` from snapshot/release metadata (never crawl time). Hosted
  public origins allow search and AI crawlers by default with an operator
  opt-out/kill switch; admin/account/API/MCP routes are disallowed. Sitemaps
  include public catalog `/libraries`, canonical library/version paths,
  public docs pages, `/connect`, and `/apply`; they update on snapshot
  activation/alias/content invalidation and exclude query/tab URLs and private
  routes.
- **GEO/AI-answer readiness:** render answer-first summaries and core docs in
  the initial server-rendered HTML (no client-only gate), semantic HTML with
  one H1 and stable heading anchors, explicit version/snapshot/source/commit,
  last-updated/last-indexed dates, visible primary-source citations, tables and
  code blocks, entity disambiguation aliases/`sameAs` links to registry and
  source hosts, and internal links between library, version, related docs,
  upgrade, and search pages. Public library/version pages and `apps/docs`
  provide Markdown representations (per-page Markdown/content negotiation and,
  for docs, `llms.txt` plus the docs search API) with canonical HTML as the
  primary URL. Do not add analytics, unpaid-question collection, or WebMCP in
  v1; those are deferred.
- **Performance:** public pages maximize Cache Components/Partial Prefetching,
  stay statically/cache-first with tag invalidation, minimize client JS and
  third-party scripts, optimize fonts/images (above-the-fold media priority),
  and meet Core Web Vitals targets at p75 (LCP <= 2.5s, INP <= 200ms, CLS <=
  0.05, cached TTFB <= 0.5s) with Lighthouse performance/SEO/accessibility/
  best-practices >= 95 in CI and rendered-page QA. Vessel docs app enables all
  Fumadocs search features and the Fumadocs OpenAPI integration for API/MCP
  reference (Scalar only later if needed).

## Licensing, attribution, and reference templates

- Reference templates live under `references/` as pinned git submodules:
  `references/next-shadcn-admin-dashboard` (commit
  `ad671a914423cae2bdc0914352cf3d05cb47a019`, MIT) and `references/fumadocs`
  (commit `b62bc20c3d95d62f3580406d1a8cdc0338daab9d`, MIT). Submodules are
  reference/adaptation inputs, not workspace dependencies; each keeps its full
  `LICENSE`.
- Direct code copying/adaptation is allowed only from MIT, Apache-2.0, BSD, or
  ISC sources with the full license/NOTICE retained and an entry in
  `THIRD_PARTY_NOTICES.md` recording source repository, commit/version,
  license, and files adapted. AGPL/SSPL and enterprise carve-outs such as
  `ee/` directories are **pattern/reference only**; no code is copied from
  them. Context7 is used as a behavioral compatibility reference from public
  docs; no Context7 source code is copied.
- Any submodule bump or copied/adapted snippet updates `THIRD_PARTY_NOTICES.md`
  and preserves required copyright/license headers. `packages/ui` primitives
  ported from shadcn/Radix-style sources carry attribution where required.
- Each app/package has an `AGENTS.md` that requires reading the relevant
  reference template first, maximizing reuse, and customizing only missing or
  unfit parts; docs prose follows the `perfect-docs` skill and docs structure
  rules. `DESIGN.md` is the single design/copy contract and is linked from root
  and app-level agent instructions.

## Context7 parity roadmap (v1 vs v1.1)

Vessel v1 implements the tools and web/admin/docs surfaces above. Remaining
Context7-like features are planned for **v1.1** as separately scoped
implementation tickets, without weakening plan-only or MCP read-only
boundaries. Pricing and plans remain governed by [ADR-0002](0002-v1-cloud-subscription.md).

| Context7-like area                                                                                                              | Vessel v1                                                      | Vessel v1.1 roadmap                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Core docs tools (`resolve-library-id`, `query-docs`), Vessel `search`, composition, upgrade guide, plan preview                 | Yes, read-only                                                 | Improvements benchmarked without contract breakage                                                  |
| Source-code tools (`grep-code`, `glob-code`, `read-code`, `find-symbol`, `diff-code`)                                           | Yes, opt-in per credential, indexed snapshots only             | Parity/optimization improvements                                                                    |
| Per-credential tool allowlist and experimental flags                                                                            | Yes, server-side (better than client flags)                    | Extend with policy presets                                                                          |
| Docs site (HTML, Markdown, `llms.txt`, docs search API, OpenAPI reference)                                                      | Yes in hosted `apps/docs`; analytics/questions/WebMCP deferred | Remaining agent-docs analytics/questions/WebMCP evaluated separately                                |
| Members/teamspaces, roles, invites                                                                                              | Not in v1                                                      | Planned (`#21` v1.1 scope)                                                                          |
| Policies (source-type access, quality filters, allowlists/blocklists, manual selection)                                         | Only credential tool config and tenant policy caps             | Full Policies UI and runtime policies                                                               |
| Rules (teamspace-level context rules)                                                                                           | Not in v1                                                      | Planned                                                                                             |
| Skills over MCP (pinned/latest, approval)                                                                                       | Not in v1                                                      | Planned with explicit approval and trust rules                                                      |
| Library Owners (claiming, usage analytics, gap benchmark, verified badge/PR suggestions)                                        | Not in v1                                                      | Planned                                                                                             |
| Add Library public flow and public Tasklist processing queue                                                                    | Not in v1                                                      | Planned with ingestion/operator review                                                              |
| Additional Context7 source connectors/onboarding flows (for example GitLab/Bitbucket, Confluence/Notion, File/Website/LLMs.txt) | Existing v1 source kinds from ADR-0006 only                    | Planned                                                                                             |
| Documentation feedback (`submit-docs-feedback`)                                                                                 | Not in v1                                                      | Planned, opt-in, privacy-preserving                                                                 |
| Write-capable admin MCP/API parity                                                                                              | Not in v1; MCP remains read-only                               | Not authorized by this roadmap; any MCP write capability requires a new ADR and architecture update |

## Consequences and follow-ups

- Implementation tickets must align existing app scaffolds with the config,
  font, token, reference-template, and AGENTS baselines without breaking
  existing checks. `apps/docs` is scaffolded as a hosted-only Next.js app in
  implementation, not in self-host Compose.
- Source-code schema/index tables, migrations, symbol/diff behavior, and
  parity tests extend ADR-0006/0007 and are required before source tools ship.
- Direct-mode and code-mode response budgets, source-code tool defaults, and
  sandbox/tool-config constants are benchmarked and versioned; tests must
  assert schema parity, allowlist filtering, tool-disabled errors, credit
  accounting, no MCP auto-index, and no client-flag dependency.
- This decision record adds `THIRD_PARTY_NOTICES.md`, per-app/package
  `AGENTS.md` files, research notes in `docs/research/`, glossary entries, and
  updated README/architecture maps. Rendered-page QA verifies responsive,
  accessibility, SEO/GEO metadata/JSON-LD, and performance targets at 375, 768,
  and 1024–1440px.
- v1.1 Context7 parity items are tracked separately; none changes v1 scope,
  pricing, plan-only boundaries, or MCP read-only guarantees.
