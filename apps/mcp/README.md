# MCP runtime

`apps/mcp` starts the stdio entry point in `vessel-api`. The API mounts the same handlers on `POST /mcp`. Both use `mcp_catalog` for discovery and validation. Both read the scoped Store. Stdio needs a migrated Store and `VESSEL_MCP_API_KEY` in the process environment. Keep secrets out of arguments and configuration files.

## Protocol

Send one JSON-RPC message per line or HTTP POST, at most 4 MiB. For HTTP use `application/json` and a bearer MCP credential or OAuth access token. A valid notification returns 202 without a body. No SSE stream or session ID is issued. Legacy HTTP requests use `MCP-Protocol-Version` after negotiation. Stdio retains the negotiated session. Modern requests put the protocol version and client capabilities in `_meta`. HTTP resolves credentials on each POST. Stdio pins exposure at startup and checks credential validity again before dispatching tool calls.

Use `tools/list` for effective schemas. The core pair provides text first. Native tools publish an output schema and return structured data and Markdown. A disabled tool returns `result.isError: true` with `structuredContent.error.code: "tool_disabled"` and `nextSteps`. For `preparing`, wait `retryAfterSeconds`. For `version_not_found`, inspect `availableVersions`. For `ambiguous_library`, choose a candidate. These are normal results with zero usage. MCP never starts indexing.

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

Version 1 caps direct structured results at 262144 bytes and code method and execution results at 65536 bytes, including final credit fields. JSON-RPC framing and the text fallback are outside these budgets. The provisional schedule is one credit per successful billable read plus one per successful execution. Resolution and discovery are free. The parent records a single execute ledger row after validating the result. The response lists the base and each method. A thrown error, disabled call, failed method or exceeded limit discards the batch charge.

The guest heap is 64 MiB. Bun and WASM have separate overhead. The child has a 1 s process CPU cap, a 2 s wall deadline and 64 bridge calls. Parent checks use a monotonic deadline and thread CPU before socket waits, reads and the usage write. Linux also samples child CPU. Synchronous Store work cannot be interrupted. A late read fails at the next check. Usage writes, response serialization and transport flush can still finish after the deadline. The deadline starts at sidecar setup, after authentication and input validation.

## Reproduce

Use private `BLOOD_DB`, `TMPDIR` and `OUT` directories. Run from the repository root on Linux:

```sh
blood --frozen build vessel_api.main -o "$OUT/api"
blood --frozen build vessel_mcp.main -o "$OUT/mcp"
blood --frozen build vessel_mcp.fixture.main -o "$OUT/seed"
python3 scripts/test-mcp.py "$OUT/api" "$OUT/mcp" "$OUT/seed"
python3 scripts/test-mcp-budgets.py
python3 scripts/test-api.py "$OUT/api"
bun test packages/mcp-sandbox packages/contracts/test
```

The transport test seeds disposable SQLite, validates published schemas against real responses and prints seven loopback timings per mode. The bridge test uses a compiler and `/usr/bin/time` for parent deadline tests and seven cold sidecar samples. Cold peak RSS includes Bun, parser and WASM overhead. The seed executable is separate from both servers.

## Draft integration limits

- This base still needs the parent’s corrected source-pack and diff opt-in policy, shared answer schemas, indexed constraints and recipes, and preview integration. The adapter pages guide evidence locally. It reads the full guide before slicing. A single oversized non-evidence field can still exceed the budget.
- Source reads use immutable library snapshots. The scoped Store cannot find standalone Git snapshots by repo, or give the Git commit date and default-branch flag needed for a staleness verdict. `docsUpdatedAt` is the timestamp of the stored snapshot. The Store also lacks filtered reads and reference edges. The adapter filters after fetching documents, groups textual uses by enclosing symbol and labels them unresolved. Selecting a declaration cannot prove a binding. Use `find-symbol.at` to select a declaration. A use site with multiple possible definitions still needs disambiguation. Unsupported inputs such as multiline grep are rejected.
- The self-host resource gates require a separate constrained deployment measurement. Local loopback samples do not certify hosted capacity or subscription enforcement.
