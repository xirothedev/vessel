# Codemod engines and upgrade-context extraction

- Ticket: [#5](https://github.com/xirothedev/vessel/issues/5)
- Date: 2026-12-26
- Scope: Vessel v1 codemod package (`packages/codemod`), release-change extraction,
  compatibility modelling, composition-to-codemod suggestions, and Blood orchestration
- Status: research complete; recommendation for decision ticket #13; execution, dry-run, apply, and codemod-engine recommendations superseded by [ADR-0007](../adr/0007-package-composition-upgrade-plan.md) (Vessel v1 is plan-only and executes no codemod engines, dry-run/apply/verify/rollback, or apply records)

## Executive recommendation

Vessel v1 should not build its own AST parser or rewrite engine first. It should
own the **upgrade context, playbook contract, safety policy, and orchestration**,
and use existing engines behind narrow adapters:

1. **ast-grep first for speed and coverage.** Use declarative ast-grep YAML rules
   and `ast-grep run` / `ast-grep scan` for cross-language structural search,
   lint-style findings, and simple fixes. It is a small CLI with tree-sitter
   matching, structured JSON output, and non-mutating previews by default.
2. **ts-morph second for TypeScript/JavaScript semantics.** Use a trusted
   Node/Bun sidecar for project-aware edits that need the TypeScript type checker,
   import/symbol analysis, multi-file moves, or pre-emit diagnostics.
3. **jscodeshift as a compatibility and legacy runner, not the core.** Support
   existing jscodeshift transforms through an opt-in adapter; do not execute
   arbitrary downloaded JavaScript transforms without a trust boundary.
4. **Comby as an optional simple-rewrite adapter.** Keep it for lightweight
   structural search/replace when ast-grep coverage is poor, not as the primary
   JavaScript/TypeScript engine.
5. **Tree-sitter as a parsing substrate.** Use it through ast-grep now. Blood's
   pure `pkg/tree_sitter` runtime is a later option after Vessel owns a grammar
   table build pipeline and tests external scanners.
6. **Codemod CLI/Registry workflows as a schema and compatibility reference.**
   Its `codemod.yaml`/`workflow.yaml` model and `--dry-run` overlay semantics
   are useful design inputs, and an optional integration path for existing
   registry codemods, but not a required v1 dependency.

Feed codemods from two evidence streams:

- **Package docs and release notes** extracted during ingestion into versioned
  change events with citations, migration text, code snippets, and confidence.
- **Project package composition** read from the target workspace manifests and
  lockfiles, matched against semantic-version ranges, peer dependencies, runtime
  constraints, and playbook applicability.

Default every codemod operation to **read-only discovery and dry-run preview**.
Apply only on explicit request, from a clean Git state, through a staged overlay
or temporary copy, with path allowlists, pre-image hashes, verification, and a
clear rollback path.

## Findings: codemod and AST tools

### Comparison

| Tool            | Parsing model                                                                 | Languages                                        | Main strengths                                                                                        | Main limits                                                                                                   | Preview/apply model                                                                                                                   | Vessel v1 role                                       |
| --------------- | ----------------------------------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| **ast-grep**    | Tree-sitter AST; pattern or YAML rule per file                                | Many tree-sitter languages; strong JS/TS support | Declarative rules, relational constraints, transforms/rewriters, fast CLI, JSON/JSONL output          | Syntactic per-file matching; no TypeScript type checker or project-wide symbol resolution                     | `run --rewrite` shows a diff; `--interactive` or `-U/--update-all` writes; `scan` has `-U` and exit code 1 for error-severity matches | **Primary declarative engine**                       |
| **ts-morph**    | TypeScript compiler API wrapper                                               | TypeScript/JavaScript                            | Type checker, symbol/import navigation, project-wide multi-file edits, diagnostics                    | Node sidecar, heavier memory/startup, JS/TS only, imperative transforms                                       | Manipulations are in memory until `await project.save()`; diagnostics via `getPreEmitDiagnostics()`; use in-memory FS for previews    | **Primary semantic TS/JS engine**                    |
| **jscodeshift** | recast/estree-style AST runner                                                | JavaScript/TypeScript by parser                  | Huge legacy codemod ecosystem, print/dry modes, worker parallelism, formatting preservation           | Transform is arbitrary JS; mostly file-level API; parser/type-check depth varies; dependency and trust burden | `--dry`, `--print`, `--fail-on-error`; transform returns source string or nothing                                                     | **Compatibility adapter** for existing codemods      |
| **Comby**       | Language-aware structural matcher with holes                                  | Many languages via matchers                      | Small binary, concise match/rewrite templates, TOML rule files, simple CLI                            | Less expressive than full AST rules; no type or project analysis; hole matching is not a compiler AST         | `-match-only`, `-diff`, `-json-lines` for preview; `-in-place` writes                                                                 | **Optional simple-rewrite adapter**                  |
| **Tree-sitter** | Incremental parser/runtime; S-expression queries                              | Grammars per language                            | Error-tolerant incremental parsing, queries, captures/predicates, good foundation for editors/engines | Parser library, not a codemod runner: no built-in plan, apply, rename, or rollback                            | Parse/query only; rewriting must compute and apply text edits                                                                         | **Substrate** through ast-grep; future Blood runtime |
| **Codemod CLI** | Workflow runner over codemod, JSSG/js-ast-grep, ast-grep, AI, and shell steps | JS/TS and shell-driven ecosystems                | Registry packaging, workflow schema, dry-run overlay, cumulative diff, JSONL events                   | Workflow steps can run shell/HTTP/AI; not a low-level parser; arbitrary code/dependency trust                 | `--dry-run` runs steps on an overlay, later steps see prior would-be changes, shell/HTTP/AI are skipped unless configured             | **Reference and optional compatibility runner**      |

### ast-grep

ast-grep uses tree-sitter-style structural matching and supports two authoring
shapes: a command-line pattern plus `--rewrite`, or YAML rules with an `id`,
`language`, `rule`, optional `constraints`/`utils`/`transform`, and `fix`.

- The rewrite guide says `ast-grep run --pattern ... --rewrite ...` shows a diff
  of the proposed changes, `--interactive` asks before applying, and
  `--update-all`/`-U` accepts without confirmation
  ([rewrite guide](https://ast-grep.github.io/guide/rewrite-code.html)).
- Rule objects support atomic patterns, relational rules (`inside`, `has`,
  `follows`, `precedes`), composites (`all`, `any`, `not`, `matches`), and
  `fix`/transform/rewriter patching
  ([YAML reference](https://ast-grep.github.io/reference/yaml.html),
  [rule object](https://ast-grep.github.io/guide/rule-config.html)).
- `ast-grep scan` accepts a single rule or `sgconfig.yml` with `ruleDirs`, emits
  JSON in `pretty`, `stream`, or `compact` styles, supports `--interactive` and
  `-U/--update-all`, and exits with status 1 when at least one `error`-severity
  rule matches ([scan reference](https://ast-grep.github.io/reference/cli/scan.html),
  [project config](https://ast-grep.github.io/guide/project/project-config.html),
  [exit codes](https://ast-grep.github.io/reference/cli/scan.html)).
- Rule severity is `error`, `warning`, `info`, `hint`, or `off`; `fix` can be a
  replacement string or empty string to delete a match
  ([YAML reference](https://ast-grep.github.io/reference/yaml.html)).

**Vessel assessment.** This is the best first engine for v1: declarative rules
are auditable, can be versioned as data, produce stable JSON for Blood, and do
not require Vessel to host a language runtime. The boundary is clear: ast-grep
cannot resolve TypeScript types, cross-file imports, or arbitrary API semantics,
so those cases go to ts-morph or a trusted project-specific transform.

### ts-morph

ts-morph wraps the TypeScript compiler API with an object-oriented project and
node model.

- Create a `Project`, optionally from `tsconfig.json` or an in-memory file system,
  add source files, manipulate nodes, and call `await project.save()` to write all
  changes. Operations are deferred until `project.save()`, which avoids leaving
  files in a halfway state if an error occurs
  ([README](https://github.com/dsherret/ts-morph#readme),
  [manipulation](https://github.com/dsherret/ts-morph/blob/latest/docs/manipulation/index.md)).
- `project.getPreEmitDiagnostics()` and
  `sourceFile.getPreEmitDiagnostics()` return syntactic, semantic, global,
  options, config, and optional declaration diagnostics
  ([diagnostics](https://github.com/dsherret/ts-morph/blob/latest/docs/setup/diagnostics.md)).
- `emitToMemory()` returns emitted files without writing to disk; `project.save()`
  is the explicit write boundary
  ([emitting](https://github.com/dsherret/ts-morph/blob/latest/docs/emitting.md)).

**Vessel assessment.** Use ts-morph for codemods that need type information,
project-wide imports/exports, rename/move operations, or verification. It should
run as a separated Bun/Node sidecar with trusted Vessel-authored transforms, not
as code loaded from untrusted documentation. It is JS/TS-only and is not the
default engine for every language.

### jscodeshift

jscodeshift is a runner around a transform module. The module receives
`(fileInfo, api, options)`; returning a changed source string marks a successful
transform, returning the same string is unsuccessful, and returning nothing means
the file was not transformed. The parser can be selected with
`--parser=babel|babylon|flow|ts|tsx` or exported by the transform
([README](https://github.com/meta/jscodeshift/blob/main/README.md)).

The CLI includes `--dry` (no file changes), `--print` (print transformed output),
`--fail-on-error`, `--cpus`/`--run-in-band`, `--ignore-pattern`, and
`--gitignore`. The README documents `api.stats` for collecting statistics during
dry runs ([README](https://github.com/meta/jscodeshift/blob/main/README.md)).

**Vessel assessment.** Existing jscodeshift transforms are valuable for
compatibility, but their arbitrary JavaScript is a supply-chain and sandbox
problem. Treat them as opt-in, allowlisted engine artifacts with a pinned digest,
or run them only in an isolated worker/CLI context. Do not build new Vessel core
rules in jscodeshift unless compatibility requires it.

### Comby

Comby performs structural search and replace using match templates, holes, and
optional rewrite templates. TOML configuration files contain named tables with a
required `match` key and optional `rule` and `rewrite` keys; rules are applied in
alphabetical table order
([configuration source](https://github.com/comby-tools/comby/blob/master/lib/app/configuration/command_configuration.ml)).
It has `-match-only`, `-diff`, `-json-lines`, `-in-place`, `-stdin`, and
`-matcher`/`-list` flags
([CLI source](https://github.com/comby-tools/comby/blob/master/src/main.ml),
[overview](https://comby.dev/docs/overview)). The pipeline can return matches
without performing substitutions, and previews unified diffs or JSON diffs
([pipeline](https://github.com/comby-tools/comby/blob/master/lib/app/pipeline/pipeline.ml)).

**Vessel assessment.** Comby is useful when a quick language-agnostic hole
rewrite is enough, but it is weaker than ast-grep for JS/TS rules, rule
composition, and structured fix metadata. Keep it behind an optional adapter;
do not add a second default rewrite language.

### Tree-sitter

Tree-sitter is a parser generator and incremental parsing library. It provides
S-expression query patterns with captures and predicates
([query syntax](https://tree-sitter.github.io/tree-sitter/using-parsers/queries/1-syntax.html)),
and its CLI can parse files or run queries, with non-zero status on parse errors
([parse](https://github.com/tree-sitter/tree-sitter/blob/master/docs/src/cli/parse.md),
[query](https://github.com/tree-sitter/tree-sitter/blob/master/docs/src/cli/query.md)).
Incremental reparsing is a core API property
([Rust binding overview](https://github.com/tree-sitter/tree-sitter/blob/master/lib/binding_rust/README.md)).

Tree-sitter is not a codemod runner: it parses and matches syntax, while a caller
must decide edits, ranges, formatting, verification, and write policy.

Blood 0.0.23 includes `pkg/tree_sitter`, a pure-Blood incremental GLR runtime for
pre-extracted `.bstb` v2 grammar tables with queries, COW edits, and some
external-scanner support. It lacks runtime grammar compilation, has only the JS
external scanner bundled, and lacks minimum-cost error recovery
(`research/blood-runtime:docs/research/blood-runtime.md` §"HTML parsing,
Markdown/XML/PDF, Tree-sitter, regex, and syntax" at `0a0e8c1`; also
`.agents/skills/blood/SKILL.md` "Already Exists"). That makes it a credible
future custom-analysis path, not the first codemod engine for v1.

### Codemod CLI workflow model

Codemod CLI is useful evidence for Vessel's migration playbook contract:

- `codemod.yaml` declares `schema_version`, package metadata, target languages,
  capabilities, and one or more workflows
  ([quickstart](https://github.com/codemod/codemod/blob/main/docs/community/oss-quickstart.mdx)).
- A `workflow.yaml` uses nodes and ordered steps, including `codemod` registry
  steps, `js-ast-grep` transforms, `ai` steps, `ast-grep` rules, and `run` shell
  commands, with optional parameter and state schemas
  ([workflow YAML](https://github.com/codemod/codemod/blob/main/docs/community/workflows/yaml.mdx)).
- `workflow run` supports `--dry-run`, `--allow-dirty`, `--target`,
  `--no-interactive`, and workflow parameters
  ([CLI source](https://github.com/codemod/codemod/blob/main/crates/cli/src/commands/workflow/run.rs)).
- Its `--dry-run` is an overlay simulation: every step runs without changing files,
  later steps see earlier would-be changes, and the run ends with a cumulative
  diff (`run_diff` events with `--format jsonl`). Shell commands, HTTP requests
  (unless `dryRun: "perform"`), agents, and skill installs are skipped, and the
  run is not saved ([CLI docs](https://github.com/codemod/codemod/blob/main/docs/community/cli.mdx)).

**Vessel assessment.** Borrow the overlay dry-run semantics and step taxonomy,
but do not adopt arbitrary shell/AI steps in the default path. A Vessel playbook
should describe deterministic engine steps and verification explicitly, with
optional extensions disabled unless the operator opts in.

## Upgrade-context extraction

### Source inputs already defined by ingestion

The ingestion research already distinguishes package registry metadata, Git
repositories, docs pages, and local directories, and defines `DocumentRecord`
fields including `page_kind` (`guide`, `reference`, `changelog`,
`release_note`, `api_reference`, `other`), `version_id`, `documentation_section`,
headings, links, and content hashes. Registry metadata supplies canonical
versions and release timestamps; Git supplies release objects/tags, changelogs,
and manifests (`research/ingestion:docs/research/ingestion.md` at `9018c3a`,
§"Extraction schema for Vessel v1" and §"Package registry discovery"). GitHub
Releases expose tags and `published_at`
([GitHub releases API](https://docs.github.com/en/rest/releases/releases)).

Vessel should extend that pipeline with deterministic release-change records
rather than making codemod suggestions directly from raw prose.

### Supported release-note and changelog conventions

- **Changesets.** A changeset is Markdown with YAML frontmatter mapping package
  names to `major`, `minor`, or `patch`, followed by a Markdown body that becomes
  the changelog summary
  ([getting started](https://github.com/changesets/changesets/blob/main/docs/guide/getting-started.md)).
  Changesets recommends that major changesets say WHAT changed, WHY, and HOW a
  consumer should update; the writing guide shows migration steps such as
  find-and-replace pairs
  ([writing changesets](https://github.com/changesets/changesets/blob/main/docs/guide/writing-changesets.md),
  [major warning](https://github.com/changesets/changesets/blob/main/packages/cli/src/commands/add/index.ts)).
- **Keep a Changelog 1.1.** The convention uses an `Unreleased` section and
  categories such as `Added`, `Changed`, `Deprecated`, `Removed`, `Fixed`, and
  `Security`, with version/date headings
  ([Keep a Changelog](https://keepachangelog.com/en/1.1.0/)).
- **Conventional Commits 1.0.** `fix:` correlates with PATCH, `feat:` with MINOR,
  and a `BREAKING CHANGE:` footer or `!` after type/scope marks a breaking API
  change; other types have no implicit semantic-version effect unless they carry
  a breaking marker
  ([Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/)).
- **Semantic Versioning 2.0.0.** Versions are MAJOR.MINOR.PATCH; backward-
  incompatible public API changes increment MAJOR, backward-compatible feature
  additions increment MINOR, and backward-compatible fixes increment PATCH
  ([SemVer 2.0.0](https://semver.org/)). SemVer requires a declared public API;
  it does not mean every release's source diff is mechanically codemodable.
- **Ecosystem manifests.** npm declares `peerDependencies`, `peerDependenciesMeta`,
  and `engines` in `package.json`; as of npm 7, peer dependencies are installed by
  default, and optional peers allow host integration flexibility
  ([npm package.json](https://docs.npmjs.com/cli/v11/configuring-npm/package-json#peerdependencies)).
  The ingestion note lists PyPI `requires_python`, crates.io metadata, and Go
  module version metadata as analogous signals
  (`research/ingestion:docs/research/ingestion.md` §"Package registry discovery").

### Extraction rules for Vessel v1

1. **Segment first, summarize never.** Split changelog or release-note Markdown
   into versioned sections using explicit headings/frontmatter. Attach entries to
   `library_id` and `version_id` only when the heading, frontmatter, or source
   mapping is unambiguous; otherwise keep the source document and low confidence.
2. **Extract structured entries.** Record category, text, code fences, inline
   API names, links, and a citation to the original document/heading. Preserve
   raw text so an agent can quote or verify it.
3. **Label breaking changes with evidence.** Use explicit markers such as
   `BREAKING CHANGE`, `Breaking`, a changeset `major` entry plus migration
   instructions, or a registry deprecation/removal notice. Record the basis and
   confidence; do not infer "breaking" from a major bump alone when matching
   automated fixes.
4. **Extract migration hints, not executable code.** Capture find/replace pairs,
   before/after code fences, renamed symbols, deprecation replacements, and links
   to migration guides. Treat extracted snippets as documentation data, never as
   code to execute automatically.
5. **Index with FTS, not embeddings, for v1.** Add release entries to the local
   SQLite/FTS5 store alongside docs/chunks so codemod suggestions can retrieve
   passages filtered by library, version, and `page_kind` without leaving the
   resource gates (`research/storage-retrieval:docs/research/storage-retrieval.md`
   at `05dec68`, §"Data layout recommendation").
6. **Keep provenance reproducible.** Store extractor name/version, source locator,
   resolved commit or registry version, content hash, fetched time, and warnings,
   matching the ingestion envelope.

## Compatibility and breaking-change modelling

Model compatibility as data at two layers:

### 1. Release-change layer

A `ChangeEvent` describes one documented change between package versions:

- identity: `id`, `library_id`, `package`, `ecosystem`, `introduced_in`
  (version), optional `removed_in` or `deprecated_since`
- classification: `category` (`added|changed|deprecated|removed|fixed|security|
other`), `breaking` (`yes|no|unknown`), `breaking_basis`
  (`semver_major|conventional_breaking|changeset_major|explicit_note|api_diff|
unknown`), `confidence`
- affected API: optional `symbols[]`, `packages[]`, `runtimes[]`, and
  `replacement` hints
- evidence: `citations[]` (document/version/heading/URL), raw text, migration
  links, code examples, extractor version, content hash
- automation: optional `playbook_ids[]` and `auto_fixable` confidence

Breaking change is deliberately tri-state. "Unknown" is safer than guessing.
A major release can contain migration steps not captured by a codemod; a minor
or patch release in a pre-1.0 range can still break consumers, because SemVer
allows unstable public APIs before 1.0.0.

### 2. Project-composition layer

Read the target workspace rather than assuming it from indexed docs:

- workspace root and members (for example `package.json` workspaces,
  `pnpm-workspace.yaml`, Cargo workspaces, Python projects)
- manifests and lockfiles: direct dependencies, dev dependencies, optional and
  peer dependencies, resolved versions, overrides, and workspace links
- runtime/toolchain constraints (`engines`, `requires_python`, etc.)
- dependency edges with `from_package`, `to_package`, `specifier`,
  `resolved_version`, `kind`, and source file
- upgrade candidates: `(edge, current_version, target_version)`

Range evaluation must use an ecosystem-aware parser. For npm, node-semver
documents hyphen, X-range, tilde, and caret ranges, including special prerelease
handling ([node-semver ranges](https://github.com/npm/node-semver#ranges)). The
SemVer spec is the semantic model, not a substitute for each ecosystem's range
syntax. `pkg/semver` is listed as an early Blood package for semantic versions
and requirements (`.agents/skills/blood/SKILL.md`, "Already Exists"; see also
`blood guide packages`).

For a candidate edge, compute a compatibility verdict:

- `compatible`: target range satisfies the edge and all known peer/runtime
  constraints, with no recorded breaking change affecting detected usage.
- `needs_migration`: target is allowed or selected, but breaking/deprecation
  change events apply or a codemod is available.
- `incompatible`: peer, runtime, or conflict constraints fail.
- `unknown`: insufficient or low-confidence evidence.

Do not collapse the verdict into the version bump. Store the contributing
evidence so an agent can explain why an upgrade is or is not safe.

## Package docs and composition feeding codemod suggestions

A suggestion should be computed, not guessed. The suggested flow is:

1. **Resolve composition.** Identify installed package/version edges from the
   target workspace and available target versions from registry metadata.
2. **Retrieve upgrade context.** Fetch version/date records, release notes,
   changelogs, deprecation notices, and migration guides for the package across
   the version interval. Use FTS filtered by `library_id`, version range, and
   `page_kind` (changelog/release_note/guide); prefer citations over generated
   prose.
3. **Match playbooks by hard constraints.** Check ecosystem, package, language,
   `from` range includes current version, `to` range includes target version,
   required peers/runtimes, and exclude patterns.
4. **Preflight actual usage.** Run lightweight ast-grep patterns for exports,
   imports, call shapes, or config keys associated with a change event. Return
   file locations/counts. Use ts-morph only when semantic usage or type context
   is required. If no call sites match, lower automation confidence and say so.
5. **Rank and explain.** Rank by exact version coverage, evidence quality,
   detected call sites, peer/runtime compatibility, and playbook trust. Return
   the top candidates with citations, engine, expected file scope, dry-run
   availability, and blockers.
6. **Produce a plan, not an edit.** The response includes the selected playbook,
   ordered steps, unresolved manual items, verification expectations, and a
   preview command. Apply stays a separate explicit action.

Package docs therefore supply the **why and what** (change events, migration
guides, examples, deprecation/removal evidence), while package composition
supplies the **where and whether** (installed versions, dependency edges, peer
constraints, target workspace files). Neither alone is enough for a trustworthy
codemod suggestion.

## Migration playbook and data model options

### Option A: Static engine-native files only

Store ast-grep YAML rules, jscodeshift transforms, and hand-written READMEs in a
repository; invoke engines directly.

- Pros: simplest to start, human-reviewable diffs, native to each engine.
- Cons: no uniform version/applicability model, weak provenance, poor querying
  from docs/composition, mixed trust and dry-run behavior, hard to link rules to
  extracted release notes.
- Fit: useful as the **inner rule format**, not the whole Vessel model.

### Option B: Normalized relational model in SQLite

Store release entries, change events, compatibility rules, playbooks, steps,
citations, and plan/apply runs in the local SQLite database alongside docs.

- Pros: query by package/version/composition, FTS over evidence, stable IDs,
  provenance, run history, and a single storage path consistent with prior
  storage research.
- Cons: schema/versioning work; rules still need portable files; DB is not the
  authoring surface for codemod authors.
- Fit: **required for matching, retrieval, and auditability**.

### Option C: Codemod workflow package format

Adopt the Codemod Registry package layout (`codemod.yaml` plus
`workflow.yaml`) and delegate execution to Codemod CLI.

- Pros: interoperability with existing registry workflows and step types;
  battle-tested overlay dry-run behavior.
- Cons: shell/AI/HTTP steps and arbitrary JS expand the attack surface; CLI and
  Node runtime add dependencies; Vessel's package/version matching and
  citations are still Vessel's responsibility.
- Fit: **interchange/import format**, optional opt-in runner.

### Recommended hybrid model

Use a **Vessel-native playbook contract** stored as versioned files and indexed
in SQLite, with engine-native artifacts referenced by hash. The playbook is
data; adapters execute only allowlisted engine kinds.

Suggested entities:

- `PackageRelease` / existing `LibraryRecord`, `VersionRecord`: package/version
  identity, release date, docs/source references, manifest metadata.
- `ReleaseEntry`: normalized changelog/release-note item with version, category,
  text, links, code fences, breaking flag, basis, and citation.
- `ChangeEvent`: release entry plus affected symbols/packages and optional
  linked playbooks.
- `CompatibilityConstraint`: edge/peer/runtime constraint with source manifest
  and evaluated ranges.
- `CodemodRuleArtifact`: engine (`ast-grep`/`ts-morph`/`jscodeshift`/`comby`),
  path/URI, digest, version, language, trust level, capabilities, and citations.
- `MigrationPlaybook`: schema version, id, package/ecosystem, from/to ranges,
  applicability, prerequisites, steps, verification, safety policy, evidence.
- `UpgradePlan`: instantiated playbook for one workspace/edge/target version,
  with selected steps, file globs, resolved versions, and expected edits.
- `ChangePlan` / `ApplyResult`: per-file edits, unified diff, pre-image hashes,
  applied/skipped/failed steps, verification results, and rollback metadata.

Example playbook shape (illustrative, not final schema):

```yaml
schema_version: "1"
id: "example-pkg-1-to-2"
ecosystem: npm
package: "example-pkg"
from: ">=1.0.0 <2.0.0"
to: ">=2.0.0 <3.0.0"
languages: ["typescript", "tsx"]
applies_to:
  include: ["src/**/*.{ts,tsx}"]
  exclude: ["**/*.test.*", "dist/**"]
prerequisites:
  peers: { "react": ">=18" }
steps:
  - id: "remove-old-api"
    engine: ast-grep
    rule: "rules/example-pkg-1-to-2.yml"
    mode: "fix"
  - id: "update-imports"
    engine: ts-morph
    transform: "transforms/example-pkg-1-to-2.ts"
    trust: "vessel-authored"
verification:
  required: ["tsc --noEmit"]
  optional: ["unit-tests"]
safety:
  require_clean_git: true
  allow_network: false
evidence:
  - "document:changelog/example-pkg@2.0.0#breaking"
```

Rules that should be explicit in the contract:

- **Ranges and version identity** are data, not embedded in prose.
- **Steps are ordered and typed.** Each step names an engine, target globs,
  artifact digest, and whether it can preview without side effects.
- **Capabilities are declared.** Shell/network/AI steps are not default and
  require explicit policy.
- **Citations are attached to suggestions**, not invented at answer time.
- **Verification is separate from mutation** and can be required or optional.

## Safe dry-run and apply patterns

### Recommended lifecycle

1. **Discover (read-only).** Read manifests, lockfiles, and source files; evaluate
   ranges; retrieve docs; run ast-grep queries/patterns without `-U` or
   `--interactive`.
2. **Plan.** Build `UpgradePlan` and an edit plan with exact file paths, ranges,
   old/new text, rule/transform IDs, and preconditions (pre-image hashes).
3. **Dry-run.** Execute steps against an in-memory overlay or temporary copy.
   Later steps see earlier would-be changes. Generate a cumulative unified diff
   and structured events. Skip shell/HTTP/AI steps unless the playbook explicitly
   marks them safe to perform in dry-run.
4. **Review gate.** Return diff, step results, unresolved/manual changes,
   verification plan, citations, and warnings. Require explicit apply action.
5. **Apply.** Prefer a clean Git worktree/branch or isolated temporary copy.
   Refuse a dirty tree unless an explicit override flag is set. Re-check
   pre-image hashes, apply within path allowlists, and use atomic writes.
6. **Verify.** Run declared local checks (typecheck/tests/lint/format) with
   timeouts and output capture. Record failures without silently applying more
   transforms.
7. **Report and rollback.** Return changed files, applied/skipped/failed steps,
   verification outcomes, engine versions, artifact digests, and the rollback
   command or saved pre-images.

### Engine-specific safety notes

- **ast-grep:** `run --rewrite` previews a diff; `-U` writes; `scan -U` writes;
  `--interactive` opens an edit session; `scan` exits 1 for error-severity
  matches. Vessel should generally run discovery without `-U`, normalize
  `--json=stream` results, and perform writes only in the staged apply phase
  ([rewrite guide](https://ast-grep.github.io/guide/rewrite-code.html),
  [scan reference](https://ast-grep.github.io/reference/cli/scan.html)).
- **ts-morph:** do not call `project.save()` during preview. Use in-memory files
  or an in-memory project, inspect diagnostics, and serialize only when apply is
  approved (`ts-morph` README; [diagnostics](https://github.com/dsherret/ts-morph/blob/latest/docs/setup/diagnostics.md),
  [manipulation](https://github.com/dsherret/ts-morph/blob/latest/docs/manipulation/index.md)).
- **jscodeshift:** run with `--dry` and `--print`/custom reporting for preview,
  `--fail-on-error` in CI, and isolate worker execution. Its transforms are code,
  so pin and review them ([README](https://github.com/meta/jscodeshift/blob/main/README.md)).
- **Comby:** omit `-in-place` for preview; use `-diff`, `-json-lines`, or
  `-match-only`; `-in-place` is the write flag
  ([CLI source](https://github.com/comby-tools/comby/blob/master/src/main.ml)).
- **Tree-sitter/custom edits:** compute byte/point ranges from the parsed tree,
  validate UTF-8 boundaries, apply non-overlapping edits, and hash pre-images.
- **Codemod CLI:** mirror its dry-run overlay and `--allow-dirty` guard, but keep
  shell/HTTP/AI steps disabled by default; its dry-run skips them unless a step
  sets `dryRun: "perform"`
  ([CLI docs](https://github.com/codemod/codemod/blob/main/docs/community/cli.mdx)).

### Trust boundaries

Release notes and migration guides are untrusted third-party content. Extract
text, links, and snippets; never execute a code block or remote transform just
because a document contains it. Playbook artifacts should carry a trust level
(e.g. `vessel-authored`, `reviewed-third-party`, `untrusted`) and an artifact
digest. Untrusted transforms, shell steps, and AI steps require explicit
operator approval and ideally a sandbox/worker boundary.

## How Blood should orchestrate the engines

Blood 0.0.23 already covers the orchestration primitives. Keep
`packages/codemod` as the deterministic domain layer; isolate external tools in
process adapters owned by CLI/API/worker hosts.

- **Process execution.** `std.sys.Process.run(std.sys.command(program))` captures
  stdout/stderr and exit status; command helpers include `std.sys.arg`,
  `std.sys.in_dir`, and `std.sys.timeout`. `spawn_io` supports streaming/background
  children. The runtime probe confirms captured stdout can be decoded with
  `std.json` (`research/blood-runtime:docs/research/blood-runtime.md`
  §"Process spawning" at `0a0e8c1`;
  `.agents/skills/blood/SKILL.md` std signatures).
- **No shell interpolation for engine calls.** Build an argv vector for
  `ast-grep`, the Bun/Node ts-morph sidecar, `jscodeshift`, or `comby`; pass target
  directory as an argument or `in_dir`, enforce a timeout, and treat non-zero
  engine exits as typed adapter failures unless the engine documents a meaningful
  status (for example ast-grep scan exit 1 on error-severity findings).
- **Structured contracts.** Use `@derive(std.Json)` DTOs and `std.json` for
  adapter requests/responses and persisted plan results. External engine JSON
  should be parsed into a small adapter DTO that tolerates unknown fields across
  engine upgrades; Vessel's own stored contracts can use stricter validation
  (`research/blood-runtime:docs/research/blood-runtime.md` §"JSON parsing and
  serialization").
- **Package dependencies already available in the Blood catalog.** Add only the
  packages needed: `pkg/yaml` for playbook/ast-grep YAML, `pkg/semver` for version
  and range evaluation, `pkg/diff` for unified diffs/patches/merges, `pkg/git` for
  local Git status/history/diffs (or invoke Git via a constrained argv adapter),
  and `pkg/tree_sitter` for future in-process parsing. `pkg/yaml`, `pkg/semver`,
  and `pkg/git` are marked early in the Blood catalog, and `pkg/tree_sitter` has
  grammar/scanner limitations; verify them under the resource gates before
  relying on them in production (`.agents/skills/blood/SKILL.md` "Already
  Exists"; `blood guide packages`).
- **Capability boundaries.** Host apps that spawn engines need the `.Process`
  capability and filesystem `.Fs`; declare dependencies/caps in `package.blood`.
  Keep `packages/codemod` free of hidden process/file effects where possible, or
  expose explicit adapter functions so dry-run can use in-memory overlays and
  tests can substitute fake engines (`blood guide packages`).
- **Bounded concurrency.** Use Blood task primitives in the worker/API host to
  limit engine processes (for example one project per engine invocation, a small
  concurrency pool, and timeouts). The v1 gates target under 100 MB idle RSS,
  sub-second cold start, p95 query under 300 ms, and roughly 1 vCPU / 512 MB for
  100 libraries ([Vessel map #1](https://github.com/xirothedev/vessel/issues/1)).
  Codemod discovery suggestions should query indexed SQLite/FTS data; launch an
  external engine only for an explicit plan/dry-run/apply request.
- **Surface ownership.** Ingest extracts release data; resolver/models build the
  composition and compatibility graph; search retrieves cited evidence; codemod
  matches playbooks and builds plans; CLI/MCP expose read-only suggestions and
  dry-run plans; API/worker handle apply and verification. Do not let docs prose
  silently mutate a workspace.

## Integration recommendation

### Build for v1

1. Add Vessel-native models for `ReleaseEntry`, `ChangeEvent`,
   `CompatibilityConstraint`, `CodemodRuleArtifact`, `MigrationPlaybook`,
   `UpgradePlan`, and `ApplyResult` under `packages/codemod` plus matched storage
   tables/FTS entries.
2. Extract release-note structures deterministically from Changesets, Keep a
   Changelog, Conventional Commits, and explicit migration notes. Attach citations
   and confidence; preserve tri-state breaking flags.
3. Implement a normalized engine port with two production adapters:
   - **ast-grep** for declarative rules, discovery/preflight, and safe fixes.
   - **ts-morph** (trusted Bun/Node sidecar) for type-aware JS/TS transforms and
     diagnostics.
4. Implement the plan -> overlay dry-run -> diff -> explicit apply -> verify
   lifecycle in Blood. Require clean Git unless overridden, pin artifacts by
   digest, and record provenance and rollback data.
5. Match playbooks against target workspace composition and detected API usage;
   return citations, blockers, manual items, and confidence in upgrade answers.

### Defer or make optional

- **jscodeshift adapter:** add when importing existing transforms or registry
  codemods; isolate and allowlist.
- **Comby adapter:** add only if a needed language/rule is substantially simpler
  than ast-grep.
- **Codemod CLI compatibility/import:** support `codemod.yaml`/`workflow.yaml`
  import or opt-in execution after v1 core; map its steps to Vessel adapters.
- **Blood `pkg/tree_sitter` custom engine:** build grammar tables and validate
  scanners before making it a codemod runtime; keep ast-grep's parser coverage
  for v1 speed.

## Open questions for decision #13

- What is the v1 launch language/ecosystem set? ast-grep coverage and ts-morph
  scope should be scoped to the languages Vessel promises to upgrade.
- How are engine binaries distributed and pinned (bundled per platform, fetched,
  or user-installed), and what is the update and license policy?
- What is the trust model for community playbooks and transforms? Are reviewed
  digests/signatures required, or is execution limited to Vessel-authored rules?
- Should MCP expose dry-run plans only, or also apply with human approval? This
  ties into the MCP/code-mode contract in [#7](https://github.com/xirothedev/vessel/issues/7).
- How much release-note extraction should happen at ingest versus query time for
  noisy changelogs, monorepo release notes, and docs-site migration guides?
- Do we need source/API diffing between package tags to detect breaking changes
  not documented in release notes, or is docs-backed extraction sufficient for
  v1?
- Which verification commands can run automatically, and how are timeouts,
  side effects, and sandboxing enforced across CLI/API/worker?
- Should composition start with npm/Bun lockfiles only, or include Python,
  Cargo, Go, and other ecosystems in v1?

## Sources

- Local repository: `GLOSSARY-MAP.md`, `workspace.blood`,
  `packages/codemod/package.blood`, `packages/codemod/lib.blood`,
  `.agents/skills/blood/SKILL.md`; compiler guide via `blood guide packages`.
- Prior research branches:
  - `research/blood-runtime:docs/research/blood-runtime.md` at `0a0e8c1`
  - `research/ingestion:docs/research/ingestion.md` at `9018c3a`
  - `research/storage-retrieval:docs/research/storage-retrieval.md` at `05dec68`
- ast-grep: [rewrite guide](https://ast-grep.github.io/guide/rewrite-code.html),
  [YAML reference](https://ast-grep.github.io/reference/yaml.html),
  [rule config](https://ast-grep.github.io/guide/rule-config.html),
  [CLI scan reference](https://ast-grep.github.io/reference/cli/scan.html),
  [project config](https://ast-grep.github.io/guide/project/project-config.html)
- ts-morph: [README](https://github.com/dsherret/ts-morph#readme),
  [diagnostics](https://github.com/dsherret/ts-morph/blob/latest/docs/setup/diagnostics.md),
  [manipulation](https://github.com/dsherret/ts-morph/blob/latest/docs/manipulation/index.md),
  [emitting](https://github.com/dsherret/ts-morph/blob/latest/docs/emitting.md)
- jscodeshift: [README](https://github.com/meta/jscodeshift/blob/main/README.md)
- Comby: [overview](https://comby.dev/docs/overview),
  [CLI source](https://github.com/comby-tools/comby/blob/master/src/main.ml),
  [configuration source](https://github.com/comby-tools/comby/blob/master/lib/app/configuration/command_configuration.ml),
  [pipeline source](https://github.com/comby-tools/comby/blob/master/lib/app/pipeline/pipeline.ml)
- Tree-sitter: [docs](https://tree-sitter.github.io/tree-sitter/),
  [query syntax](https://tree-sitter.github.io/tree-sitter/using-parsers/queries/1-syntax.html),
  [parse CLI](https://github.com/tree-sitter/tree-sitter/blob/master/docs/src/cli/parse.md),
  [query CLI](https://github.com/tree-sitter/tree-sitter/blob/master/docs/src/cli/query.md),
  [Rust bindings](https://github.com/tree-sitter/tree-sitter/blob/master/lib/binding_rust/README.md)
- Codemod CLI: [CLI docs](https://github.com/codemod/codemod/blob/main/docs/community/cli.mdx),
  [workflow YAML](https://github.com/codemod/codemod/blob/main/docs/community/workflows/yaml.mdx),
  [package quickstart](https://github.com/codemod/codemod/blob/main/docs/community/oss-quickstart.mdx),
  [workflow run source](https://github.com/codemod/codemod/blob/main/crates/cli/src/commands/workflow/run.rs)
- Changesets: [getting started](https://github.com/changesets/changesets/blob/main/docs/guide/getting-started.md),
  [writing changesets](https://github.com/changesets/changesets/blob/main/docs/guide/writing-changesets.md),
  [major warning source](https://github.com/changesets/changesets/blob/main/packages/cli/src/commands/add/index.ts)
- [SemVer 2.0.0](https://semver.org/), [Keep a Changelog 1.1](https://keepachangelog.com/en/1.1.0/),
  [Conventional Commits 1.0](https://www.conventionalcommits.org/en/v1.0.0/),
  [node-semver ranges](https://github.com/npm/node-semver#ranges),
  [npm package.json peerDependencies](https://docs.npmjs.com/cli/v11/configuring-npm/package-json#peerdependencies),
  [GitHub releases API](https://docs.github.com/en/rest/releases/releases)
