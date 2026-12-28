# Vessel

Vessel is a resource-light documentation, package-composition, and upgrade-context engine for AI agents. The core is written in Blood. The web and admin surfaces use Next.js 16 under Turborepo and Bun.

Read `GLOSSARY-MAP.md` before working in a context. Read `ARCHITECTURE.md` before changing or reviewing the system. Read `DESIGN.md` before working on `apps/web` or `apps/admin`. Read `docs/agents/domain.md`, `docs/agents/issue-tracker.md`, and `docs/agents/triage-labels.md` for repo conventions. Run `blood guide` or `blood guide std` when writing Blood.

## Architecture

`ARCHITECTURE.md` is the living cross-cutting architecture map. Keep it up to date in the same change whenever you change capabilities, surface responsibilities (including MCP vs CLI), component boundaries, data flows, storage/search/cache adapters, deployment topology, plan/apply boundaries, or cross-cutting policies. When an ADR changes, update `ARCHITECTURE.md` too and resolve contradictions explicitly; never leave stale architecture.

Vessel is plan-only: no MCP, CLI, or API apply path exists. MCP is read-only, and generative upgrade-plan analysis uses the user's own model key on the user side. Do not add apply, source-mutation, codemod-execution, verification, or rollback paths without updating this architecture and the relevant ADR first.

Design every capability agent-first: expose a discoverable, machine-readable contract (MCP method, CLI JSON/non-interactive mode, or API) with stable versioned output, citations, warnings, and actionable errors. Human UI is a client of the same contract, not the only path. Keep BYOK credential setup, plan approval, and operator/admin job controls as explicit permissioned gates.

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
