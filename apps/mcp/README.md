# MCP runtime

`apps/mcp` starts the stdio entry point in `vessel-api`. The API mounts the same handlers on `POST /mcp`. Both use `mcp_catalog` for discovery and validation. Both read the scoped Store. Stdio needs a migrated Store and `VESSEL_MCP_API_KEY` in the process environment. Keep secrets out of arguments and configuration files.

## Protocol

Send one JSON-RPC message per line or HTTP POST, at most 4 MiB. For HTTP use `application/json` and a bearer MCP credential or OAuth access token. A valid notification returns 202 without a body. No SSE stream or session ID is issued. Legacy HTTP requests use `MCP-Protocol-Version` after negotiation. Stdio retains the negotiated session. Modern requests put the protocol version and client capabilities in `_meta`. HTTP resolves credentials on each POST. Stdio pins exposure at startup and checks credential validity again before dispatching tool calls.

Use `tools/list` for effective schemas. The core pair provides text first. Native tools publish an output schema and return structured data and Markdown. A disabled tool returns `result.isError: true` with `structuredContent.error.code: "tool_disabled"` and `nextSteps`. For `preparing`, wait `retryAfterSeconds`. For `version_not_found`, inspect `availableVersions`. For `ambiguous_library`, choose a candidate. These are normal results with zero method units; a successful code-mode execution still has its base unit. MCP never starts indexing.

In code mode `docs` and `search` describe enabled methods and examples. Pass a **single zero-argument async arrow** to `execute` as `code`:

```js
async () => {
  const answer = await vessel.search({ query: "orchidchronicle" });
  return { schema: answer.schemaId, count: answer.docs.snippets.length };
};
```

`async () => 42` returns 42. `async () => {}` returns null. A bare function body is invalid. Each method accepts a JSON object. A failed method ends the execution. Workspace inputs are unavailable in code mode. Direct composition, search and plan preview can read supported manifests under configured local or self-host roots. Hosted requests cannot read workspace files. Search and preview return workspace composition facts separately. No tool writes a workspace or plan.

## Isolated execution

Run `bun install --frozen-lockfile`. Set absolute paths `VESSEL_MCP_BUN` (Bun executable) and `VESSEL_MCP_SANDBOX` (`packages/mcp-sandbox/runner.ts`) in the API or stdio process. Use a trusted, read-only deployment of the script and dependencies. Missing paths fail closed. Each execution starts a process with an empty environment, socket stdin/stdout and discarded stderr. Acorn parses the input. Only QuickJS WASM evaluates the arrow. The guest has no module loader, environment, network, filesystem, process or shell API. The Blood parent owns Store handles and validates every method and argument.

Version 1 caps direct structured results at 262144 bytes and code method and execution results at 65536 bytes, including credit fields on each method before sending it to the guest and on the final execution result. JSON-RPC framing and the text fallback are outside these budgets.

### Usage units, not hosted billing

The measured provisional schedule is one usage unit per successful billable read plus one per successful execution. Resolution, discovery and actionable non-error states are free. Legacy wire/storage names such as `credits.used` and `/api/usage.usage.creditsUsed` are local counters in this branch, not a monetary charge or an entitlement balance. This includes local deployments: positive units do not debit a local account. `credits.remaining` is `null` because no balance is available. Hosted grants, debits, balance enforcement and billing remain #31 work under ADR-0002; this branch does not implement them.

The parent records one aggregate execute ledger row only after all methods and the final result pass validation and response caps. Each method result contains its own provisional `credits.used` and nullable `remaining`; the execution response lists the base and each method. These method fields are estimates inside the transaction, not committed debits. A thrown error, disabled call, failed method or exceeded limit discards all batch units, including earlier successful reads. No partial usage row is recorded. The Store currently retains the aggregate, not a durable per-method breakdown.

The guest heap is 64 MiB. Bun and WASM have separate overhead. The child has a 1 s process CPU cap, a 2 s wall deadline and 64 bridge calls. Parent checks use a monotonic deadline and thread CPU before socket waits, reads and the usage write. Linux also samples child CPU. Synchronous Store work cannot be interrupted. A late read fails at the next check. Usage writes, response serialization and transport flush can still finish after the deadline. The deadline starts at sidecar setup, after authentication and input validation.

## Reproduce

Use private `BLOOD_DB`, `TMPDIR` and `OUT` directories. Run from the repository root on Linux:

```sh
blood --frozen build vessel_api.main -o "$OUT/api"
blood --frozen build vessel_mcp.main -o "$OUT/mcp"
blood --frozen build vessel_mcp.fixture.main -o "$OUT/seed"
python3 scripts/test-mcp.py "$OUT/api" "$OUT/mcp" "$OUT/seed"
python3 scripts/test-mcp-corrections.py "$OUT/api" "$OUT/mcp" "$OUT/seed" "$TMPDIR/mcp-records.json"
bun packages/mcp-sandbox/test-mcp-corrections.ts < "$TMPDIR/mcp-records.json"
python3 scripts/test-mcp-budgets.py
python3 scripts/test-api.py "$OUT/api"
bun test packages/mcp-sandbox packages/contracts/test
```

The transport test seeds disposable SQLite, validates published schemas against real responses and prints seven loopback timings per mode. The bridge test uses a compiler and `/usr/bin/time` for parent deadline tests and seven cold sidecar samples. Cold peak RSS includes Bun, parser and WASM overhead. The seed executable is separate from both servers.

The correction suite repeats multi-library ranking, explicit/suffix conflicts, empty/ambiguous inputs, anchored continuation, per-side diff citations, declaration targets, source filters, full-content source tails and method accounting through HTTP and stdio in both modes. Its validator checks actual advertised output schemas for successful, actionable and error answers and separately validates the shared `VesselAnswer` contract.

## Transport details

- Search currently accepts only `include:["docs"]`, its advertised default. Composition accepts only `include:["composition"]`. Search aggregation of composition/upgrades needs the shared engine; unsupported choices fail rather than return absent sections as matching evidence.
- Multi-library metadata follows the first ranked library, not the final input. Markdown qualifies each snippet with the library/version from its citation. With no ranked hit, a multi-library response selects no library or available-version list. Explicit-version overrides retain warnings for each resolved conflicting suffix. The inherited search filter supports one version across a multi-library request; differing effective suffix versions must be queried separately rather than silently conflated.
- An anchored `read-code` continuation repeats the same `file_path` and limit with the advertised numeric offset. For `src/a.ts#L2-L3`, limit 1, offset 3 reads only line 3 and completes the range. Offsets outside the anchor remain invalid; unanchored offset 0 still means line 1. Diff citations retain each side's own match mode: an explicit base is `exact`, while an omitted target is `latest`.

## Draft integration limits

- Composition, guide and preview use the shared indexed engine. Guides page ten evidence entries at a time and preserve the engine’s 8 KiB per-evidence cap with explicit truncation warnings. A truncated evidence field does not imply that another page can reconstruct it; guide pages advance only over remaining entries. Preview and guide metadata identify the selected target version, not the starting version. Source-pack/diff policy and answer/error enums come from the integrated parent contracts.
- Source reads use immutable library snapshots and full bodies, not documentation excerpts. The adapter fetches batches of 16 documents and refuses more than 200 documents or 4 MiB per snapshot. Path/type/glob filtering still runs after that read budget, so filters do not make an oversized snapshot eligible. Store does not yet expose the standalone-repo lookup and Git commit-age/default-branch metadata needed for a staleness verdict; `docsUpdatedAt` is the snapshot timestamp. The current adapter groups textual uses by enclosing symbol and labels them unresolved rather than claiming binding proof. Selecting a declaration cannot prove a binding. `find-symbol.at` and candidate `target` values disambiguate declarations; multiple possible definitions still need a choice. Multiline grep searches the full stored file and returns cited numbered lines; `-o` fragments remain line-local.
- The self-host resource gates require a separate constrained deployment measurement. Local loopback samples do not certify hosted capacity or subscription enforcement.

### Shared-file coordination

The parent owns authorization, source-pack/diff policy, scoped catalog/dependents, indexed evidence, shared cursor state and the answer contracts. MCP adapters reuse those contracts rather than changing their permission or plan-only boundaries. This repair also separates shared search reads from HTTP accounting and separates full source bodies from bounded documentation excerpts in both storage adapters. API/CLI ingestion and operator behavior remain outside MCP. Standalone repo lookup, binding-resolved source queries, commit-age staleness and pushed-down source filters remain follow-up work. Missing evidence is never a matching document or compatibility claim.
