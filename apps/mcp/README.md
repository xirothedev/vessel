# MCP runtime

`apps/mcp` starts the stdio entry point in the `vessel-api` Blood package. The API process mounts the same runtime on `POST /mcp`. Both transports use the `mcp_catalog` schema table, `mcp_dispatch` reads, `mcp_source` snapshot adapter and `mcp_sandbox` bridge. The entry point does not start an HTTP listener or run migrations. Use a migrated Store. Supply `VESSEL_MCP_API_KEY` through the environment of the local process. Keep secrets out of MCP client arguments and files.

## Protocol

Send one JSON-RPC message per line or HTTP POST, at most 4 MiB. Use `application/json` and a bearer MCP credential or OAuth access token for HTTP. A valid notification returns 202 without a body. No SSE stream or session ID is issued. Legacy requests use `MCP-Protocol-Version` after negotiation; stdio retains the negotiated session. Modern requests put the protocol version and client capabilities in `_meta`. The HTTP handler resolves credentials on every POST. Stdio pins exposure at startup and checks credential validity again before dispatching tool calls.

Use `tools/list` to inspect the effective schemas. In code mode `docs` and `search` describe the credential's methods. `execute` takes a JavaScript function body, for example `return await vessel.getDependents({libraryId: "/npm/react"})`. A method takes one JSON object. Only JSON values cross the boundary. Workspace inputs are unavailable in code mode. Direct composition can read bounded inline files or known files under the configured local roots.

## Isolated execution

Run `bun install --frozen-lockfile` in the deployment tree. Configure the **absolute paths** `VESSEL_MCP_BUN` (Bun executable) and `VESSEL_MCP_SANDBOX` (`packages/mcp-sandbox/runner.ts`) in the API or stdio process environment. Use a trusted, read-only deployment of the script and its dependencies. Missing paths fail closed. The Bun process is trusted; submitted JavaScript runs in a new QuickJS WASM context. The guest has no module loader, environment, network, filesystem, process or shell API. The process receives an empty environment, a socket for stdin/stdout and a discarded stderr. The Blood parent validates the credential method set and the arguments for each turn, and owns all Store access. The API never runs submitted code inside its own process.

Version 1 bounds direct structured results at 262144 bytes. Code mode bounds each method response and the combined execution result at 65536 bytes. Budgets exclude JSON-RPC framing and the text fallback. The QuickJS heap is limited to 64 MiB, separate from Bun and WASM runtime overhead. The child has a 1 s process CPU limit, a 2 s wall deadline and 64 bridge calls. Parent socket waits use the remaining deadline. Store work already running in the parent is synchronous. The wall deadline does not interrupt that Store operation.

The provisional usage schedule is one unit per successful read except library resolution, plus one unit for successful execution. Discovery, rejected tools, and sandbox failures consume zero. The parent records execution as one ledger row after success; the response lists invoked methods. Subscription enforcement is outside this runtime.

## Reproduce

Choose separate temporary directories for `BLOOD_DB` and `OUT`, then run from the repository root:

```sh
blood build vessel_api.main --dev -o "$OUT/api"
blood build vessel_mcp.main --dev -o "$OUT/mcp"
blood build vessel_mcp.fixture.main --dev -o "$OUT/seed"
python3 scripts/test-mcp.py "$OUT/api" "$OUT/mcp" "$OUT/seed"
python3 scripts/test-api.py "$OUT/api"
bun test packages/mcp-sandbox
```

The transport test creates a fresh SQLite Store with the Store parity fixture. It prints single-request elapsed time and JSON bytes for a direct query and a code-mode reverse-dependency read. These are smoke measurements, not throughput targets. The seed entry point is a separate test executable and is never called by either server.

## Draft limitations on the Stage 3A base

- `mcp_indexed.blood` adapts the current Store and resolver. Composition checks for active snapshots but does not join indexed recipes or constraints. Guide reads support page 1 only. The shared indexed reader and multi-page parity tests are pending on the parent branch.
- Source reads require a library snapshot with a code index. Standalone Git, branch URLs, staleness metadata and the full ADR-0003 filters are pending. Symbol references use text matches, and patch view compares corresponding lines. Source citations identify the target snapshot; removed lines may refer to the base.
- Library resolution requires a unique Store match. Ambiguity and version fallback metadata remain incomplete. Exposure relies on the parent credential policy, including its pending `diff-code` opt-in correction.
