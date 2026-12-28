# Vessel Admin Web (`apps/admin`)

Read the root `AGENTS.md`, `ARCHITECTURE.md`, `DESIGN.md`, `apps/admin/GLOSSARY.md`, and ADRs 0005, 0006, 0008, 0009 before changing this app.

## Template and scope

- Read `references/next-shadcn-admin-dashboard/AGENTS.md`, its README/components/`src/components/ui` and MIT LICENSE first. Reuse the maximum useful template code (Next.js 16, React 19, Tailwind v4, shadcn `radix-nova`/Radix wrappers, React Compiler, lucide, TanStack/table/forms patterns) and write new code only for missing or unfit behavior. The template includes no Clerk integration; Vessel auth uses the shared Blood API contract.
- Do not copy demo chat/mail/calendar/kanban/social screens into Vessel; port only shared primitives/layouts/patterns that serve Vessel's admin IA. Adapt primitives into `@vessel/ui` where shared; keep template LICENSE/NOTICE and add adapted files to `THIRD_PARTY_NOTICES.md`.
- Admin is a stateless client of the admin API/CLI contract: no UI-only workflows, no direct database/storage access, and no `vessel.json` editing UI. Runtime changes go through admin API/CLI and DB with append-only audit; deploy/update/restore are status-only in UI and executed by CLI/scripts.

## IA and workflows

- Follow DESIGN.md/ADR-0009: desktop sidebar, mobile topbar + drawer, persistent environment/profile/release banner, shared hosted sign-in or local implicit operator session; sections `Overview`, `Sources`, `Libraries`, `Aliases`, `Jobs`, `Diagnostics`, `Audit`, `Settings`.
- Sources: shared route editor for `/sources/new` and `/sources/[id]`; source kinds `registry`, `docs_site`, `git`, `openapi`, `local_dir`; verify/test before enable; refresh/submit; status icon + label; actionable warnings/errors; destructive confirmation.
- Libraries: read-only library/version/snapshot/provenance inspection; canonical IDs/aliases; active/partial snapshots; extraction/index metadata; completeness; citation preview.
- Aliases: CRUD/search with provenance, confidence, precedence, versioning and audit; canonical IDs never silently overridden.
- Jobs: queue/job list/detail with URL-state filters; `estimate`, `pause`, `resume`, `drain`, `cancel`, `bulk-cancel`, `retry`, hard-cap/deep-profile overrides. Vessel semantics: `drain` keeps queued jobs; `retry` creates a new job with `retry_of`; queued cancel is immediate and running cancel is cooperative; confirmations show affected counts/states and require a mandatory reason.
- Diagnostics: read-only panels for readiness/health, workers/leases/heartbeats, circuit breaker, `embedding_pending`, migrations/schema, backups, sidecars, resources/cache, recent sanitized errors; reproducible time range/filter/tab/selection URL state; never expose secrets, raw private documents or unsanitized URLs/paths.
- Audit: append-only audit table with URL-state filters, actor/target/reason/result/error code; list/export via admin API/CLI.
- Settings: read-only filtered effective configuration (`vessel.json` + `VESSEL_*` env + defaults), validation warnings, update/auto-update state, and runtime tenant policy caps (including credential/tool exposure caps). No config file editing.
- Hosted-only Vessel docs app (`apps/docs`) is not part of admin. Context7 parity features (Members/teamspaces, Policies, Rules, Skills over MCP, Library Owners, Add Library public flow, Tasklist public, feedback) are v1.1 and not v1 scope; any write-capable admin MCP requires a new ADR.

## Architecture, design, and accessibility

- Next.js 16.5.3 App Router/Turbopack, React 19.3.1, Tailwind v4 utilities, Bun/Turborepo; config baseline in ADR-0009 (`cacheComponents`, `partialPrefetching`, `reactCompiler`, `typedRoutes`, `output: "standalone"`, `poweredByHeader: false`, benchmarked experimental flags); no deprecated aliases.
- Hybrid data fetching: public/static shell server components where useful; admin/account/private/mutations/live views use TanStack Query directly to the Blood API (QueryProvider once at root, keys in `lib/query-keys.ts` scoped by tenant/user, no fetch-in-`useEffect`, no Next API proxy, no domain mutations in server actions). Same-origin HttpOnly/Secure/SameSite session cookies issued by API; CSRF mandatory for cookie mutations.
- `src/proxy.ts` (never `middleware.ts`); one typed route/role registry; async `params`/`searchParams`; per-widget Suspense/loading/empty/error with stable code + request ID; URL state for filters/tabs/selection; heavy charts/editors loaded via `next/dynamic`; one theme provider.
- DESIGN.md applies: technical operator-console aesthetic; semantic tokens only via `@vessel/ui/tokens.css` + Tailwind v4 `@theme inline`; no raw hex/arbitrary pixel literals outside token definitions/fallbacks; Tailwind utilities only (no hand-rolled CSS/inline style); Geist/Geist Mono; Light/System/Dark; flat borders/minimal shadows/one accent; responsive 375/768/1024–1440 with mobile drawer, stacked cards on narrow screens, dense tables `overflow-x-auto`.
- Icons only via `@vessel/ui` `Icon`/`ICON` and decorative `RichIcon`; no direct `lucide-react` imports or Unicode/emoji icons; icon-only controls need `aria-label`/`aria-labelledby`; add missing concept keys/tests in `packages/ui`.
- Shared primitives once in `@vessel/ui` with `cva`+`cn`; domain-role component names; target <=250 formatted lines, hard cap 300; one screen = one file; workspace imports via declared exports; no folder barrels; hooks unconditionally before early returns; RHF + Zod forms mirroring backend contracts; shared RouteEditor for new/[id] (modal only for inline list edits); IME-safe Enter; `aria-invalid`/`:user-invalid` states.
- Copy is English-first ASD-STE100 with DESIGN.md canonical terms and end-user vs admin console boundary; operators see precise state names/codes, metadata, and sanitized diagnostics; errors show outcome + next step + code/request ID and never expose secrets/tokens/stack traces/SQL/raw private data. Feature author drafts copy in PR; owner final approval.
- Accessibility: WCAG 2.2 AA, focus-visible rings, keyboard-complete tables/dialogs/forms/command palette, skip link, landmarks, one H1, `aria-live` plain-text status, forced-colors/reduced-motion, 44px touch targets, no color-only status (icon + label). Admin is `noindex`.
- Plan-only/read-only: no apply/verify/rollback/codemod execution, no model calls, no BYOK key handling, no source mutation; admin UI status-only for deployment operations.

## Verification and licensing

- No task is done until rendered pages are checked in a real browser at 375/768/1024–1440: DOM/computed CSS, console errors, keyboard/focus walk, responsive drawer/stack cards, accessibility states, one performance trace, and Lighthouse results in a QA report. Use signed-in browse for functional flows and clean isolated browser for performance/visual audits.
- CI gates: `lint:icons`, `lint:tokens`, icon shared-key tests, typecheck/lint/test, metadata/robots noindex, and link/audit UI checks.
- License policy: direct copying/adaptation only from MIT/Apache-2.0/BSD/ISC with full LICENSE/NOTICE retained and `THIRD_PARTY_NOTICES.md` source/commit record; AGPL/SSPL/enterprise `ee/` are pattern-only. Never copy Context7 source.
