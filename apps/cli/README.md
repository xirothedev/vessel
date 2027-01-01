# Vessel CLI runtime

Build `blood build vessel_cli.main -o /absolute/path/vessel` with the workspace toolchain. `vessel help --json` lists commands. All commands are non-interactive and emit JSON except plain help. Exit status: `0` success, `1` internal failure, `2` usage or input, `3` missing library/version/evidence, `4` access denied, `5` conflict, `6` preparing or unavailable.

## Read paths

```sh
vessel library dependents /npm/widget --version 1.0.0 --limit 20 --json
vessel composition resolve --manifest package.json --lockfile package-lock.json --json
vessel composition resolve --stdin --json <package.json
vessel upgrade guide /npm/widget --from 1.0.0 --to 2.0.0 --json
vessel upgrade plan /npm/widget --from 1.0.0 --json
```

- For dependents, pass `paging.nextCursor` unchanged as `--cursor` with the same filters. The CLI does not decode it. Limit: 1–200. Local queries see public and local-owner records. Remote visibility follows the API token scope. Local and HTTP adapters share `vessel_api.read_dependents`; invalid cursors exit 2 and backend failures exit 6, including failures after a valid continuation. The read seam preserves the existing zero usage-call/zero-charge baseline.
- Manifest and lockfile options repeat. Paths in results are relative to one allowed root. Until #46 associates locks by directory, split requests with multiple locks or manifests outside the lock directory; ambiguous input returns `invalid_manifest` (2). Stdin carries one UTF-8 npm manifest. Explicit files must be regular files inside `VESSEL_ALLOWED_ROOTS` (comma-separated absolute paths, default current directory for explicit files). Symlinks are refused. `--workspace` requires an absolute directory in explicit roots and is disabled for hosted profiles. Files stay on the client. Limits: 64 files, 262144 bytes per file and 100000 estimated tokens. Parsing uses the resolver's npm/Bun/Yarn/pnpm subset. Lockfile-only requests derive dependency names from the lockfile.
- A terminal slash on an allowed root or workspace directory does not change authorization or provenance. Only terminal separators are removed; this does not resolve symlinks or widen a sibling-prefix boundary. Composition reads do not write input files.
- Exact locked versions can link active local snapshots. The verdict is unknown without indexed constraints. Persisted recipes and constraints await integration with the shared indexed package. Remote composition stays offline.
- Guides and deterministic previews use `packages/indexed` for ordered semantic version ranges, active starting and target snapshots, cited changes and explicit evidence gaps. Guides expose `changeEvents`; previews expose `guide:null`, the selected `toVersion` and `applyAvailable:false`. Omitted targets select the latest active supported version. Partial snapshots and absent change evidence produce warnings rather than invented compatibility claims. Remote plans use `POST /api/upgrade/plan-preview`. These commands do not use model credentials, call a model, write an artifact, change source code or execute migration instructions. A persisted user-side BYOK plan remains a separate pending client workflow (ADR-0007).

## Operator boundary

Use local commands only as the single owner of a private installation. OS access to the database and environment is the operator permission boundary. The CLI reuses API config defaults and validation with process environment overrides. It skips project dotenv files. The default SQLite path is `vessel.db`; set `VESSEL_DB_PATH` explicitly for automation.

```sh
vessel init
vessel doctor
vessel backup --file /private/backups/before.db
vessel migrate
vessel restore --file /private/backups/before.db --quiesced --confirm --reason maintenance
vessel job list
vessel job status --id 1
vessel queue estimate
vessel queue pause --reason maintenance
vessel queue drain --reason maintenance
vessel queue resume --reason maintenance
vessel job cancel --id 1 --reason maintenance
vessel job retry --id 2 --reason maintenance
vessel job bulk-cancel --state queued --library-id 1 --reason maintenance
vessel diagnostics audit
vessel diagnostics status
vessel runtime status
```

- **Restore replaces data.** Drain the queue, wait for running jobs to finish, stop API, worker, MCP and other writers, check that connections are closed, and keep a separate recovery copy. Inspect the backup's scope and migration version first. `--quiesced` is your attestation that services are offline; the CLI also checks local-owner running jobs on existing databases. It cannot detect every external writer. `--confirm` authorizes replacement. Both switches and a nonempty `--reason` are mandatory even with JSON/non-interactive output. Missing or malformed confirmation exits 2 before database dispatch. A running job exits 5; an unreadable job list exits 6. For a damaged database use an isolated recovery target.
- Use private trusted backup directories. Keep the archive, `.sha256` and PostgreSQL `.meta` together. Checksums detect corruption; authenticate the source separately. PostgreSQL checksums now bind the configured schema; take a new backup before upgrading from the earlier unbound format. Store verifies integrity and schema history, migrates forward, rebuilds derived data and checks health. Success reports the archive `version` and number of migrations `applied`. Keep services stopped after any failure: a migration, readiness or audit error can occur after replacement. Run `doctor`, inspect the restored version, queue, audit and application data, then restart services and check readiness before resuming. SQLite creates `.pre-migrate-vN.bak` beside the database. Archive it before another migration. For PostgreSQL supply a fresh `migrate --file` destination. Protect backups like the live database.
- **Dedicated PostgreSQL database only:** set `VESSEL_DB_BACKEND=pg`, `VESSEL_PG_APP_ROLE`, `VESSEL_PG_URL` (restricted app), `VESSEL_PG_MIGRATE_URL` (owner) and explicitly `VESSEL_PG_SCHEMA=''` for whole-database dump/restore. Install compatible `pg_dump` and `pg_restore`. The current Store uses `pg_restore --clean --single-transaction`. Extension dependencies can prevent dropping `public` in a schema-only restore. A DBA must resolve that dependency or arrange isolated recovery; the CLI never retries with broader scope. Never select full scope on a shared database.
- Use a short, non-sensitive, single-line reason (up to 512 bytes) for restore, cancellation, retry and queue changes. Store owns transactional admission, transitions and their audit records. The CLI does not add duplicate job or queue events, and repeated no-ops create no event. Cancellation reports actual `cancelled`, `requested` and `outcome` counts. Retry creates a new linked ID and enforces the configured queue capacity; paused/draining admission exits 5 with `retryAfterSeconds:30`, while a full queue exits 6. Bulk cancellation requires `--state queued|running` and supports optional library/source-kind filters. Job IDs are positive signed-64-bit decimal values. Diagnostics expose limited event metadata, not raw reasons or payloads. Restore remains an external operation with a separate post-restore audit and explicit quiescence/confirmation gates.
- `queue estimate` combines live counts and a read-only crawl projection from the ingest package. `--profile quick|default|deep`, `--pages N` and optional public `--docs-site URL` select the source, page budget, depth, caps and estimated credits. It does no discovery or submission. Multi-source planning, account pricing, shared bulk filters and audited hard-cap/runtime overrides await shared contracts. Doctor checks local config, database, migrations, writability and queue. `sidecars.checked=false` means the local adapter cannot probe sidecar health. Remote diagnostics require both `diagnostics.ok` and `schema.migrated` even on HTTP 200.
- Shared deployments use `VESSEL_API_URL` (HTTPS origin; loopback HTTP for development) and `VESSEL_API_TOKEN` through the environment. Hosted direct Store access is denied. Helpers use bearer authorization without redirects. Database lifecycle operations require local access. This CLI helper still refuses shared job cancellation/retry/bulk mutation; use the permissioned API or the local operator on a private deployment. Shared queue changes forward the reason and return an audit-readback warning because the helper does not verify the resulting audit event.

## Installation and setup

Obtain the installer and release public PEM key through trusted distribution. Configure `VESSEL_RELEASE_KEY` (default `~/.config/vessel/release.pem`), optionally `VESSEL_VERSION=vX.Y.Z`, `VESSEL_INSTALL_DIR` (default `~/.local/bin`) and `VESSEL_RELEASE_BASE` (default GitHub releases). Keep these settings for updates. Use an absolute private installation directory. Bootstrap appends a quoted PATH entry to `.profile` or `.zprofile` when needed and invokes setup. Open a new login shell.

```sh
bash scripts/bootstrap-cli.sh --dry-run
bash scripts/bootstrap-cli.sh --agents codex,cursor
vessel setup --json
vessel setup --agent codex --mode hosted --json
vessel update --json
```

The setup examples are alternatives. For local stdio launch the agent with `VESSEL_MCP_API_KEY` in its inherited environment. Codex explicitly forwards the variable name. Hosted mode needs `VESSEL_PUBLIC_ORIGIN` set to the HTTPS origin. Before any adapter command, config write or backup, setup rejects credentials, malformed or out-of-range ports, query/fragment delimiters, non-root paths and non-HTTPS origins. A terminal slash, scheme/host case and explicit port 443 are accepted and normalized. Complete OAuth discovery and consent in the agent for `/mcp`. Setup never provisions a token.

| Agent             | User configuration                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------ |
| `claude-code`     | `~/.claude.json`                                                                           |
| `codex`           | `~/.codex/config.toml`                                                                     |
| `opencode`        | `~/.config/opencode/opencode.json` (V2 `mcp.servers`)                                      |
| `cursor`          | `~/.cursor/mcp.json`                                                                       |
| `vscode-copilot`  | `~/.config/Code/User/mcp.json` (macOS: `~/Library/Application Support/Code/User/mcp.json`) |
| `antigravity-cli` | `~/.gemini/config/mcp_config.json`                                                         |

Close agents while configuring. Without a selection, setup reports installed commands and existing config files and writes nothing. Select `--agent NAME` or `--agents NAME,...` explicitly. Local setup checks the MCP executable before writes. Adapter version 2 prefers documented `claude mcp add-json --scope user`, `opencode mcp add --global` and `agy mcp add` commands when present. It runs them in an empty temporary HOME and working directory, without caller credentials, and requires the generated server entry to match the reviewed config exactly before merging. A failed, incompatible or timed-out command fails closed before touching selected configs. Missing agent commands use the file adapter; setup never installs an agent.

The public command references are [Claude Code](https://code.claude.com/docs/en/mcp), [OpenCode V2](https://opencode.ai/docs/mcp-servers) and [Antigravity CLI](https://antigravity.google/docs/mcp). Tests use synthetic commands, not live compatibility checks. Codex, Cursor and VS Code/Copilot retain file adapters. Native preference for those targets remains gated on a reviewed isolated command/output contract that preserves environment-variable-name forwarding and does not start an editor, sign in or change a live profile. The [Codex config](https://developers.openai.com/codex/mcp) supports `env_vars`; setup does not pass credential values to `mcp add --env`.

Setup checks all selected files first, refuses conflicts and malformed or unsupported JSONC, keeps private `.vessel-backup-*` siblings, then replaces changed files atomically. Failed writes trigger rollback. Existing unrelated config may contain sensitive values: protect backups. A matching entry is unchanged; reconcile conflicts manually before switching modes.

## Signed release contract

The installer requires Bash, curl, OpenSSL and standard Unix tools. Release assets:

- `vessel-{linux|darwin}-{amd64|arm64}` and `vessel-mcp-{linux|darwin}-{amd64|arm64}`
- `vessel-setup.py`, `vessel-remote.py`, `vessel-client.py` and `vessel-update` (the bootstrap script)
- `SHA256SUMS.txt` starting with `# vX.Y.Z` and one lowercase SHA-256 digest and filename per line, separated by two spaces; `SHA256SUMS.txt.sig` is its detached OpenSSL SHA-256 signature.

`--dry-run` downloads and verifies all selected assets without installing. Tests use an absolute `file://` release directory and ephemeral signing key. A live release and independently trusted public key are prerequisites for distribution. Pin versions when replay of older signed releases is unacceptable. The updater stages replacements and rolls back failed renames. After an interrupted update inspect `.vessel-update` before retrying.

The signed installation includes `vessel-client.py` alongside the two native binaries, setup and remote helpers and updater. Launch `vessel` and `vessel-mcp` through the installed wrappers. They retain a shared lock for the process lifetime, and the updater needs exclusive access to replace artifacts. An explicit update fails if another client is active; a detached check waits for idle. Concurrent checks coalesce. The next command uses the replacement. Running `.native` directly bypasses coordination. The lock covers this installation's clients; server jobs and server deployment remain separate (#36).

Signed installations check by default on launch. Every background check verifies the manifest signature and installed asset digests. If all six signed assets and both generated launchers match, it skips asset downloads and replacement, including across launches. Changed or damaged content still takes the idle lock and uses staged activation/repair. Explicit `vessel update` continues to verify and reinstall. Set `VESSEL_AUTO_UPDATE=0` or use `~/.config/vessel/client.json`, for example `{"autoUpdate":false,"version":"v1.2.3","channel":"stable"}`. `VESSEL_VERSION` and `VESSEL_CHANNEL` override config. The default is `latest` on `stable`; `preview` selects the preview release location, and an explicit version selects that release. A custom `VESSEL_RELEASE_BASE` overrides the download location. The installer verifies the signed version against the pin. Raw development builds never start background checks. Production assets, channel publication and signing infrastructure belong to #36.

## Verification

```sh
python3 scripts/test-cli.py /absolute/vessel /absolute/vessel-api
scripts/test-cli-pg.sh /absolute/vessel
scripts/test-cli-install.sh /absolute/vessel
```

These use temporary SQLite and HOME fixtures, a loopback API, disposable Docker Postgres and signed local artifacts. Path tests compare input bytes, directory entries and inode identity after successful and refused reads. Installer tests cover restored bytes, pending locks, unchanged inodes, release activation and damaged-content repair. Agent commands are synthetic; live sign-in and release publication are outside these tests. Cursor, backend-failure and guide/preview HTTP parity assertions are always enabled against the integrated parent.
