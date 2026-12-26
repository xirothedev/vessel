# Vessel

Vessel is a fast, resource-light documentation, package-composition, and codemod context engine for AI agents. The core is written in [Blood](https://github.com/anomalyco/blood); the user and admin surfaces use Next.js 16 with Turborepo and Bun.

## Repository layout

| Path                 | Purpose                               |
| -------------------- | ------------------------------------- |
| `apps/web`           | User-facing web application           |
| `apps/admin`         | Admin web application                 |
| `apps/api`           | Blood HTTP API backend                |
| `apps/cli`           | Blood CLI                             |
| `apps/mcp`           | Blood MCP server with code mode tools |
| `apps/worker`        | Blood indexing and codemod worker     |
| `packages/core`      | Blood domain types and pure logic     |
| `packages/store`     | Blood persistence layer               |
| `packages/ingest`    | Blood ingestion orchestration         |
| `packages/resolver`  | Blood library/package resolver        |
| `packages/search`    | Blood retrieval and ranking           |
| `packages/codemod`   | Blood upgrade and codemod engine      |
| `packages/ui`        | Shared React UI primitives            |
| `packages/contracts` | Shared TypeScript contracts           |

Agent instructions live in `AGENTS.md`. Domain vocabulary is mapped in `GLOSSARY-MAP.md`.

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
