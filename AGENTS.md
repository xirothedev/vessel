# Vessel

Vessel is a resource-light documentation, package-composition, and upgrade-context engine for AI agents. The core is written in Blood. The web, admin, and hosted docs surfaces use Next.js 16 under Turborepo and Bun.

Read `GLOSSARY-MAP.md` before working in a context. Read `ARCHITECTURE.md` before changing or reviewing the system. Read `DESIGN.md` before working on `apps/web`, `apps/admin`, `apps/docs`, or `packages/ui`, and read the context `AGENTS.md` for that app/package. Read `docs/agents/domain.md`, `docs/agents/issue-tracker.md`, and `docs/agents/triage-labels.md` for repo conventions. Run `blood guide` or `blood guide std` when writing Blood.

## Architecture

`ARCHITECTURE.md` is the living cross-cutting architecture map. Keep it up to date in the same change whenever you change capabilities, surface responsibilities (including MCP vs CLI), component boundaries, data flows, storage/search/cache adapters, deployment topology, plan/apply boundaries, or cross-cutting policies. When an ADR changes, update `ARCHITECTURE.md` too and resolve contradictions explicitly; never leave stale architecture.

Vessel is plan-only: no MCP, CLI, or API apply path exists. MCP is read-only, and generative upgrade-plan analysis uses the user's own model key on the user side. Do not add apply, source-mutation, codemod-execution, verification, or rollback paths without updating this architecture and the relevant ADR first.

Design every capability agent-first: expose a discoverable, machine-readable contract (MCP method, CLI JSON/non-interactive mode, or API) with stable versioned output, citations, warnings, and actionable errors. Human UI is a client of the same contract, not the only path. Keep BYOK credential setup, plan approval, and operator/admin job controls as explicit permissioned gates.

UI starting bases are pinned git submodules under `references/` (`next-shadcn-admin-dashboard` for `apps/admin`; `fumadocs` for the Fumadocs reader in `apps/web` and the hosted-only `apps/docs`). Read the relevant template's `AGENTS.md` first, reuse the maximum useful code, and customize only missing or unfit parts. Direct code copying/adaptation is allowed only from MIT/Apache-2.0/BSD/ISC sources with full LICENSE/NOTICE retained and a `THIRD_PARTY_NOTICES.md` source/commit record; AGPL/SSPL/enterprise `ee/` carve-outs are pattern-reference only. Never copy Context7 source. `apps/docs` is hosted-only and not part of the self-host Docker/Compose bundle.

## Agent skills

### Issue tracker

GitHub Issues in `xirothedev/vessel`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five canonical labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Blood language

Load the `blood` skill (`.agents/skills/blood/SKILL.md`) before writing, reviewing, or testing Blood code. Workers must use it for Blood changes.

### Domain docs

Multi-context layout: root `GLOSSARY-MAP.md` points to per-app and per-package glossaries. See `docs/agents/domain.md`.

## Workspace commands

- Blood: `blood check`, `blood test`, `blood lint` (workspace config: `workspace.blood`)
- JavaScript/TypeScript: `bun install`, `bun run check`, `bun run build`, `bun run lint`
- Format: `bun run format`
