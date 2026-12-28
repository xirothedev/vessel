# UI starting bases and reference templates

- Ticket: [#16](https://github.com/xirothedev/vessel/issues/16)
- Date: 2026-12-28
- Scope: choose web/admin/docs UI starting bases and reference-template policy for Vessel
- Status: research complete; decisions recorded in [ADR-0009](../adr/0009-web-surfaces-design-system-tools-seo.md); reference templates pinned as git submodules

## Executive recommendation

Vessel does not invent its design system or documentation reader from scratch. It
starts from two small, permissively licensed references and layers Vessel-specific
contracts, tokens, and pages on top:

1. **Admin web base:** `arhamkhnz/next-shadcn-admin-dashboard` (MIT, Next.js
   16.5.3, React Compiler, Tailwind v4, shadcn `radix-nova` style, lucide, no
   Clerk). Clone as `references/next-shadcn-admin-dashboard`.
2. **Library reader and docs base:** `fuma-nama/fumadocs` (MIT; Fumadocs UI/Core
   17.0.7, OpenAPI 13.0.3, CLI 1.11.1 at pin). Use Fumadocs UI 17.x only as the
   reader layer for immutable library snapshots in `apps/web`, and the full
   Fumadocs structure/features in the hosted-only `apps/docs`.
3. **Vessel shell and primitives:** `@vessel/ui` (shadcn/Radix-style primitives,
   shared semantic tokens in `packages/ui/tokens.css`, Tailwind v4 `@theme inline`,
   Geist/Geist Mono, `Icon`/`RichIcon` registries). Fumadocs UI's internal Base UI
   primitives remain encapsulated inside the reader and are themed via Vessel
   tokens.
4. **UX references only, no code copy:** npmx.dev and JSR for library search and
   docs-reading UX patterns.

`apps/web` is Vessel-owned for catalog/search, library/version pages (including the
Fumadocs reader for snapshot docs), composition, upgrade, sources, connect, and
account. `apps/docs` is entirely separate, hosted-only, and is not included in the
Docker Compose/self-host bundle. `references/` are read-only adaptation inputs, not
workspace package dependencies.

## Evaluation criteria

- License allows direct code adaptation (MIT/Apache-2.0/BSD/ISC) and retains full
  LICENSE/NOTICE.
- Supports Vessel's pinned stack: Next.js 16.5.3 App Router, React 19.3.1, Tailwind
  v4, Bun/Turborepo, RSC/Cache Components/Partial Prefetching.
- Fits Vessel's IA: operator console for admin; docs reader + editable Vessel pages
  for user web; full docs/search/OpenAPI for Vessel docs.
- Not chat-first or AI-chat-shell shaped.
- Portable primitives/components into one shared UI package without duplicating
  component systems.
- Clean separation of app shell/tokens from data fetching and auth; no forced SaaS
  auth/backend assumptions.
- Maintained reference for docs search, OpenAPI integration, themes, and a11y.
- Enterprise carve-outs (`ee/`) and AGPL/SSPL sources cannot be copied.

## Candidate comparison

| Candidate                                            | Observed license | Fit and findings                                                                                                                                                                                 | Decision                                                                                                                                                                                            |
| ---------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `arhamkhnz/next-shadcn-admin-dashboard`              | MIT              | Next 16.5.3, React 19.3.1, Tailwind v4, shadcn `radix-nova`/Radix wrappers, React Compiler, lucide, TanStack table/query-ready ecosystem, route layouts/forms; no Clerk integration.             | **Chosen `apps/admin` base**; pinned submodule at `ad671a914423cae2bdc0914352cf3d05cb47a019`. Port only patterns/primitives needed by Vessel admin IA; do not ship demo chat/mail/calendar screens. |
| `fuma-nama/fumadocs`                                 | MIT              | Fumadocs UI/Core 17.0.7; full docs app, content/MDX, search integrations, OpenAPI package (13.0.3), CLI; supports Next 16/React 19; themed via Tailwind. Internal reader primitives use Base UI. | **Chosen web reader layer + hosted docs base**; pinned submodule at `b62bc20c3d95d62f3580406d1a8cdc0338daab9d`. Use reader layer in `apps/web`; full structure in `apps/docs`.                      |
| `shadcn-ui/ui`                                       | MIT              | Component/registry patterns and accessibility conventions; admin template already contains compatible shadcn wrappers.                                                                           | Pattern/reference only; copy primitives only through admin/template adaptation with attribution; no dedicated submodule needed now.                                                                 |
| `Kiranism/next-shadcn-dashboard-starter`             | MIT              | Alternative admin starter; overlaps with chosen template.                                                                                                                                        | Not chosen; alternative reference only.                                                                                                                                                             |
| `miurla/morphic`                                     | MIT              | Chat-first search/chat shell; wrong IA for Vessel docs/operator console.                                                                                                                         | Rejected as UI base.                                                                                                                                                                                |
| `vercel/chatbot`                                     | MIT              | AI chat shell pattern; not a docs/reader/admin base.                                                                                                                                             | Pattern reference only.                                                                                                                                                                             |
| `onyx-dot-app/onyx`                                  | MIT core + `ee/` | Rich admin/search patterns, but enterprise carve-out requires care.                                                                                                                              | Pattern reference only; no code copied.                                                                                                                                                             |
| `langfuse/langfuse`                                  | MIT core + `ee/` | Observability/admin patterns; Pages Router patterns differ from Vessel.                                                                                                                          | Pattern reference only; no code copied.                                                                                                                                                             |
| `openstatusHQ/openstatus`                            | AGPL             | Strong status/ops UX, but AGPL blocks code copy.                                                                                                                                                 | Pattern reference only; no code copied.                                                                                                                                                             |
| `ClickHouse/ClickStack`, `triggerdotdev/trigger.dev` | Per source terms | Useful queue/observability patterns; not Vessel UI bases.                                                                                                                                        | Pattern reference only.                                                                                                                                                                             |
| npmx.dev / JSR                                       | n/a              | UX references for package/library search, version pages, docs reading.                                                                                                                           | UX reference only; no code copied.                                                                                                                                                                  |
| `upstash/context7`                                   | n/a for copy     | Behavioral compatibility reference; dashboard patterns observed read-only.                                                                                                                       | Public docs/behavior reference only; no source copied.                                                                                                                                              |

## Chosen stack and boundary notes

- Next.js 16.5.3 + React 19.3.1 + Tailwind v4.3.5; `cacheComponents`,
  `partialPrefetching`, `reactCompiler`, `typedRoutes`, `output: "standalone"`,
  `poweredByHeader: false`, and benchmarked experimental flags per ADR-0009.
- `apps/admin`: template's shadcn/Radix wrappers inform `@vessel/ui`; Vessel copy
  of primitives keeps attribution and records it in `THIRD_PARTY_NOTICES.md`.
- Fumadocs UI 17 uses Base UI internally; Vessel shell primitives use Radix/shadcn
  (`@vessel/ui`). Do not fight the reader's internals: theme via tokens/Tailwind
  variables and keep app-owned pages on Vessel shell primitives.
- Fumadocs full docs features (search integrations, OpenAPI) are used only in
  `apps/docs`.
- The reference pin/commit is recorded in `THIRD_PARTY_NOTICES.md`; bumps update
  both the submodule pointer and the notices file.

## Licensing and attribution rules

- Direct code copying/adaptation only from MIT, Apache-2.0, BSD, or ISC with full
  LICENSE/NOTICE retained. Record source repo, commit/version, license, copyright,
  and adapted files in `THIRD_PARTY_NOTICES.md`.
- AGPL/SSPL and enterprise carriers (`ee/`) are pattern/reference only.
- Templates are read first (template `AGENTS.md`/README); reuse maximally and
  customize only missing/unfit behavior.
- Submodules live in `references/`; they are not built/shipped directly.

## Sources

- <https://github.com/arhamkhnz/next-shadcn-admin-dashboard> (inspected `package.json`, `components.json`, `AGENTS.md`, `LICENSE`, layouts; pinned commit `ad671a9`)
- <https://github.com/fuma-nama/fumadocs> (inspected `AGENTS.md`, `packages/ui`/`core`/`openapi`/`cli` package metadata, `LICENSE`; pinned commit `b62bc20`)
- <https://ui.shadcn.com/> component/registry patterns
- <https://github.com/upstash/context7> public docs/behavior reference (no code copied)
- Context7 dashboard read-only exploration notes (see `web-admin-ux.md`)

## Follow-ups

- Implementation ticket scaffolds/adapts templates; update adaptation rows in
  `THIRD_PARTY_NOTICES.md` for every copied/adapted file.
- Evaluate whether `references/shadcn-ui` is needed later if primitives are ported
  directly; otherwise rely on template wrappers/standard shadcn generation.
