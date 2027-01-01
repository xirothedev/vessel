# Vessel

Vessel is a fast, resource-light documentation, package-composition, and upgrade-context engine for AI agents. The core is written in [Blood](https://github.com/anomalyco/blood); the user, admin, and hosted documentation surfaces use Next.js 16 with Turborepo and Bun.

## Repository layout

| Path                 | Purpose                                                                   |
| -------------------- | ------------------------------------------------------------------------- |
| `apps/web`           | User-facing web application (Vessel shell + Fumadocs UI library reader)   |
| `apps/admin`         | Admin web application                                                     |
| `apps/docs`          | Hosted-only Vessel documentation site (Fumadocs; not in self-host bundle) |
| `apps/api`           | Blood HTTP API backend                                                    |
| `apps/cli`           | Blood CLI                                                                 |
| `apps/mcp`           | Blood MCP server with direct and code mode tools                          |
| `apps/worker`        | Blood indexing and snapshot worker                                        |
| `packages/core`      | Blood domain types and pure logic                                         |
| `packages/store`     | Blood persistence layer                                                   |
| `packages/ingest`    | Blood ingestion orchestration                                             |
| `packages/resolver`  | Blood library/package resolver                                            |
| `packages/search`    | Blood retrieval and ranking                                               |
| `packages/codemod`   | Blood upgrade analysis and plan logic                                     |
| `packages/ui`        | Shared design tokens, React UI primitives, and icon registries            |
| `packages/contracts` | Shared TypeScript contracts                                               |
| `references/`        | Pinned reference-template git submodules (admin starter, Fumadocs)        |

Agent instructions live in `AGENTS.md` (plus app/package `AGENTS.md` files). Domain vocabulary is mapped in `GLOSSARY-MAP.md`. The cross-cutting architecture map lives in `ARCHITECTURE.md`; the design and copy contract lives in `DESIGN.md`; reference-template attribution lives in `THIRD_PARTY_NOTICES.md`.

## Quick start

```sh
bun install
export PATH="$HOME/.blood/bin:$PATH"
bun run check
bun run build
```

## Commands

- `bun run check` — typecheck and Blood checks across workspaces
- `bun run lint` — lint JavaScript, TypeScript, and Blood
- `bun run test` — run test tasks
- `bun run format` — format files with Bun
- `blood check`, `blood test`, `blood lint` — Blood workspace commands

## CI

GitHub Actions (`.github/workflows/ci.yml`) runs on non-draft pull requests, pushes to `main`, and manual dispatch:

- `Repository checks` (`checks`) — tracked-file format/whitespace checks, actionlint workflow validation, and dependency-free workflow regression tests (`bun test ./.github/tests`). Runs without installing workspace dependencies, including for documentation-only changes.
- `Quality gates` (`quality`) — locked Bun install, pinned Blood CLI (SHA-256 verified), Next.js typegen with a clean-tree guard, lint, typecheck, tests, and full workspace build. Runs when application/package code or its build inputs change.
- `Postgres 17 + Redis parity` (`postgres-redis-parity`) — runs independently of `quality` for Blood, native FFI, or parity setup changes. Uses `scripts/test-pg.sh` against Postgres 17 and Redis 7 service containers (`VESSEL_TEST_REDIS_URL`), without Bun or JavaScript dependencies. Cleanup is checked even after failure. The Postgres service uses trust auth and is CI-isolated/ephemeral.
- `ci-success` — waits for change detection and all checks; rejects failures and cancellations while accepting gates skipped by path filters.

Use `ci-success` as the single branch-protection required check. Manual dispatch defaults `force_all` to `true` to run every gate regardless of changed paths.

The local `setup-bun` action reads the pinned version from `package.json`, caches only install artifacts by OS/architecture/Bun version/lockfile, and always performs a frozen install when dependencies are requested. `setup-blood` owns the native toolchain and workspace package fetch.

Optional manual/scheduled storage benchmarks live in `.github/workflows/bench.yml` (artifacts uploaded; not required for PRs). No deployment or release workflows are included here (tracked separately in #36).

## License

Vessel is source-available under the [Business Source License 1.1](./LICENSE).
The Additional Use Grant allows free production use for individual personal,
noncommercial projects and for contributing to Vessel. All company, business,
and organizational production use of the self-hosted software requires a paid
annual per-organization commercial license; see
[LICENSE-COMMERCIAL.md](./LICENSE-COMMERCIAL.md) for the summary. Vessel's own
hosted cloud service is governed by the v1 cloud subscription terms rather than
an additional self-host commercial license. A 30-day evaluation is free. Each
version converts to GPL-2.0-or-later on the fourth anniversary of its first
publicly available distribution. Contributions require an individual or
corporate [CLA](./CLA.md), and telemetry is described in
[PRIVACY.md](./PRIVACY.md). The v1 hosted cloud subscription, tenant isolation,
billing, credit model, and MCP modes are recorded in
[docs/adr/0002-v1-cloud-subscription.md](./docs/adr/0002-v1-cloud-subscription.md).
The v1 MCP transport, tool contract, Context7 compatibility, and code-mode
limits are recorded in
[docs/adr/0003-mcp-contract.md](./docs/adr/0003-mcp-contract.md). The v1
storage backend strategy (Postgres for hosted cloud, custom bsqlite-based
SQLite for self-host/local, pluggable adapters, and search-stack evaluation) is
recorded in
[docs/adr/0004-storage-backend-strategy.md](./docs/adr/0004-storage-backend-strategy.md).
The v1 ingestion pipeline, resource-budget scheduling, queue semantics, and
operator controls are recorded in
[docs/adr/0005-ingestion-pipeline-queue.md](./docs/adr/0005-ingestion-pipeline-queue.md).
The v1 storage schema, snapshot/chunking rules, retrieval/ranking, extraction
providers, cache/search adapters, migrations, and backup/restore design are
recorded in
[docs/adr/0006-storage-schema-retrieval-ranking.md](./docs/adr/0006-storage-schema-retrieval-ranking.md).
The v1 package-composition resolution, release-change extraction, BYOK upgrade
analysis, plan-file schema, plan standard, and plan-only handoff are recorded
in
[docs/adr/0007-package-composition-upgrade-plan.md](./docs/adr/0007-package-composition-upgrade-plan.md).
The v1 deployment topology, Docker-first self-host install/update flow, CLI/MCP
agent installation and auto-update, configuration/secrets, operator/admin
workflows, code-mode sandbox, and hosted resource budgets are recorded in
[docs/adr/0008-deployment-topology-operator-workflows.md](./docs/adr/0008-deployment-topology-operator-workflows.md).
The v1 web, admin, and hosted docs information architecture, Next.js/frontend
architecture, design system and UX principles, server-side per-credential tool
exposure, Context7 source-code tools, SEO/GEO strategy, reference-template
licensing, and v1.1 Context7-parity roadmap are recorded in
[docs/adr/0009-web-surfaces-design-system-tools-seo.md](./docs/adr/0009-web-surfaces-design-system-tools-seo.md).
