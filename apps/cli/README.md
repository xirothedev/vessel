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

- For dependents, pass `paging.nextCursor` as `--cursor` with the same filters. Limit: 1–200. Local queries see public and local-owner records. Remote visibility follows the API token scope.
- Manifest and lockfile options repeat. Stdin carries one UTF-8 npm manifest. Explicit files must be regular files inside `VESSEL_ALLOWED_ROOTS` (comma-separated absolute paths, default current directory for explicit files). Symlinks are refused. `--workspace` requires an absolute directory in explicit roots and is disabled for hosted profiles. Files stay on the client. Limits: 64 files, 262144 bytes per file and 100000 estimated tokens. Parsing uses the resolver's npm/Bun/Yarn/pnpm subset. Lockfile-only requests derive dependency names from the lockfile.
- Exact locked versions can link active local snapshots. The verdict is unknown without indexed constraints. Persisted recipes and constraints await integration with the shared indexed package. Remote composition stays offline.
- Guides read stored changes; plan previews use cited changes within the requested range. No model credentials, model calls, artifact writes, source changes or execution of migration instructions. The user-side BYOK artifact workflow is separate.

## Operator boundary

Use local commands only as the single owner of a private installation. OS access to the database and environment is the operator permission boundary. The CLI reuses API config defaults and validation with process environment overrides. It skips project dotenv files. The default SQLite path is `vessel.db`; set `VESSEL_DB_PATH` explicitly for automation.

```sh
vessel init
vessel doctor
vessel backup --file /private/backups/before.db
vessel migrate
vessel restore --file /private/backups/before.db
vessel job list
vessel job status --id 1
vessel queue estimate
vessel queue pause
vessel queue drain
vessel queue resume
vessel job cancel --id 1
vessel job retry --id 2
vessel diagnostics audit
vessel diagnostics status
vessel runtime status
```

- Stop services before migration and restore. Use private, trusted backup directories. Keep the archive, `.sha256` and Postgres `.meta` together. Checksums detect corruption; they do not authenticate backups. Both Store adapters validate migration history. SQLite makes a `.pre-migrate-vN.bak` next to the database. For Postgres supply a fresh `migrate --file` destination when upgrading. Backups contain private application data and hashed credentials. Protect them like the live database.
- For a dedicated Postgres database set `VESSEL_DB_BACKEND=pg`, `VESSEL_PG_APP_ROLE`, `VESSEL_PG_URL` (restricted app), `VESSEL_PG_MIGRATE_URL` (owner) and explicitly **`VESSEL_PG_SCHEMA=''`** for whole-database dump/restore. Install compatible `pg_dump` and `pg_restore`. The Stage 3A default `public` schema-only dump can fail to restore where extensions depend on that schema. Never use the whole-database setting on a shared database.
- Queue estimates count queued and running jobs. Retry requires a failed job. Audit records follow queue changes, cancel and retry. If auditing fails, check state before retrying. Doctor covers config, database, migrations, writability and queue. Sidecars, cost estimates and hard-cap/deep-profile overrides have no CLI implementation here.
- For shared deployments set `VESSEL_API_URL` to an HTTPS origin (loopback HTTP for development) and provide `VESSEL_API_TOKEN` via the environment. Hosted direct Store operations are denied. Remote reads and supported controls call the API with bearer authorization and no redirects. Database lifecycle operations require local access. Client helpers require Python 3.11+.

## Installation and setup

Obtain the installer and release public PEM key through trusted distribution. Configure `VESSEL_RELEASE_KEY` (default `~/.config/vessel/release.pem`), optionally `VESSEL_VERSION=vX.Y.Z`, `VESSEL_INSTALL_DIR` (default `~/.local/bin`) and `VESSEL_RELEASE_BASE` (default GitHub releases). Keep these settings for updates. Use an absolute private installation directory. Add it to `PATH`.

```sh
bash scripts/bootstrap-cli.sh --dry-run
bash scripts/bootstrap-cli.sh
vessel setup --json
vessel setup --agent codex --mode hosted --json
vessel update --json
```

The setup examples are alternatives. For local stdio launch the agent with `VESSEL_MCP_API_KEY` in its inherited environment. Codex explicitly forwards the variable name. Hosted mode needs `VESSEL_PUBLIC_ORIGIN` set to the HTTPS origin. Complete OAuth discovery and consent in the agent for `/mcp`. Setup never provisions a token.

| Agent             | User configuration                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------ |
| `claude-code`     | `~/.claude.json`                                                                           |
| `codex`           | `~/.codex/config.toml`                                                                     |
| `opencode`        | `~/.config/opencode/opencode.json` (V2 `mcp.servers`)                                      |
| `cursor`          | `~/.cursor/mcp.json`                                                                       |
| `vscode-copilot`  | `~/.config/Code/User/mcp.json` (macOS: `~/Library/Application Support/Code/User/mcp.json`) |
| `antigravity-cli` | `~/.gemini/config/mcp_config.json`                                                         |

Close agents while configuring. With no agent flag all six configurations are selected. Setup checks all selected files first, refuses conflicts and malformed or unsupported JSONC, keeps private `.vessel-backup-*` siblings, then replaces changed files atomically. Failed writes trigger rollback. Existing unrelated config may contain sensitive values: protect backups. A matching entry is unchanged; reconcile conflicts manually before switching modes.

## Signed release contract

The installer requires Bash, curl, OpenSSL and standard Unix tools. Release assets:

- `vessel-{linux|darwin}-{amd64|arm64}` and `vessel-mcp-{linux|darwin}-{amd64|arm64}`
- `vessel-setup.py`, `vessel-remote.py` and `vessel-update` (the bootstrap script)
- `SHA256SUMS.txt` starting with `# vX.Y.Z` and one lowercase SHA-256 digest and filename per line, separated by two spaces; `SHA256SUMS.txt.sig` is its detached OpenSSL SHA-256 signature.

`--dry-run` downloads and verifies all selected assets without installing. Tests use an absolute `file://` release directory and ephemeral signing key. A live release and independently trusted public key are prerequisites for distribution. Pin versions when replay of older signed releases is unacceptable. The updater stages replacements and rolls back failed renames. After an interrupted update inspect `.vessel-update` before retrying.

Set `VESSEL_AUTO_UPDATE=1` to start a detached signed update after successful CLI commands. It replaces files for subsequent invocations. This opt-in behavior differs from the default-on ADR-0008 target. There is no daemon, server upgrade or global idle check. Use manual update for an explicit result.

## Verification

```sh
python3 scripts/test-cli.py /absolute/vessel /absolute/vessel-api
scripts/test-cli-pg.sh /absolute/vessel
scripts/test-cli-install.sh /absolute/vessel
```

These use temporary SQLite and HOME fixtures, a loopback API, disposable Docker Postgres and signed local artifacts. The installer fixture uses a non-serving MCP executable to verify packaging only. Agent binaries and live sign-in are outside these tests.
