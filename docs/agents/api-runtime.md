# Operating the Stage 3A API

## Requests and scope

The API authenticates the caller, selects the tenant scope, validates workspace input and records usage. `packages/indexed` reads through `store.Store` and returns version 1 `VesselAnswer` JSON. See the [indexed glossary](../../packages/indexed/GLOSSARY.md) for selection rules.

- Composition accepts requested packages, bounded inline inputs or an authorized local workspace. If no requested snapshot is indexed, inspect `status: not_found` and `warnings` in the answer. Partial evidence can leave the verdict unknown.
- Guide and preview use canonical library IDs. A missing version or snapshot requires indexing or selecting another version. Preview ignores caller-supplied findings and citations. Changes and releases each have a 500-row read budget per library, requirements per version and recipe steps per visible catalog have the same limit. Overflow fails explicitly. Narrowing the guide page does not reduce those catalog reads.
- Release/change text and recipe-step bodies use a bounded SQL sentinel read and an 8192-byte, UTF-8-safe output limit. A clipped note has unknown breaking status and a citation warning, not a classification based on the prefix. Composition warns on clipped steps and keeps compatibility unknown. Search accepts at most four libraries and 4096 query bytes.
- Catalog and job pages accept limits from 1 to 200. Continue with the returned cursor and the same filters. Job lists use descending job IDs. Search also binds the cursor to active snapshots.
- Catalog, search and dependents resolve indexed aliases and preserve ambiguity, actual served versions and partial-snapshot reasons on every page. An unavailable snapshot has `servedVersion: null`, `versionMatch: none`, indexing next steps and retry guidance. A missing exact version includes available-version context. Dependents expose the dependent source `version` separately from the target `resolvedVersion`; changing the version invalidates a continuation cursor. Backend failure with a valid cursor is still a service failure.
- `include=docs` selects documentation; search `pathGlob` selects paths. Catalog language and search language prefer matching content without hiding other languages. Composition lockfiles match directory and ecosystem; ambiguous associations fail instead of picking the last file. Unlocked ranges can select documentation but do not become installed versions.
- For multiple API processes set `VESSEL_API_REPLICAS` and supply the same high-entropy `VESSEL_CURSOR_KEY` (32 to 256 bytes) through the deployment secret manager. Rotation invalidates outstanding cursors. A single process without a configured key generates a temporary key at startup.

## Policy and credentials

Use partial PUTs for admin settings or credential config. A supplied tool configuration replaces that configuration; omitted lists default to empty and `allExperimental` defaults to false. Consent shows `default_tools` and `permitted_tools` separately. Explicit choices remain subject to tenant policy. Individual source tools do not implicitly enable `diff-code`.

`source-code`/`code-tools` enables exactly grep, glob, read and find-symbol. Explicit diff expands those prerequisites before tenant caps; denying any prerequisite also denies diff. A later normalization cannot re-enable denied tools. OAuth grants cannot widen beyond their consented tool ceiling.

Registration discovery reflects instance policy in local mode and public deployment configuration in hosted mode. DCR registrations expire after 31 days of inactivity; code exchange and refresh rotation renew the deadline. Credential `updatedAt` comes from the latest scoped configuration audit event, falling back to `createdAt` for older rows. Audit and configuration writes commit together.

## Queue and worker limits

`VESSEL_QUEUE_CAPACITY` defaults to 1000. A duplicate live job can still coalesce at capacity while the queue is running. Pause and drain atomically reject both submission and operator retry, including duplicates, with `queue_paused` or `queue_draining`. Honor `Retry-After` and `error.details.retryAfterSeconds` (five seconds) on these and `queue_full`. Controls require an explicit reason. Store owns transactional audits; repeated no-ops record no success audit. Failed/partial retries create a new linked ID and fresh attempt budget without altering the original. Bulk cancellation returns `affected`, `queuedCancelled` and `runningRequested`; `cancelled` means only queued jobs cancelled immediately. Supply an enabled `sourceId` or a supported kind and locator. Registry jobs need an exact release. Local directories require `VESSEL_ALLOWED_ROOTS` and are unavailable in hosted mode.

The stored descriptor has numeric `schemaVersion: 1`, numeric `sourceId` (zero for an unconfigured locator) and a request `metadata` object (default `{}`, at most 32 keys and 8192 bytes). Page and depth hints must fit the profile. Job columns preserve the source kind, locator, library binding, profile and version. The request profile overrides the source profile, then defaults to `default`. Git refs are preserved; other semantic versions are normalized. An omitted version defaults to `0.0.0`. The worker rejects malformed or legacy descriptors with `invalid_source_job` and a missing adapter with `source_adapter_required`. Both outcomes stop automatic retries. Fixture content requires a separate job kind excluded from API submission.

The fixture runs the real worker tick against a selected Store. Production worker startup still uses SQLite, a synthetic clock, startup queue mutations and fixed temporary roots. Remote acquisition needs a worker adapter. The worker rejects remote API metadata as document input. Do not infer deployment readiness from a fixture run.

## Local verification

Use a private temporary directory under an authorized worker test root and a Python environment with `jsonschema==4.26.0`. Build from the repository root:

```sh
blood build vessel_worker.fixture.main -o "$TMPDIR/tick"
blood build vessel_api.main -o "$TMPDIR/api"
VESSEL_TEST_WORKER="$TMPDIR/tick" VESSEL_BENCH=1 python3 scripts/test-api.py "$TMPDIR/api"
```

For PostgreSQL, provision a fresh disposable database. Supply `VESSEL_TEST_PG_URL` for the migration owner, `VESSEL_TEST_PG_APP_URL` and `VESSEL_TEST_PG_APP_ROLE` for a separate non-owner, non-superuser role without RLS bypass. The suite changes tables to test failure paths. Never use a shared database. Keep credentials out of files and logs. The optional benchmark measures API startup through the first health check, process RSS and 30 loopback searches. It does not test the full ADR-0008 deployment profile.
