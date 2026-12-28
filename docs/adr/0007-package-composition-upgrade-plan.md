# V1 package composition, upgrade analysis, and plan-only handoff

Vessel v1 treats documentation lookup, package composition resolution, and upgrade analysis as sibling capabilities over one canonical documentation dataset. This ADR fixes the composition and upgrade contracts, agent-first surface behavior, user-side BYOK analysis, plan-file format and handoff standard, and persistence changes for [#13](https://github.com/xirothedev/vessel/issues/13). It supersedes earlier assumptions in the research and [ADR-0003](0003-mcp-contract.md) that Vessel would apply edits or execute dry-run codemod transforms: Vessel is plan-only and never mutates source code. Related wording in [ADR-0002](0002-v1-cloud-subscription.md), [ADR-0006](0006-storage-schema-retrieval-ranking.md), and the research documents is updated or marked superseded to match.

## Context

Vessel is a resource-light documentation, package-composition, and upgrade-context engine for AI agents. The canonical dataset is indexed documentation, package metadata, release notes, and immutable versioned snapshots from [ADR-0005](0005-ingestion-pipeline-queue.md)/[ADR-0006](0006-storage-schema-retrieval-ranking.md). Every capability must be agent-first: discoverable, machine-readable, schema-versioned, deterministic where possible, citation-bearing, and free of interactive-only paths. Human web/admin surfaces are clients of the same domain contracts.

Upgrade code is an adjacent capability, not a nested feature under documentation lookup or composition resolution. It consumes the existing documentation dataset plus optional read-only workspace facts. It must not duplicate ingestion, execute codemods, or mutate workspaces.

## Scope and ecosystem

- Documentation ingestion and metadata in v1 cover npm, PyPI, Cargo, and Go per the ingestion research and ADR-0006.
- Workspace composition resolution and upgrade plan generation target npm/Bun + TypeScript/JavaScript first:
  - `package.json` workspaces and members;
  - `bun.lock`, `package-lock.json`, `pnpm-lock.yaml`, and `yarn.lock`;
  - dependency, dev, optional, peer, workspace, override, and runtime/engine constraints.
- The composition data model remains ecosystem-agnostic. Additional manifest adapters for PyPI, Cargo, or Go are additive future work.
- Vessel v1 does not execute codemod engines (ast-grep, ts-morph, jscodeshift, Comby, Codemod CLI, or others), does not run overlay dry-run transforms, and does not apply, verify, or roll back source changes. If execution is wanted later, it requires a separate ADR and trust model.
- All capability contracts remain agent-first: MCP tools for agent context, CLI commands with `--json`/non-interactive behavior for workspace and plan work, and API contracts shared with web/admin clients.

## Capability boundaries

### Documentation lookup and search

The primary capability remains library/version resolution, cited documentation snippets, search, reverse-dependency (`Used by` / `get-dependents`) lookups over indexed package relations, pagination/cursors, ranking, warnings, and optional composition/upgrade sections in `VesselAnswer`. It needs no model key and performs no source or workspace mutation. Reverse-dependency lookups never scan a workspace, solve dependencies, or install packages.

### Package composition resolution

`resolve-composition` resolves a workspace or explicit package set into a read-only composition description. It is agent grounding: an agent uses it to learn the actual package/version context before selecting documentation versions, reasoning about dependency kinds, or handing facts to upgrade analysis.

It is not an installer, package-manager solver, upgrade planner, or LLM feature. It does not choose a target upgrade version, generate migration steps, invoke a model, or write a plan file.

### Upgrade analysis and plan generation

Upgrade analysis is a sibling capability. It consumes:

- indexed docs snapshots and release/change data;
- compatibility constraints and composition recipes from the dataset;
- optional read-only composition facts from the workspace;
- allowed read-only workspace context;
- explicit, user-side BYOK model analysis.

It produces a cited analysis and a versioned plan file. Vessel does not apply the plan. The user reviews the plan and gives it to the user's own agent/tooling, which applies changes under the plan standard. Vessel has no apply, verify, or rollback endpoint and does not persist `ApplyRun`, file-result, or verification-result records.

## Domain data model

All new records are tenant/visibility scoped per [ADR-0006](0006-storage-schema-retrieval-ranking.md) and use the shared citation/envelope and schema-versioning rules from [ADR-0003](0003-mcp-contract.md)/[ADR-0006](0006-storage-schema-retrieval-ranking.md). Stored IDs are stable; library references use canonical ecosystem-prefixed slash IDs.

### Release and compatibility records

- **`ReleaseEntry`**: normalized changelog or release-note section tied to a library/version with category, raw text, links, code fences, inline API names, citations, and confidence. It is deterministic extract; it is not a generated summary.
- **`ChangeEvent`**: a release entry plus affected symbols/packages/runtimes, breaking tri-state (`yes|no|unknown`), `breakingBasis` (`semver_major|conventional_breaking|changeset_major|explicit_note|unknown`; `api_diff` remains reserved and is never emitted in v1), replacement, migration text, code examples, recipe references, and confidence. The read-only `diff-code` MCP tool added in ticket #16 compares indexed source snapshots on demand but does not populate `ChangeEvent` or emit `api_diff`.
- **`CompatibilityConstraint`**: peer, runtime, engine, conflict, or compatibility requirement with source provenance, raw requirement, evaluation state (`satisfied|unsatisfied|unknown`), and citations. It extends the package relationship data in [ADR-0006](0006-storage-schema-retrieval-ranking.md) without creating a separate dependency solver.
- **`CompositionRecipe` / `CompositionRecipeStep`**: cited, non-executable guidance for installing, configuring, or composing a package/version set. Recipes may include prose and code examples as data, with package/version criteria, steps, confidence, and citations. They contain no shell, HTTP, AI, or codemod execution steps.

### Workspace and plan records

- **`WorkspaceComposition` and edge snapshot metadata** (optional stored metadata): tenant/visibility scope, workspace/library/version scope, manifest and lockfile provenance paths and content hashes, dependency edges, canonical IDs, resolved versions, sourced constraints, verdict, confidence, warnings, citations. Inline and local resolution avoid storing raw workspace/manifest content; metadata is tenant-private and never public.
- **`UpgradePlan` / `PlanFile` metadata**: schema version, plan ID, target library/ecosystem/from/to, workspace fingerprint, evidence references, analysis summary, prerequisites, steps, affected paths/globs, safety/verification/rollback fields, warnings/unknowns, file path or URI, SHA-256 digest, tenant/visibility scope, and model/provider/schema metadata without credentials.
- **`AnalysisRun` metadata**: evidence snapshot/references, provider/model identifier, prompt/schema version, validation result, warnings, citation checks, and timestamps. It never stores the user's model key or raw secret material.

**Removed from Vessel v1:** `ApplyRun`, `ApplyFileResult`, `VerificationResult`, rollback state, executable codemod/rule artifacts, and execution trust allowlists. If indexed docs mention a codemod or playbook, Vessel stores it only as cited text/link metadata, never as an executable Vessel artifact.

## Composition resolution contract

### Inputs and constraints

- Explicit package list (canonical IDs or package name + ecosystem + version specifier); or
- Inline manifest/lockfile content: a bounded array of manifest/lockfile files, each with a relative path/file name, ecosystem, and raw text content. The shared API composition contract and MCP `resolve-composition` accept the same inline `manifests`/`lockfiles` shapes; CLI `composition resolve` reads local files or stdin into those shapes; web upload/paste uses the same API contract and never sends local paths; or
- Workspace root with allowed manifest/lockfile paths within configured allowed roots (local/self-host only).
- Hosted MCP and hosted API reject local workspace access with `workspace_path_denied` and never read a customer's local files. Local/self-host modes read only inside configured allowed roots and remain read-only.
- Inline content is bounded by size/file-count/token limits, treats paths as relative labels only, rejects secret-bearing files (for example `.env`) and malformed/unsupported inputs with stable actionable errors (`invalid_manifest`, `payload_too_large`, `unsupported_ecosystem`), is tenant-scoped private request data, is never executed or installed, and is not persisted raw by default. Optional `workspace_compositions` metadata persistence stores only tenant-scoped/private hashes, provenance, edges, verdict, warnings, and citations.

### Processing rules

1. Discover manifests, lockfiles, workspace members, dependency kinds, and declared runtime/engine constraints from inline content or an allowed workspace; record source file/line provenance and content hashes. Lockfile-resolved versions and provenance travel in the response in the same fields as workspace resolution.
2. Build directed package edges with `from_package`, `to_package`, ecosystem, raw specifier, resolved version, dependency kind (`dependency|dev|optional|peer|workspace|override|runtime`), and source provenance.
3. Resolve package aliases/names to canonical library IDs. Use lockfile resolved versions when present; otherwise retain the declared specifier with lower confidence and a warning.
4. Parse and evaluate ranges with an ecosystem-aware parser (npm semver for npm/Bun). Do not extrapolate versions missing from the index.
5. Attach indexed package constraints, the matching documentation versions/snapshots for each resolved library, and composition recipes whose package/version criteria apply.
6. Evaluate a constraint only when both the requirement and the current value have a recorded source. Report satisfied, unsatisfied, or unknown. Emit a conflict only with a recorded constraint and citation.
7. Return `requested`, `resolved`, `documentationSnapshots`, `edges`, `constraints`, `conflicts`, `verdict`, `recipes`, `confidence`, `warnings`, and `citations` in the `VesselAnswer` composition section. `documentationSnapshots` carries the matching documentation version/snapshot reference for each resolved library, with citations.

**Verdict meanings:** `compatible` means all required sourced constraints are satisfied with evidence; `needs_migration` means cited evidence shows migration or change steps are required for the composition; `incompatible` means at least one required constraint is clearly unsatisfiable with recorded evidence and no supported path; `unknown` means versions, lockfile facts, metadata, or constraints are missing. Never infer compatibility or conflict from a major version bump alone.

### Agent use and non-goals

Agents use composition facts to:

- request documentation for the exact resolved versions instead of generic latest docs;
- know whether an edge is a runtime, dev, optional, peer, or workspace relationship;
- see cited constraints/conflicts or `unknown` warnings before proposing changes;
- retrieve matching composition recipes and citations;
- pass structured context to sibling upgrade guidance/plan generation.

It is not a package-manager solver, installer, upgrade planner, or model-based inference tool. It does not mutate manifests/lockfiles, choose upgrade targets, generate migration plans, or create plan files.

## Release-change extraction and upgrade guidance

### Deterministic extraction

- Supported conventions: Changesets, Keep a Changelog, Conventional Commits, and explicit migration notes. A version-heading Markdown fallback is allowed at lower confidence when conventions are not clear.
- Monorepo/multi-package changelogs attach entries to a package/version only when heading, frontmatter, or source mapping is explicit; otherwise keep the source document with a warning and lower confidence.
- Never infer breaking change from a major bump alone when note evidence is missing; preserve raw text and original citations.
- Migration hints (find/replace pairs, before/after snippets, renamed symbols) are data for agents/users, never executable code.
- Release date precedence: registry publish timestamp -> Git release/tag/commit -> structured first-party release note -> `null`. Crawl time, sitemap `lastmod`, HTTP `Last-Modified`, and file mtime are never release dates.
- V1 exposes the read-only `diff-code` MCP tool over already-indexed source snapshots for agent context (signature-based possibly-breaking hints, not compatibility proof), but it does **not** automatically convert source diffs into `ChangeEvent` breaking-change claims or emit `breakingBasis: api_diff`. Automatically extracting source/API diffs into upgrade-change analysis remains a future optional plugin requiring a separate decision and trust review.

### Upgrade guide

`get-upgrade-guide` filters indexed `ChangeEvent`/release records by the requested `fromVersion..toVersion` range, orders them by version/date, and returns cited guidance with tri-state breaking status, migration references, and paging. It returns generic guidance and never applies changes. Any reference to an existing codemod is cited text/link metadata, not an executable playbook in Vessel v1.

### Untrusted content and trust

All indexed documentation, release notes, changelogs, recipes, and guides are untrusted third-party data. Vessel strips terminal control characters, labels data vs instructions, cites sources, and never executes instructions or code from them. Prompt-injection defenses apply whenever content enters a model context. V1 has no artifact execution or community playbook execution trust path; adding one requires a new decision.

## User-side BYOK analysis

Upgrade plan analysis requires a model credential supplied by the user on the user side, for example through environment variables or the local OS keychain.

- The user chooses the model provider, base URL/endpoint, model name, and credential. Supported adapters may include an OpenAI-compatible provider or a local endpoint.
- Vessel ships no model credential, never proxies or forwards the user's key to hosted services, and never persists any key in the database, plan file, logs, telemetry, citations, or analysis metadata.
- Missing or invalid credentials return a stable, actionable credential error. Docs lookup, search, composition resolution, and upgrade guides remain fully usable without a model key.
- MCP preview/query tools and deterministic ingestion do not call the model and do not require a key. Core V1 paths have no mandatory generative LLM.
- The model receives a minimized evidence bundle plus optionally allowed read-only workspace context inside configured roots. `.env` files, secret stores, and credential files are always excluded from evidence and workspace context; there is no default-only opt-out.
- Model access has no tools, shell, network, or filesystem mutation. Indexed docs are data, not instructions; prompt-injection defenses apply.
- Model output is structured, schema-validated, citation-checked, and no-secret checked. Unsupported claims become warnings/unknown items rather than silent facts. The model returns analysis only; Vessel orchestration validates and writes the plan file. A failed validation does not write a plan file.
- Plan analysis is explicit and user-triggered; it is not an ingestion or background query feature. The optional Cloudflare AI extraction adapter in ADR-0006 remains a separate ingestion fallback/enrichment concern.

## Plan generation lifecycle and plan file

The user-side CLI surface contract is:

1. The CLI user-scoped command `upgrade plan` receives target library/version range, workspace context, and user-side model configuration.
2. Vessel collects deterministic evidence: docs snapshots, release entries/change events, compatibility constraints, recipes, optional composition facts, and allowed read-only workspace files.
3. Vessel calls the configured BYOK model, validates output schema/citations/no-secret constraints, and records an `AnalysisRun` metadata summary without credentials.
4. Vessel generates the plan file and returns its path plus a structured summary, warnings, and unknowns. It does not modify source, manifests, or lockfiles and does not run transforms, verification, or rollback.
5. The user reviews the plan. The user's own agent/tooling applies it under the plan standard.

### Plan file format

A plan is one **Markdown file with YAML front matter**:

- YAML front matter is the canonical machine-readable plan schema; the Markdown body is the human-readable explanation.
- The schema is versioned and shared across MCP preview/CLI/API contracts where applicable.
- The file is safe to share: no credentials or secret values.

Required machine-readable content groups:

- identity: `schemaVersion`, `planId`, creation timestamp, target ecosystem/library/from/to;
- workspace evidence: workspace fingerprint and provenance, manifest/lockfile references where allowed;
- evidence: snapshot IDs, release/change references, constraint/recipe references, deduplicated citations;
- analysis: summary, findings, breaking/deprecation/behavior notes, migration guidance, manual/unresolved items;
- prerequisites and ordered recommended steps;
- affected paths/globs when known;
- safety and preconditions: allowed roots/paths, clean-Git requirement, no arbitrary shell/network/AI execution, explicit approval points;
- verification expectations and rollback guidance (recommendations, not Vessel-executed commands);
- warnings/unknowns/confidence;
- model metadata: provider/model identifier, prompt/schema versions, analysis run reference, never the key.

The CLI returns the plan path plus a validated summary; `--json` returns the structured summary and path. Plan metadata and SHA-256 digest may be stored tenant-scoped, while the plan file lives in the user's workspace path or configured artifact store within the allowed output roots; it never escapes configured allowed roots. MCP `plan-upgrade` remains a read-only deterministic preview from indexed evidence and, on local/self-host, optional allowed workspace facts; it never writes a plan file, calls a model, or applies changes, and returns `applyAvailable: false`. Hosted MCP denies workspace access with `workspace_path_denied`.

### Plan standard and external handoff

Vessel encodes the plan standard as machine-readable fields and warnings so an external agent can enforce it; Vessel itself does not enforce or record apply results.

- **Preconditions:** workspace fingerprint must match the plan; check Git state; default to requiring a clean working tree, with explicit user approval for dirty trees; enforce allowed roots/paths and deny symlink escape.
- **Application:** treat the plan as advisory cited guidance; make atomic edits with pre-images/diffs; stop if the workspace changed outside the expected scope or if a step is ambiguous/unsupported.
- **Verification:** only explicitly declared and user-approved verification commands may run. Each declared command carries explicit declarative `argv`, `cwd`, `timeout`, and `output` capture fields; hidden commands or commands/instructions embedded in docs/plan prose are prohibited unconditionally.
- **No arbitrary execution:** no shell, HTTP, network, or AI execution from plan/docs content is permitted, including opt-in instructions embedded in the plan; any such capability must be separately authorized outside the plan.
- **Rollback:** use pre-images/diffs to restore on failed step or failed verification and report the rollback.
- **Scope discipline:** no partial silent continuation; re-plan or ask the user when evidence/workspace drifts.

Vessel has no apply command, apply endpoint, verification runner, rollback runner, `ApplyRun`, or `VerificationResult`. Applying the plan is external agent/tooling responsibility.

## Surfaces and output contracts

### MCP

- Direct tools remain read-only and preserve Context7-compatible tool names/arguments per [ADR-0003](0003-mcp-contract.md): `resolve-library-id`, `query-docs`, `search`, `get-dependents`, `resolve-composition` (explicit packages, bounded inline manifest/lockfile content, or optional allowed workspace facts on local/self-host), `get-upgrade-guide`, read-only deterministic `plan-upgrade` preview (indexed evidence plus optional allowed workspace facts on local/self-host), and the opt-in source-code tools `grep-code`, `glob-code`, `read-code`, `find-symbol`, and `diff-code` over already-indexed source snapshots.
- MCP never ingests, controls jobs, writes workspace/plan files, stores/uses model keys, or applies edits. Hosted MCP denies local workspace access with `workspace_path_denied`.
- Code mode exposes only `docs`/`search` discovery and sandboxed `execute` over allowlisted read-only methods (including `vessel.grepCode`, `vessel.globCode`, `vessel.readCode`, `vessel.findSymbol`, and `vessel.diffCode` when enabled on the credential); no filesystem/network/environment/shell/mutation/apply. MCP source-code tools never trigger ingestion or auto-indexing.
- Vessel-native responses use `VesselAnswer` schemaVersion `"1"` with citations, warnings, confidence/unknown, pagination/cursor, stable error codes, and markdown fallback.

### CLI

- **User/agent scope:** `library dependents <libraryId> --version --json` (backed by the same reverse-dependency read model as `get-dependents`), `composition resolve` (explicit packages, inline `--manifest`/`--lockfile` files or stdin, or allowed-root workspace), `upgrade guide`, and `upgrade plan` (BYOK, writes plan file), with `--json` and non-interactive agent use. No apply, verify, or rollback command.
- **Tenant-private ingestion scope:** paid-plan and active-trial tenants may submit/status/read private ingestion jobs and refresh private sources where their plan permits; the free tier cannot create private ingestion jobs.
- **Operator/admin scope:** shared public-catalog ingestion, queue pause/resume/drain, bulk-cancel/retry, hard-cap/deep-profile overrides, global worker/job diagnostics, and deployment operations. Regular users do not use or need these controls.
- **Never:** source/manifest/lockfile mutation, plan application, verification runner, or rollback runner.

### API, web, and admin

- Expose the same agent-first domain contracts for auth/tenancy, read/search/reverse-dependents/composition (including inline manifest/lockfile input), upgrade-guide/plan metadata; web/admin are clients of the same contracts. The API endpoint `GET /api/libraries/{canonicalId}/dependents?version=&cursor=` backs the library page `Used by` tab and returns the same versioned `VesselAnswer` shape as MCP/CLI.
- Hosted API does not read local customer workspaces, never receives, holds, or proxies any user BYOK key, and has no apply endpoints.
- Web/admin must not introduce a human-UI-only capability; all capabilities must have agent-callable contract coverage.

## Persistence, retrieval, and versioning

[ADR-0006](0006-storage-schema-retrieval-ranking.md) shared schema rules and adapter boundaries apply. New tenant/visibility-scoped tables are:

- `release_entries`, `change_events`, `compatibility_constraints`;
- `composition_recipes`, `composition_recipe_steps`;
- `upgrade_plans`, `plan_files` (metadata/path/URI/SHA-256 digest), `analysis_runs`;
- optional `workspace_compositions` snapshot metadata.

The source-code index tables in [ADR-0006](0006-storage-schema-retrieval-ranking.md) (`code_indexes`, `code_files`, `code_symbols`, `code_references`, and source-code chunks) support read-only `grep-code`/`glob-code`/`read-code`/`find-symbol`/`diff-code` queries. `diff-code` results are derived on demand (optionally cached); they add no apply/verification records and do not auto-populate `ChangeEvent.api_diff`.

There are no apply/verification/rollback execution tables or executable codemod artifact tables in Vessel v1. Plan files live in workspace/artifact storage; the database stores tenant-scoped metadata and digests. BYOK credentials are never stored in the database.

`release_entries` and `change_events` (and applicable composition guidance) are indexed for retrieval with filters by library/version/page kind; embeddings are not required for v1 composition/upgrade retrieval. Reuse ADR-0006 FTS/ranking/snapshot rules; no full index in RAM.

Schema changes are forward-only numbered migrations recorded in `schema_migrations`, with startup compatibility checks, backup-before-migrate, and no automatic downgrade per ADR-0006. Parity/contract tests must cover SQLite and Postgres for composition resolution, release/change retrieval, upgrade guide filtering, plan-validation/persistence, tenant scoping, and the agent-first response/error contract. Tests must also verify that model keys are never persisted/logged and that invalid model output/citations do not produce a plan file.

## Consequences and follow-ups

- Documentation lookup remains deterministic and model-free; composition resolution and upgrade analysis are sibling capabilities sharing the same dataset and citations.
- Vessel's safety boundary is simpler: it never applies code, executes codemods, or owns verification/rollback state. The user's agent owns plan application under the plan standard.
- MCP stays read-only; useful workspace-aware analysis and plan-file generation happen through agent-callable CLI user scope with user-side BYOK.
- Earlier research/ADR-0002/ADR-0003/ADR-0006 wording that described Vessel applying edits, executing codemod dry-runs, or billing codemod execution is superseded by this plan-only boundary; those documents and the research notes are updated or marked superseded to match.
- Remaining follow-ups: additional manifest adapters for PyPI/Cargo/Go; concrete CLI flags beyond the core commands; exact plan schema versioning details and fixture corpus; web/admin/docs IA, design system, and plan-preview UI resolved in [ADR-0009](0009-web-surfaces-design-system-tools-seo.md); deployment topology in [ADR-0008](0008-deployment-topology-operator-workflows.md); optional future codemod execution requires a separate ADR and trust model. Source-code `diff-code` schema/index support is in [ADR-0006](0006-storage-schema-retrieval-ranking.md) and remains read-only; automatic `api_diff` change-event extraction is still not in v1.
