# Vessel

Vessel is a resource-light documentation, package-composition, and codemod context engine for AI agents. The core is written in Blood. The web and admin surfaces use Next.js 16 under Turborepo and Bun.

Read `GLOSSARY-MAP.md` before working in a context. Read `DESIGN.md` before working on `apps/web` or `apps/admin`. Read `docs/agents/domain.md`, `docs/agents/issue-tracker.md`, and `docs/agents/triage-labels.md` for repo conventions. Run `blood guide` or `blood guide std` when writing Blood.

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
