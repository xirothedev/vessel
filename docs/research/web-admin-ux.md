# Web, admin, docs, and Context7-parity UX research

- Ticket: [#16](https://github.com/xirothedev/vessel/issues/16)
- Date: 2026-12-28
- Scope: Vessel user web, admin web, docs app, UX principles, and Context7-parity roadmap
- Status: research complete; decisions recorded in [ADR-0009](../adr/0009-web-surfaces-design-system-tools-seo.md) and [DESIGN.md](../../DESIGN.md)

## Method

- Read-only exploration of the signed-in Context7 dashboard via browser
  automation (agent tab closed; no keys, tools, policies, rules, skills, or
  account settings changed).
- Context7 public documentation for experimental tools, source-code tools,
  upgrade guides, docs7, library owners, pricing, and dashboard navigation.
- Review of OSS admin/docs UX patterns and Vessel's own ADR-0002/0003/0007/0008
  boundaries.

## Context7 dashboard observations (read-only, 2026-12-28)

### Navigation and overview

- Dashboard nav: **Overview, Sources, Policies, Members, Rules, Skills, Tools,
  Settings**. Top links: Pricing, More, Docs7, Library Owners, Add Docs,
  Personal, Home.
- Overview shows usage by tool (`Search`, `Fetch docs`, `grep-code`,
  `glob-code`, `read-code`, `find-symbol`, `get-upgrade-guide`), cost/request/
  parsing-token/seat cards, install prompts for Context7 and Context7 Admin, and
  API v2 examples (`/api/v2/libs/search`, `/api/v2/context?type=txt|json` with
  Bearer key).

### Sources, policies, members, rules, skills

- Sources: private sources (Pro-only) via GitHub/GitLab/Bitbucket/Other Git,
  Confluence/Notion, OpenAPI/File; public sources via Add Library; Owned Sources
  claim flow.
- Policies: source-type access toggles; quality filters (verification, trust
  score, freshness, stars, licenses, backlinks/referring domains/traffic); manual
  selection; blocked libraries/allowlist; apply/discard.
- Members: teamspaces, invite/roles/permissions; Personal accounts cannot use
  teamspace features.
- Rules: teamspace rules prepended to docs context, global/library-specific, Pro.
- Skills: beta Skills over MCP from skills.sh, latest vs pinned, approval, Claude
  Code requirements.

### Tools, API keys, settings

- Tools: per-account/API-key selection across teamspaces; core always-on
  `resolve-library-id` + `query-docs`; experimental `All experimental tools`,
  `code-tools` (`grep-code`, `glob-code`, `read-code`, `find-symbol`),
  `diff-code`, `get-upgrade-guide`, `submit-docs-feedback`.
- Settings: API keys with optional name, masked key, Read only vs Write access
  (write needed for Admin MCP/API add-library/update-settings flows),
  created/last-used/revoke; Redeem Coupon/credits.
- Context7 public docs confirm experimental tools are off by default, can be
  turned on via dashboard per account/API key or client flags (`experimental=1`,
  `--experimental`, `CONTEXT7_EXPERIMENTAL=1`), core tools always on; remote
  changes show within about a minute/reconnect; local restart required. Source
  docs define `grep-code`, `glob-code`, `read-code`, `find-symbol`, `diff-code`
  field semantics, including indexed-only/repo/version selectors and markdown
  guidance (`Next:` hints, truncation/offset guidance).

### Add Library, Tasklist, Docs7, Library Owners, pricing

- Add Library source types: GitHub/GitLab/Bitbucket/Other Git,
  Confluence/Notion, File, OpenAPI, Website, LLMs.txt; public Tasklist processing
  queue with tabs Repo/Website/Recently Added and Source/Task type/State/Elapsed.
- Docs7: hosted agent docs (HTML+Markdown, `llms.txt`, search API, WebMCP, agent
  analytics/unanswered questions, Context7 sync, Mintlify-compatible).
- Library Owners: claim library/docs site, agent usage analytics, gap benchmark,
  agent PR fixes, verified badge/versions.
- Pricing observed: Free 1,000 calls/month (+20/day blocked); Pro $10/seat/month
  with 2,000 calls/seat, $5 per 1K excess, private repo parsing $5/1M tokens;
  Enterprise SSO/SOC-2/self-hosted. **Vessel pricing/plans are unchanged** and
  remain governed by ADR-0002.

## What Vessel adopts in v1

### Boundary and safety

- Vessel remains plan-only and MCP read-only. Context7's write-capable Admin
  MCP/write API flows are **not** copied into v1.
- Tool exposure is server-side per credential (allowlist + experimental flags +
  optional `all_experimental` + tenant policy caps), so MCP clients need no
  flags. Core pair always on; Vessel tools default-on configurable; source-code
  pack opt-in/experimental off by default; `diff-code` requires the source pack.
- Source-code tools are indexed-snapshot-only; MCP never auto-indexes or triggers
  ingestion (unlike Context7's on-demand tag/repo indexing). Missing snapshots
  return actionable `source_not_indexed`/`preparing` with API/CLI/web next steps.
- Direct mode and code mode are tuned separately while sharing one schema source;
  source tools are opt-in and return structured `VesselAnswer` `code` sections +
  markdown fallbacks.
- No `submit-docs-feedback` tool in v1; no user-web model calls or BYOK key
  storage; plan files only via user-side CLI BYOK handoff.

### User web IA and UX

- Nav: Search, Libraries, Composition, Upgrade, Sources (paid-plan or
  active-trial private ingestion; free tier blocked), Connect, Account; public
  help for search/libraries/guides/connect/API quickstart; hosted onboarding at
  `/apply` with operator approval/manual provisioning, hosted sign-in at
  `/sign-in`, and account/trial lifecycle at `/account`; free-tier read-only
  catalog + waitlist link, no self-service signup; self-host implicit owner
  session.
- Search: global header search + `/search?q=&library=&ecosystem=&version=&cursor=`;
  cited answer preview + ranked snippets/facets/cursor load-more/loading-empty-
  error; Linear-style URL filters, peek panel, command palette; no raw JSON view
  or model calls.
- Library pages: `/libraries/<ecosystem>/<name>` with alias redirects and tabs
  Docs, Composition, Upgrades (+ Used by); immutable version URL
  `/libraries/<ecosystem>/<name>/versions/<version>` with snapshot/provenance
  metadata; partial/preparing warning; closest/latest fallback warning.
- Composition: explicit package list default; optional manifest/lockfile
  upload/paste uses the shared bounded inline-content API contract (same as
  API/CLI/MCP inline inputs; tenant-scoped, not retained raw by default);
  self-host allowed-root workspace path only (hosted path input returns
  `workspace_path_denied`); read-only verdict/packages/snapshots/edges/
  constraints/conflicts/recipes/citations; no install/solve/apply.
- Upgrade: `/upgrade` + library Upgrades; filters; breaking tri-state/category/
  date timeline with cited release/migration/codemod text (untrusted data) and
  recipes; deterministic preview `applyAvailable:false`; plan file handoff only
  via CLI; no model/secret/apply/verify/rollback UI.
- Connect: API onboarding (hosted API base URL, session/scoped API token auth,
  curl/REST examples, OpenAPI/docs links) + curl install + `vessel setup`;
  agent adapter checklist (Claude Code, Codex, OpenCode, Cursor, VS Code/
  Copilot, Antigravity CLI); stdio/hosted HTTP config and effective tool setup
  steps.
- Apply/sign-in: `/apply` public hosted waitlist/application (confirmation
  reference, no self-service signup); `/sign-in` hosted sign-in through Blood
  API auth with safe return paths; local implicit session skips it.
- Account: trial/plan lifecycle (trial active, conversion pending, paid, or
  downgraded to free with next steps), plan/credits/usage ledger/invoices/
  PayPal links/top-up status; API tokens with stable/versioned scopes and MCP
  credentials scoped per mode, create/revoke with secret shown once; MCP
  credential detail has server-side tool allowlist/experimental switches.
- Sources: gated private ingestion for paid-plan or active-trial tenants
  (submit/status/refresh); free tier cannot create private jobs.

### Admin web IA and workflows

- Mounted at `/admin` base path; desktop sidebar, mobile topbar + drawer,
  environment/profile/release banner; hosted sign-in `/admin/sign-in`; local
  implicit operator session.
- Sections/routes: `/admin` Overview, `/admin/sources`, `/admin/libraries`,
  `/admin/aliases`, `/admin/jobs`, `/admin/diagnostics`, `/admin/audit`,
  `/admin/settings`. Admin API/CLI-first; UI adds no UI-only capability;
  append-only audit with actor/scope/target/reason/result/error code.
- Sources: list/read/create/update/enable/disable via shared route editor
  `/admin/sources/new` + `/admin/sources/[id]`, crawl-profile selection,
  verify/test before enable, status icon+label, refresh/submit, destructive
  confirmation with affected counts/states/mandatory reason.
- Libraries: snapshot/provenance inspection plus operator-scope
  archive/remove and snapshot activate/retire/purge actions (immutable
  snapshots, explicit confirmation/reason/audit). Aliases: CRUD/search with
  provenance/confidence/documented global precedence/append-only revision
  history/audit; per-alias precedence not editable. Hosted onboarding/trial
  actions run via admin API/CLI; tenant-management screens remain v1.1.
- Queue/job semantics: `drain` keeps queued jobs; `retry` creates new job with
  `retry_of`; queued cancel immediate/running cooperative; confirmation shows
  affected counts/states + mandatory reason; overrides require reason.
- Diagnostics panels with reproducible URL state for readiness/workers/circuit
  breaker/`embedding_pending`/migrations/backups/sidecars/resources/errors; no
  secrets/raw private data.
- Settings read-only filtered effective config/update state/tenant policy caps;
  no `vessel.json` editing UI; deploy/update/restore status-only in UI, CLI and
  scripts execute.

### Docs app and docs strategy

- Hosted-only `apps/docs` using latest Fumadocs full structure/features, all
  search features, Fumadocs OpenAPI integration for API/MCP reference (Scalar
  later if needed), `perfect-docs` rules, Markdown/`llms.txt`/docs search API v1.
- Not in Docker Compose/self-host bundle. Analytics/unanswered questions/WebMCP
  deferred per Q23.

### SEO/GEO

- Extreme SEO/GEO for public library/version pages and hosted docs: canonical
  `/libraries/<ecosystem>/<name>` and immutable `/versions/<version>` URLs,
  alias 308 redirects, query pages `noindex,follow`, admin/account/private/
  partial snapshots noindex; metadata/OG/Twitter; JSON-LD (`WebSite` +
  `SearchAction`, `SoftwareSourceCode`, `TechArticle`, `BreadcrumbList`,
  `ItemList`, genuine FAQ/HowTo only); sitemap/robots with snapshot/release
  `lastmod`; server-rendered answer-first content with provenance/citations and
  stable anchors; Markdown/content negotiation + docs `llms.txt`/search API;
  AI-crawler-friendly hosted public origin with operator opt-out; Core Web
  Vitals/Lighthouse >=95 targets.

### UX principles adopted (Q15)

1. Library catalog + immutable snapshots with provenance/active-snapshot rules.
2. Typed directional relations with source citations.
3. Precise citation UX (stable IDs, exact snapshot/version/path/section links).
4. Linear-style search/URL filters/peek/command palette.
5. Plan-only upgrade timeline handoff with deterministic preview and CLI BYOK.
6. Stripe-style credits/usage/keys with one-time secret display and server-side
   tool config.
7. Vessel queue semantics (`drain` keeps queued jobs, `retry` → `retry_of`,
   queued cancel immediate/running cooperative, counts/states + reason confirm).
8. Versioned alias override + audit.
9. Reproducible diagnostics/audit URL state.
10. Source onboarding verify/test + status icon/label.
11. Cross-cutting a11y/focus/`aria-live`/forced-colors/reduced-motion/responsive
    drawer/stack cards.

### Context7 parity roadmap (v1.1; not v1)

- Members/teamspaces, roles, invites; Policies (source-type access, quality
  filters, allowlists/blocklists, manual selection); Rules (teamspace context
  rules); Skills over MCP (latest/pinned, approval); Library Owners (claiming,
  analytics, gap benchmark, PR fixes, verified badge); Add Library public flow
  and public Tasklist; additional source connectors/onboarding flows
  (GitLab/Bitbucket/Confluence/Notion/File/Website/LLMs.txt); documentation
  feedback (`submit-docs-feedback`); docs analytics/unanswered questions/WebMCP
  evaluated separately.
- Any write-capable admin MCP/API parity requires a new ADR; MCP remains
  read-only in v1. Vessel pricing/plans unchanged.

## Rejected or deferred

- **Morphic / chat-first UI** — rejected; Vessel is docs/search/operator first,
  not a chat product.
- **Copying Context7 write Admin MCP / write API flows into v1** — prohibited by
  plan-only/MCP read-only boundaries.
- **Client-side experimental flags** — replaced by server-side per-credential
  configuration (Q22), while still supporting `all_experimental` and tenant
  policy caps.
- **Docs analytics/unanswered questions/WebMCP** — deferred (Q23).
- **Raw JSON responses or model calls in the user web** — rejected; cited answer
  previews only.
- **Plan apply/verify/rollback UI or BYOK key storage** — rejected.
- **Self-service signup** — waitlist/manual onboarding in v1 (ADR-0002).
- **Copying npmx.dev/JSR code** — UX references only.
- **Pricing model changes** — none; ADR-0002 remains authoritative.

## Sources

- Context7 dashboard (read-only session, 2026-12-28) and Context7 public docs:
  <https://context7.com/dashboard>, <https://github.com/upstash/context7>
  (`docs/howto/experimental-tools.mdx`, docs7, library owners, pricing).
- Context7 experimental tools: core pair always on; dashboard Tools tab and
  client flags; source-code search tools; diff-code; upgrade guide; feedback
  tool.
- Vessel ADR-0002/0003/0006/0007/0008 and `DESIGN.md`.
- UI starting templates: `docs/research/ui-starting-points.md`.
