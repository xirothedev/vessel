# Vessel Docs App (`apps/docs`)

Read the root `AGENTS.md`, `ARCHITECTURE.md`, `DESIGN.md`, `apps/docs/GLOSSARY.md`, and ADRs 0003, 0007, 0009 before changing this app. Load the `perfect-docs` skill and follow its target-state documentation rules for all Vessel docs.

## Scope and template reuse

- Hosted-only Vessel documentation app using the latest Fumadocs structure/features: guides, concepts, CLI/API/MCP reference, Fumadocs OpenAPI integration for API/MCP reference (Scalar only later if needed), and **all** Fumadocs search features enabled. Use `references/fumadocs` as the template/reference: read its `AGENTS.md`, example docs app, packages docs, and MIT LICENSE first; copy/adapt maximum useful structure and write only missing/unfit behavior. Record adapted files/commits in `THIRD_PARTY_NOTICES.md`.
- Not included in Docker Compose or self-host bundle; never add a self-host docs service or Compose profile for this app. Do not merge this app's full docs structure into `apps/web` or turn `apps/web` into a Vessel docs site (web only uses Fumadocs UI for library snapshot reader).
- Vessel v1 docs output includes HTML, Markdown, `llms.txt`, docs search API, and OpenAPI reference. Deferred beyond v1: analytics, unanswered-question collection, WebMCP, Context7 sync/Mintlify compatibility. Do not add them in v1.
- Routes relative to the hosted docs origin follow ADR-0009: `/` landing; `/docs/<slug...>` for quick starts, guides, concepts, CLI/API/MCP reference, and OpenAPI-generated endpoints; `/docs/<slug...>.md` per-page Markdown; `/llms.txt`; `/api/search`; `/sitemap.xml`; `/robots.txt`; redirects for moved pages. Do not add admin, account, private-tenant, or tenant API/MCP routes.
- Docs must not expose UI-only capabilities or mutate product data. Plan-only/MCP read-only boundaries apply; never store/send BYOK keys or private tenant data; no fabricated claims; verify code examples against source/contracts. Include a dedicated MCP authentication guide documenting OAuth 2.1 discovery/consent/token/revocation and API-key bearer/stdio setup, with OAuth separated from v1.1 customer SSO/OIDC.

## Documentation quality (perfect-docs + Fumadocs)

- Follow `perfect-docs`: quick starts, Learn/Guides/Reference structure, one home per fact, concepts taught in learning-graph order, every code example checked against source, every export covered, rigorous cross-links, redirects for moved URLs, and a check that keeps docs true to code.
- API/MCP reference is generated from the shared Vessel contracts and Fumadocs OpenAPI integration; do not hand-maintain a drifting API reference. Ensure `apps/docs` build verifies OpenAPI/reference drift and links.
- All Vessel docs use English-first ASD-STE100 copy per DESIGN.md copy contract; feature author drafts in PR, owner final approval; consistent canonical terms from DESIGN.md. Vietnamese later uses accurate diacritics.
- Fumadocs search includes all supported search features; keep `llms.txt` curated, docs Markdown output stable, and docs search API typed/versioned. Do not include private or admin-only pages.
- SEO/GEO: hosted docs are indexable public pages; canonical URLs and metadata (`TechArticle`, `BreadcrumbList`, `WebSite`/`SearchAction` where applicable) generated server-side from typed data; answer-first summaries, stable heading anchors, visible provenance/last-updated/source links/citations, semantic headings/tables/code blocks, internal links; sitemap/robots generated for public docs; AI/search crawlers allowed by default at hosted public origin with operator opt-out; no client-only gate for core content; target Core Web Vitals and Lighthouse >=95 performance/SEO/accessibility/best-practices in rendered QA.

## Frontend architecture and design

- Next.js 16.5.3 App Router/Turbopack (Fumadocs-supported setup), React 19.3.1, Tailwind v4 utilities, Bun/Turborepo; follow ADR-0009 config baseline (`cacheComponents`, `partialPrefetching`, `reactCompiler`, `typedRoutes`, `output: "standalone"`, `poweredByHeader: false`, benchmarked experimental flags); no deprecated aliases.
- Use Fumadocs features fully for docs routing/MDX/search/OpenAPI; Vessel shell and any custom app UI use `@vessel/ui` tokens/primitives/icons and DESIGN.md. Tailwind utilities only; tokens only; no raw hex/arbitrary pixel values outside token definitions/fallbacks; no hand-rolled CSS/inline style.
- Typography Geist/Geist Mono via `next/font`; Light/System/Dark with one theme provider per app; flat borders/minimal shadows/one accent; responsive 375/768/1024–1440; accessible landmarks/focus-visible/keyboard/skip link/one H1/44px targets/forced-colors/reduced-motion; icons only via `Icon`/`RichIcon` (never direct lucide imports or Unicode icons in JSX).
- `src/proxy.ts` (never `middleware.ts`); typed route registry; async params/searchParams; per-widget Suspense/loading/error with stable code/request ID; heavy non-first-paint views via `next/dynamic`; server components by default; URL state for docs search/filters.
- Shared primitives live in `@vessel/ui`; target <=250 lines/hard cap 300; one screen = one file; workspace imports via declared exports; no folder barrels; hooks unconditional before early returns; RHF+Zod if forms needed; IME-safe Enter.
- Copy/errors: English ASD-STE100, canonical terms, user/docs tone; errors give outcome + next step + code/request ID without secrets/tokens/stack/SQL/raw private data.
- License: `references/fumadocs` is MIT; retain full LICENSE/NOTICE and `THIRD_PARTY_NOTICES.md` records. Direct code copying/adaptation only from MIT/Apache-2.0/BSD/ISC; AGPL/SSPL/enterprise carve-outs pattern-only; never copy Context7 source.

## Verification

- No task is done until rendered docs pages are checked in a real browser at 375/768/1024–1440: DOM/computed CSS, console errors, keyboard/focus, docs search behavior, Markdown/`llms.txt`/search API endpoints, canonical/JSON-LD/sitemap/robots, one performance trace, and Lighthouse SEO/best-practices/accessibility in a QA report. Run docs link/redirect/example/drift checks; use signed-in browse for flows and a clean isolated browser for performance/visual audits.
- CI gates: typecheck/lint/test, Fumadocs/docs build, OpenAPI reference drift, link/redirect checks, metadata/JSON-LD/sitemap checks, `lint:icons`/`lint:tokens` where app code applies.
