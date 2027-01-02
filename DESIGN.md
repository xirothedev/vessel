# Vessel Design Contract

This file owns UI and UX design specifications for `apps/web`, `apps/admin`, and
`apps/docs`, plus shared tokens/primitives in `packages/ui`: aesthetic
direction, semantic tokens, icon rules, component conventions, responsive and
accessibility rules, information architecture, UX principles, copy ownership,
and SEO/GEO content rules. Normative architecture decisions live in
[`docs/adr/0009-web-surfaces-design-system-tools-seo.md`](docs/adr/0009-web-surfaces-design-system-tools-seo.md)
and [ADR-0003](docs/adr/0003-mcp-contract.md)/[ADR-0007](docs/adr/0007-package-composition-upgrade-plan.md)/[ADR-0008](docs/adr/0008-deployment-topology-operator-workflows.md).
Keep glossary files strictly as glossaries; do not move design rules there.

## Status

UI/UX decisions are locked by ADR-0009 (ticket #16). `apps/web` and
`apps/admin` are the user and operator clients; `apps/docs` is the hosted-only
Vessel documentation site. All three are Next.js 16 surfaces over the same
agent-first Blood API contracts. Vessel remains plan-only and MCP read-only:
no UI exposes apply, verify, rollback, model-key storage, or UI-only
capabilities.

## Aesthetic direction and tokens

- **Direction:** technical editorial docs plus operator console. Library and
  documentation views are readable, calm, and typographic; admin views are
  scannable, dense, and precise. One accent color, flat borders, minimal
  shadows, restrained elevation, and clear status tones.
- **Token source:** shared semantic tokens live in `packages/ui/tokens.css`
  and map into Tailwind v4 via `@theme inline`. Apps consume tokens through
  utilities or `var(--color-*)` where CSS variables are required. Raw hex
  values, arbitrary pixel literals, and screen-specific colors are not allowed
  outside token definitions and documented fallback exceptions (SVG/canvas/
  `themeColor`/media fallbacks); `lint:tokens` ratchets the baseline to zero.
- **Utilities only:** Tailwind v4 utilities are the styling mechanism. No
  hand-rolled CSS files or inline `style={{}}` objects. Wrap element resets in
  `@layer base`; add `@source` paths so monorepo UI package files are scanned.
  Use Tailwind v4 names (`shadow-xs`, `rounded-sm`, `bg-linear-*`,
  `outline-hidden`, etc.).
- **Typography:** Geist for UI/prose and Geist Mono for code, identifiers,
  versions, paths, hashes, and audit details, loaded through `next/font`. Use
  tokenized type scale, leading, and tracking; never arbitrary pixel sizes.
- **Theme:** one theme provider per app supporting Light, System, and Dark;
  System is the default. Tokens define both themes with WCAG 2.2 AA contrast.
- **Color roles:** background, surface, raised, overlay, border/line, primary/
  secondary/muted text, one accent, semantic success/warning/danger/info,
  citation/provenance highlight, focus ring, and code syntax tokens. Status is
  always paired with icon and text label, never color alone.
- **Shape/elevation/motion:** flat borders and minimal shadows; purposeful,
  short transitions using motion tokens. Respect `prefers-reduced-motion`;
  public docs/library pages avoid decorative motion and animation-gated
  content.

## Icons, primitives, and component rules

- **Functional icons:** `lucide-react` only through the `Icon` registry in
  `@vessel/ui` (`<Icon icon={ICON.<concept>} />`). Never import `lucide-react`
  in app code.
- **Decorative icons:** Phosphor Duotone through `RichIcon` for hero,
  empty-state, or illustration moments. Never draw Unicode glyphs/emojis as
  icons in JSX.
- **Accessibility of icons:** `Icon` and `RichIcon` set `aria-hidden="true"`
  and `focusable="false"`; every icon-only button/link has an
  `aria-label` or `aria-labelledby`. Record intentionally shared icon concepts
  in `ICON_SHARED_KEYS`; a test fails unrecorded duplicates. CI runs
  `lint:icons`.
- **Shared primitives:** Button, IconButton, Input, Textarea, Select, Dialog/
  Sheet, Tabs, Badge, Alert/Callout, Toast, Tooltip, Popover, CommandPalette,
  DataTable, Pagination, Breadcrumb, CitationChip, ProvenanceBadge,
  StatusIconLabel, CodeBlock, DiffViewer, EmptyState, Skeleton, ErrorState,
  ConfirmDialog, and RouteEditor live once in `@vessel/ui` with `cva` + `cn`.
  Fold variants into the shared component and delete app-local copies.
- **Naming/structure:** name by domain role (`library-version-header.tsx`,
  `source-route-editor.tsx`), not wizard step numbers; flat domain-grouped
  folders; one screen = one file; target <=250 formatted lines and hard cap 300
  lines; workspace imports only through declared `package.json` exports; no
  folder barrel files; hooks run unconditionally before early returns.
- **Forms:** use native form implicit submission where possible; custom Enter
  handlers must be IME-safe (`isImeSafeEnter`). Use `react-hook-form` + Zod
  schemas colocated with forms (skip RHF only for trivial required-only
  forms). Route editors are shared by `/new` and `/[id]`; `*FormModal` dialogs
  only for inline list edits. Style `aria-invalid`/`:user-invalid` after
  interaction.
- **Data/util separation:** pure view-model modules must not import UI or
  TanStack Query hooks; keep URL/state helpers and cache appliers unit-testable.

## Responsive and accessibility contract

- **Breakpoints:** 375px mobile, 768px tablet, 1024–1440px desktop. Use
  CSS-first `md:`/`lg:`/`xl:` utilities; never `window.innerWidth` state.
- **Navigation:** all primary navigation is reachable below 1024px via
  drawer/sheet; split panes become responsive drilldowns; dense tables become
  stacked cards or scroll inside `overflow-x-auto` containers.
- **Keyboard and focus:** visible `:focus-visible` rings; command palette
  (Cmd/Ctrl+K and `/` where appropriate), search results, tabs, peeks, and
  dialogs are fully keyboard operable with predictable focus order/return.
  Skip link, semantic landmarks, one visible H1, logical heading order.
- **Status and async:** `aria-live` announces async status in plain text;
  loading/empty/error states are explicit per widget; errors show a stable
  code key and request ID without secrets, stack traces, SQL, or raw private
  data.
- **Compatibility:** forced-colors support, reduced-motion support, WCAG 2.2
  AA contrast, 44px minimum touch targets, no color-only status; primary media
  above the fold uses `priority`/`fetchpriority="high"`; lazy-load below-fold
  media.

## Information architecture

### User web (`apps/web`)

- Global nav: Search, Libraries, Composition, Upgrade, Sources, Connect,
  Account. Public help covers search, libraries, upgrade guides, Connect, and
  API quickstart. Hosted onboarding has a public waitlist/application at
  `/apply`, hosted sign-in at `/sign-in`, and a manual-approval 30-day trial
  with paid-plan entitlements (including private data and MCP direct/code
  modes); paid-plan and active-trial tenants get private sources, while the
  free tier is public-catalog read-only with a waitlist link and no
  self-service signup. Self-host/local uses an implicit single-owner session.
- Shell: global header search plus Vessel shell `@vessel/ui`; library snapshot
  documentation renders through the **Fumadocs UI 17.x reader layer** from the
  Blood API only. Catalog/search/composition/upgrade/connect/account/sources
  are Vessel-owned pages.
- Routes:
  - `/search?q=&library=&ecosystem=&version=&cursor=` — cited answer preview,
    ranked snippets, facets, cursor load-more, loading/empty/error states; URL
    query state is authoritative; no raw JSON view or model call.
  - `/libraries` — public catalog with filters/pagination.
  - `/libraries/<ecosystem>/<name>` — versionless canonical library page;
    alias paths 308-redirect; tabs Docs, Composition, Upgrades, Used by; the
    Used by tab reads the shared read-only `get-dependents` API/CLI/MCP
    contract (public relations only, no UI-only capability).
  - `/libraries/<ecosystem>/<name>/versions/<version>` — immutable version
    page with tab set Docs, Composition, Upgrades, Used by; Used by uses the
    same versioned reverse-dependency read contract scoped to the version;
    snapshot/provenance metadata; closest/latest warning; partial/preparing
    warning and not indexed.
  - `/composition` — explicit package list default; optional manifest/lockfile
    upload/paste sends bounded inline content through the shared composition API
    contract (the same input contract as API/CLI/MCP inline inputs); self-host/
    local may use an allowed-root workspace path, while hosted rejects path
    input with `workspace_path_denied`; read-only verdict, packages,
    documentation snapshots, edges, constraints, conflicts, recipes, citations;
    no install/solve/apply. Inline content is tenant-scoped request data and is
    not retained raw by default.
  - `/upgrade` and library `Upgrades` — range/library filters, tri-state
    breaking/category/date timeline with cited release, migration, and codemod
    text as untrusted data plus recipes; deterministic `plan-upgrade` preview
    with `applyAvailable: false`; plan file only via CLI BYOK handoff; no
    model/secret/apply/verify/rollback UI.
  - `/sources` — gated private ingestion for paid-plan or active-trial tenants
    (submit/status/refresh private sources, job/snapshot status,
    warnings/provenance); the free tier sees upgrade/waitlist guidance and
    cannot create private jobs.
  - `/connect` — API onboarding (hosted API base URL, session and scoped API
    token authentication, curl/REST examples, OpenAPI/docs links), CLI/MCP curl
    install command + `vessel setup`, agent adapter checklist (Claude Code,
    Codex, OpenCode, Cursor, VS Code/Copilot, Antigravity CLI), stdio/hosted
    Streamable HTTP config, MCP OAuth discovery/consent setup (including
    `/connect/authorize` consent) and API-key bearer setup, and docs links.
    Secrets are shown once or referenced through env/OS storage, never embedded
    in copied config.
  - `/connect/authorize?request_id=<opaque>` — OAuth consent screen for a
    pending remote MCP authorization request: requires the signed-in session
    and CSRF; shows client name, redirect origin, requested scopes, selected
    mode (`direct`/`code`), effective tool allowlist/experimental choices
    within tenant policy, tenant, and read-only scope; approve/deny only
    redirects to the validated client redirect URI. Never displays tokens or
    secrets.
  - `/apply` — hosted public waitlist/application form (email, organization,
    intended use, requested plan/trial/free tier, abuse checks) with a
    confirmation reference ID; no self-service account creation; operator
    approval, manual invoice, and provisioning follow ADR-0002.
  - `/sign-in` — hosted user sign-in through the Blood API auth contract with
    safe return paths; self-host/local skips hosted sign-in for the implicit
    single-owner session.
  - `/account` — hosted plan/trial lifecycle (trial active, conversion pending,
    paid, or downgraded to free, with next steps), credits, usage ledger,
    invoices, PayPal links/top-up status, and credentials. Create/revoke API
    tokens with stable/versioned scopes and MCP API-key credentials scoped per
    mode; secrets show once and only hash/metadata are stored. Connected apps
    lists MCP OAuth grants (client, scopes, mode, tool allowlist, created/last
    used/expiry) with immediate revoke; MCP credential and OAuth grant detail
    includes per-credential tool allowlist and experimental-tool switches with
    server-side effect.
- Search uses Linear-style URL filters, peek/preview without losing results,
  keyboard navigation, and command palette. Citations open the exact
  snapshot/version/section/path and copy stable citation IDs/provenance.

### Admin web (`apps/admin`)

- Mounted under the `/admin` base path (Next `basePath: '/admin'`; for example
  `/admin`, `/admin/sources`) on the deployment origin; hosted and self-host
  reverse proxies route `/admin/*` to the admin process while `/api/admin/*`
  stays on the API process. If hosted uses a dedicated admin origin, the same `/admin`
  base path and auth contract apply. Admin sign-in is `/admin/sign-in`; local
  implicit operator session skips it.
- Based on `references/next-shadcn-admin-dashboard` (read template first,
  reuse maximally, customize gaps). Desktop sidebar, mobile topbar + drawer,
  persistent environment/profile/release banner, shared hosted sign-in or
  local implicit operator session.
- Sections and routes: `/admin` Overview; `/admin/sources`,
  `/admin/sources/new`, `/admin/sources/[id]` Sources; `/admin/libraries`
  and `/admin/libraries/<ecosystem>/<name>` (including
  `/versions/<version>` snapshot views) Libraries; `/admin/aliases` Aliases;
  `/admin/jobs`, `/admin/jobs/[id]` Jobs; `/admin/diagnostics` Diagnostics;
  `/admin/audit` Audit; `/admin/settings` Settings. Filter/tab/selection
  state lives in URL query parameters.
- Workflows: source list/read/create/update/enable/disable with verify/test
  before enable, crawl-profile selection, refresh/submit, status icon + label,
  actionable warnings, and destructive confirmations; library/snapshot
  provenance inspection plus operator-scope destructive/archival actions
  (archive/remove library from catalog, activate/retire candidate snapshot,
  purge superseded snapshots) with affected counts/states, mandatory reason,
  and audit; alias CRUD/search with provenance, confidence, the documented
  global resolution precedence, append-only revision history, and audit;
  queue/job controls (`drain` keeps queued jobs, `retry` creates a new job
  with `retry_of`, queued cancel immediate, running cancel cooperative,
  confirmations show affected counts/states and mandatory reason, overrides);
  diagnostics panels (readiness, workers, circuit breaker,
  `embedding_pending`, migrations, backups, sidecars, resources, errors) with
  reproducible URL state; append-only audit table with URL state; read-only
  effective `vessel.json`/env config, validation warnings, update state, and
  tenant policy caps.
- Hosted waitlist/application review, approval, manual invoice/provisioning,
  trial start/conversion/downgrade, and tenant policy caps are operator actions
  through admin API/CLI with audit; v1 admin web shows status summaries and
  read-only caps where relevant, while tenant-management screens remain v1.1.
- Deploy/update/restore are status-only in admin UI; CLI/scripts execute them.
  No `vessel.json` editing UI; runtime data changes go through admin API/CLI
  with audit. Admin is API/CLI-first; no UI-only flows.

### Docs app (`apps/docs`)

- Separate hosted-only Next.js app using latest Fumadocs full structure/
  features for all Vessel documentation, with `perfect-docs` rules and all
  Fumadocs search features enabled. API/MCP reference uses Fumadocs OpenAPI
  integration (Scalar only later if needed).
- Provides HTML, Markdown output, `llms.txt`, and docs search API in v1; SEO/
  GEO rules apply. Not included in Docker Compose/self-host bundles. Analytics,
  unanswered questions, and WebMCP are deferred beyond v1.
- Routes relative to the hosted docs origin: `/` landing; `/docs/<slug...>`
  for quick starts, Learn/Guides/Concepts, and CLI/API/MCP reference (including
  OpenAPI-generated endpoints); `/llms.txt`; docs search API `/api/search`;
  per-page Markdown representations under the docs route convention (for
  example `/docs/<slug...>.md`); `/sitemap.xml`; `/robots.txt`. Redirects
  cover moved docs URLs. Admin, account, private, and tenant API/MCP routes
  are not part of this app.

### Context7 parity roadmap (v1.1; not v1)

Members/teamspaces, Policies, Rules, Skills over MCP, Library Owners, Add
Library public flow, public Tasklist, additional source connectors/onboarding
flows, and documentation feedback are planned for v1.1. v1 keeps the admin IA
above plus credential tool configuration under `/account`. Any write-capable
MCP/admin parity would require a new ADR; MCP stays read-only, and pricing
stays per ADR-0002.

## Adopted UX principles

1. **Library catalog + immutable snapshots** — canonical IDs and URLs, immutable
   versioned snapshots, active snapshot visibility, provenance, alias redirects.
2. **Typed directional relations** — show edge/constraint direction and kind
   with citations; never infer compatibility from major bumps alone.
3. **Precise citation UX** — stable citation IDs, exact snapshot/version/
   section/path links, copyable citations, every claim/preview cites sources.
4. **Linear-style search** — URL state, facets/filters, keyboard nav, peek,
   cursor load-more, command palette; loading/empty/error states.
5. **Plan-only upgrade timeline handoff** — tri-state breaking/category/date
   timeline, cited release/migration/codemod text, recipes, deterministic
   preview `applyAvailable:false`, CLI BYOK plan handoff; no apply/verify/
   rollback/model-secret UI.
6. **Stripe-style credits/usage/keys** — plan/credits/usage ledger/invoices/
   PayPal/top-up status and one-time-secret credentials with server-side tool
   config.
7. **Vessel queue semantics** — drain keeps queued jobs; retry creates a new
   job with `retry_of`; queued cancel immediate/running cooperative;
   confirmation shows affected counts/states and requires a reason.
8. **Versioned alias override + audit** — provenance, confidence, the
   documented global resolution precedence, append-only revision history, and
   audit; canonical IDs win through documented rules and per-alias precedence
   is not editable.
9. **Reproducible diagnostics/audit URL state** — time range/filter/tab/
   selection in URL; shareable; secrets/private data redacted.
10. **Source onboarding verify/test** — validate/test before enabling, status
    icon + label, actionable errors, confirmation for destructive actions.
11. **Accessibility and responsive discipline** — focus order, keyboard paths,
    `aria-live`, forced colors, reduced motion, drawer/stack-card layouts.

## Copy contract

- **Language:** English-first for v1 in ASD-STE100 Simplified Technical
  English: short sentences, active voice, one instruction per sentence,
  consistent terms, no idioms/slang. Vietnamese copy, when added later, uses
  accurate diacritics. Do not mix Vietnamese and English UI copy in one
  surface.
- **Ownership:** feature authors draft copy in the PR; the owner gives final
  approval. No placeholder/lorem copy or unlabeled placeholder controls.
- **Error copy:** state outcome + next step, include a stable technical code
  key (and request ID when available), never include secrets/tokens/stack
  traces/SQL/internal hostnames or raw private content. Error copy is plain
  text (toasts use `role="status"` with no leading icon glyph).
- **User vs admin boundary:** user web uses outcome-oriented terms and explains
  next steps; admin console uses operator-precise terms and may show technical
  state names/codes, metadata, job states, and sanitized diagnostics. Admin
  copy never leaks private documents or secrets.

### Canonical term table

| Concept                    | Canonical term                      | User web / docs label              | Admin console label  | Avoid / notes                                                                                |
| -------------------------- | ----------------------------------- | ---------------------------------- | -------------------- | -------------------------------------------------------------------------------------------- |
| Canonical library identity | Library                             | Library                            | Library              | Repo/repository only for Git source context                                                  |
| Versioned docs snapshot    | Library version / Snapshot          | Version                            | Snapshot             | Build/release copy                                                                           |
| Indexed origin             | Source                              | Source                             | Source               | Feed/crawler                                                                                 |
| Dependency context         | Composition                         | Composition                        | Composition          | Install plan/solve                                                                           |
| Cited guidance             | Recipe                              | Recipe                             | Recipe               | Script/codemod runner                                                                        |
| Upgrade guidance           | Upgrade guide                       | Upgrade guide                      | Upgrade guide        | Migration script/apply plan                                                                  |
| Deterministic preview      | Plan preview                        | Plan preview                       | Plan preview         | Plan file/patch                                                                              |
| Persisted output           | Plan file                           | Plan file                          | Plan file            | Patch/codemod                                                                                |
| Source evidence            | Citation                            | Citation                           | Citation             | Reference (use citation)                                                                     |
| Compatibility result       | Verdict                             | Verdict                            | Verdict              | Status (reserve for jobs)                                                                    |
| Breaking change            | Breaking change                     | Breaking change                    | Breaking change      | Major bump/guess                                                                             |
| Workspace context          | Workspace                           | Workspace                          | Workspace            | Project folder (unless folder path)                                                          |
| Credential                 | Credential                          | Credential                         | Credential           | API token, MCP credential, and MCP OAuth grant are kinds; avoid Key/Token as canonical terms |
| MCP OAuth grant            | Connected app                       | Connected app                      | OAuth grant          | Client secret or static token; tokens are opaque credentials, never shown in logs            |
| MCP OAuth consent          | Authorize access                    | Authorize access                   | OAuth login          | SSO/OIDC login; MCP OAuth only authorizes an existing Vessel session                         |
| Tool exposure setting      | Tool allowlist / Experimental tools | Enabled tools / Experimental tools | Tool exposure policy | Client-side feature flag                                                                     |
| Ingestion work             | Job                                 | Job                                | Ingestion job        | Task (reserve Task for v1.1 Tasklist)                                                        |
| Queue control              | Drain                               | Drain (admin)                      | Drain                | Flush                                                                                        |
| Operator action record     | Audit event                         | Audit event                        | Audit event          | Log line                                                                                     |
| Diagnostic information     | Diagnostics                         | Diagnostics                        | Diagnostics          | Debug dump                                                                                   |
| Alias override             | Alias override                      | Alias                              | Alias override       | Redirect (use redirect only for HTTP)                                                        |
| Vessel documentation       | Vessel docs                         | Docs                               | Docs                 | Docs7                                                                                        |

## SEO and GEO rules

- Indexability is classified by page type: canonical library/version pages
  are indexable only when they show a completed, active, public snapshot;
  partial/preparing snapshots are `noindex`. `/libraries`, public docs pages
  in `apps/docs`, `/connect`, and `/apply` are indexable independently of
  any snapshot state. Aliases 308-redirect; `/search?...` and filtered
  results are `noindex,follow`; `/sign-in`, account, admin, credentials,
  API/MCP, audit, and private tenant data are `noindex`/disallowed. Self-host
  defaults to noindex unless configured public.
- Render primary content in initial server HTML; answer-first summaries,
  semantic landmarks/headings/stable anchors, visible snapshot/version/source/
  commit/provenance and last-updated dates, primary-source citations, tables/
  code blocks, internal links, and entity-disambiguation links.
- Metadata and JSON-LD are generated server-side from typed API data:
  canonical/OG/Twitter metadata; `WebSite` + `SearchAction`,
  `SoftwareSourceCode`, `TechArticle`, `BreadcrumbList`, `ItemList`, and
  genuine `FAQPage`/`HowTo` only; no fabricated ratings/reviews. Validate in CI.
- `robots.txt` and sitemaps are profile-generated; `lastmod` comes from
  snapshot/release metadata, never crawl time. Hosted public origins allow
  search/AI crawlers by default with operator opt-out.
- `apps/docs` adds Markdown, `llms.txt`, and docs search API; public library/
  version pages provide Markdown/content-negotiation representations with
  canonical HTML as primary. Performance targets and Lighthouse thresholds are
  enforced in CI and rendered-page QA.

## Verification and quality gates

- No frontend task is done until the rendered page is checked in a real
  browser: DOM and computed CSS, 375/768/1024–1440 viewports, console errors,
  keyboard/focus walk, accessibility states, and one performance trace; record
  a QA report with screenshots and Lighthouse SEO/best-practices/accessibility
  results. Source-only diffs are not completion.
- Use signed-in browse for functional workflow walks and a clean isolated
  browser for performance/visual audits. Split heavy client components with
  `next/dynamic` when not needed for first paint and verify LCP priority on
  above-the-fold media.
- CI gates: `lint:icons`, `lint:tokens`, icon shared-key tests, typecheck/
  lint/test, metadata/JSON-LD/sitemap checks, Lighthouse/Core Web Vitals
  budgets, and docs build/OpenAPI-reference drift checks. Check both 375px and
  desktop layouts for stack cards/drawers and confirm no leaked secrets or raw
  private content in UI/errors.
