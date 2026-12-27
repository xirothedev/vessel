# Research: Blood 0.0.23 runtime capabilities for Vessel

**Ticket:** [xirothedev/vessel#2](https://github.com/xirothedev/vessel/issues/2)
**Date:** 2026-12-26
**Compiler:** `blood 0.0.23 (#304e45c1, store vintage #ce5d0f30)` (pinned by `workspace.blood`)
**Source reviewed:** [anomalyco/blood at v0.0.23][blood-repo], commit `f3fc22cb0beab5bef698feaf274a7d472deb61af`

> **Bottom line:** Vessel's Blood components can stay overwhelmingly pure Blood. HTTP/1.1 + HTTP/2,
> MCP stdio JSON-RPC, JSON, tasks/scheduling, process spawning, file I/O, and SQLite all work with the
> installed 0.0.23 compiler and need no FFI. The real gaps are **HTML parsing** (no parser in
> `pkg/html`), **embedding/ML inference** (no inference runtime in the package catalog), and
> **production TLS** (Blood TLS/crypto is explicitly pre-alpha and unaudited). Those should be
> isolated behind adapters and supplied by FFI or sidecar services. Treat the compiler as pre-alpha:
> APIs can break before 1.0, and runtime traps terminate the process.

## Summary of native support

| Capability                           | Native in Blood 0.0.23?                                    | What Vessel should use / watch out for                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HTTP/1.1 and HTTP/2 servers, routing | **Yes** — pure Blood `pkg/http`                            | Route services with `@derive(http.Api)`; HTTP/1.1 live probe passed. Use an external TLS terminator in production.                                                                    |
| MCP stdio JSON-RPC                   | **Yes** — pure Blood `pkg/mcp`, `mcp.stdio`, `pkg/jsonrpc` | Live `initialize` / `tools/list` / `tools/call` probe passed. Mind protocol-version surface, 4 MiB default message limit, and JSON-RPC framing limits.                                |
| JSON parse/serialize                 | **Yes** — `std.json`                                       | `@derive(std.Json)`, streaming `Cursor`/`Pull`, pretty output. Typed decode depth cap is 128.                                                                                         |
| Concurrency and scheduling           | **Yes** — `std.tasks` + `pkg/schedule`                     | Structured scoped tasks, `PoolTasks` threads, deterministic test tasks, channels/mutex/atomics, retry/cron/jitter schedules.                                                          |
| Process spawning                     | **Yes** — `std.sys.Process`                                | `Process.run` captures stdout/stderr with timeout; `spawn_io`/pipe children for streaming. Live probe passed.                                                                         |
| File I/O                             | **Yes** — `std.sys.Fs`                                     | Read/write/atomic writes, directories, stat, locks, `MemFs` for tests. Live file probe passed through SQLite.                                                                         |
| SQLite                               | **Yes** — pure Blood `pkg/sql/sqlite` + `pkg/bsqlite`      | No FFI. File SQLite probe passed and was readable by the `sqlite3` CLI with WAL mode. Check unsupported SQL features and WAL/file-lock limits.                                        |
| FFI to C libraries                   | **Yes**, explicit and checked                              | `extern service` + `ffi: Ffi { ... }` + `allow_ffi: true` grants; C sources/libraries are compiled with Clang 16+. Live FFI probe passed.                                             |
| HTML parsing                         | **No (parser)**                                            | `pkg/html` is entities/escaping/builders only. Use a C parser via FFI or an external sidecar service.                                                                                 |
| Code parsing / Tree-sitter           | **Runtime only** — pure Blood `pkg/tree_sitter`            | Runtime has no grammar compiler; grammars must be pre-extracted to `.bstb` v2 tables. Only the JS external scanner is bundled.                                                        |
| Embeddings / ML inference            | **No**                                                     | No embedding, tokenizer, or ML inference runtime exists in the package catalog. Use an external service or FFI to ONNX Runtime/llama.cpp/etc. `pkg/gguf` only reads headers/metadata. |
| Crypto and TLS                       | **Present but unaudited**                                  | `std.crypto` and `pkg/tls` (TLS 1.3 + X.509) compile, but both are marked early pre-alpha and **not for production**. Terminate TLS outside Blood.                                    |
| Build / deployment                   | **Yes** — native binaries via Clang                        | Measured 50–899 KB for small services, ~5.4 MB for SQLite service. Linux glibc 2.27+, Clang 16+, macOS 15+ arm64, Windows experimental; musl cross needs musl-dev/sysroot.            |

## Method and provenance

- Checked the installed compiler version (`blood --version`) and guides: `blood guide std`,
  `blood guide concurrency`, `blood guide ffi`, `blood guide packages`, `blood guide traps`,
  and the project Blood skill (`.agents/skills/blood/SKILL.md`).
- Read official Blood v0.0.23 sources and documentation at commit `f3fc22cb...`: repository
  [README][blood-readme], [build targets][blood-targets], [FFI guide][blood-guide-ffi],
  [packages guide][blood-guide-packages], [concurrency guide][blood-guide-concurrency],
  [traps guide][blood-guide-traps], [package catalog][blood-pkg-catalog], and package READMEs and
  manifests linked below. Official site: [blood-lang.org][blood-site].
- Verified that Blood package dependencies in scratch probes lock to `refs/tags/v0.0.23` at commit
  `f3fc22cb0beab5bef698feaf274a7d472deb61af` (package version `0.1.0`), matching the compiler pin.
- Built and ran small throwaway probes under `/tmp/opencode/probe-*` with the installed compiler
  (not committed to Vessel): HTTP API server, MCP stdio server, SQLite memory/file, process + JSON +
  file I/O, FFI C source, TLS package compile, and binary-size measurements. Results are recorded
  under [Probe evidence](#probe-evidence).

## Runtime capabilities

### HTTP/1.1 and HTTP/2 servers, routing, and HTTPS integration

`pkg/http` is pure Blood, depends on `html`, `schedule`, `tls` and `tls.io`, and declares
`caps: [.Clock, .Fs, .Net, .Process, .Random, .Scheduler]`
([manifest][pkg-http-manifest], [README][pkg-http-readme]). It provides HTTP/1.1 and HTTP/2 clients
and servers, HPACK, routing, forms, cookies, HTML/SSE, and WebSocket handshake support over Blood
TLS/crypto. The package README and manifest carry the warning that Blood TLS/cryptography are early
pre-alpha and unaudited; WebSocket handshakes use `std.crypto` even without TLS
([README][pkg-http-readme]).

Routing uses an `http.App` layer or a service with `@derive(http.Api)`:

```blood
@derive(http.Api)
service Notes {
    @http.get(path: "/notes")
    fn list() -> Vec<Note>

    @http.get(path: "/notes/{id}")
    fn get(id: u64) -> Note fails { std.NotFound }

    @http.post(path: "/notes", status: 201)
    @http.body(note)
    fn add(note: NewNote) -> Note
}
```

The derive generates typed handlers and a typed client; `http.Call.Loopback` tests it without a
socket. Declared failures map to responses: `std.NotFound` -> 404, `std.Malformed`/`std.Overflow`
-> 400, `std.sys.IoError` -> 500, and body decode errors -> 422. Custom errors implement
`http.Status`. `http.serve(port)` binds only `127.0.0.1`; containers should use
`http.serve_with(port, http.ServeOptions { addr: http.ANY_ADDR }, ...)` or
`http.listen_on(http.ANY_ADDR, port)`. `http.serve_on_signals` supports graceful shutdown; open requests get up to 5 seconds
to finish (`drain_ms` in `ServeOptions`) ([README][pkg-http-readme]).

HTTP/1.1 limits and behavior ([README][pkg-http-readme]):

- Request head limit is 8 KiB and 32 fields. `Config` controls decoded body bytes (default 1 MiB),
  chunked wire bytes, timeouts, and request count.
- Only one chunked transfer coding is decoded. The parser accepts origin-form, HTTP(S) absolute-form,
  and `OPTIONS *`.
- `PreparedReply` reuses a serialized head when Date/persistence agree; chunked responses stream via
  `begin_chunks` / `write_chunk` / `finish_chunks`.

HTTP/2 and TLS serving details ([README][pkg-http-readme]):

- HTTPS clients verify the certificate and require ALPN `h2`; cleartext prior knowledge requires
  `H2Policy { allow_http: true }` and private addresses need a separate opt-in.
- `.Buffered` is the default HTTP/2 mode (256 active streams, 1 MiB per body, 8 MiB queued body
  bytes per direction); `.Streaming` is opt-in with explicit flow-control credit.
- Frames are at most 16 KiB; field blocks allow 64 KiB compressed/decoded, 128 fields, 64
  continuations. Push is disabled; there is no h2c Upgrade, CONNECT tunnel, priority tree, or
  automatic fallback; gRPC framing/metadata/compression are outside `pkg/http`; there is no
  transparent content decompression.
- `BoundServer.run_tls*` serves **HTTP/1.1 over TLS 1.3** (no ALPN or `http/1.1` only). For HTTP/2
  over TLS, configure `tls.TlsServer` with `alpn: ["h2", "http/1.1"]` and call
  `http.accept_tls(fd, server, config, deadline)`, which returns `Negotiated.Http1` or
  `Negotiated.Http2`. `http.TlsNone` omits native TLS.
- Runtime traps in a handler or server callback exit the whole server with status `101`, even on a
  `WorkerPool`; `defer` is skipped and connections close. Validate untrusted input with recoverable
  APIs and run under a supervisor.
- Exchange/worker plumbing has ownership constraints: `ServerHandle`/`WorkerPool` handles are
  non-`Discard` and need explicit `share`/`release`; `WorkerPool.new` requires
  `std.tasks.Tasks`; `Exchange` is non-`shareable`.

HTTP/1.1 probe result: the sample notes service compiled and passed its loopback test; the release
binary was 899 KB and dynamically linked only to libc. Live `curl` checks returned `200 []`,
`201 {"id":1,"text":"milk"}`, the read-back list, and a Problem Details 404.

### MCP stdio JSON-RPC

`pkg/mcp` is pure Blood, zero-`unsafe`, sans-I/O core (`caps: []`, no FFI), layered on pure-Blood
`pkg/jsonrpc`; `pkg/mcp/stdio` is a newline-delimited JSON-RPC transport with `caps: [.Stdio]`
([mcp README][pkg-mcp-readme], [mcp manifest][pkg-mcp-manifest], [jsonrpc README][pkg-jsonrpc-readme]).

- **Versions:** `2025-06-18`, `2025-11-25`, and `2026-07-28` (default/latest).
  - `2026-07-28` is the modern stateless, handshake-free era: requests carry version and client
    capabilities in `params._meta`; discovery uses `server/discover`; removed handshake methods
    (`initialize`, `ping`, `logging/setLevel`) return `-32601`; results include
    `"resultType":"complete"` and server info; cacheable methods carry `ttlMs`/`cacheScope`.
  - Handshake-era clients use `initialize`; the server negotiates up to `2025-11-25`, and unknown
    or modern versions sent through `initialize` negotiate down to `2025-11-25`.
- **Surface:** tools (input/output schema, structuredContent, annotations, `isError`), static and
  dynamic resources, URI templates, prompts, cursor pagination, progress notifications,
  cancellation notifications, logging, and list-change notifications. `Session` yields typed
  `mcp.Event` values so handlers keep arbitrary `needs`, `fails`, and mutable state.
- **Out of scope for `2026-07-28`:** `subscriptions/listen`, `input_required` multi-round-trip
  results, `io.modelcontextprotocol/tasks`, and non-object `structuredContent`/`outputSchema`.
- **Safety/limits:** `id: null` and JSON-RPC batches are rejected with `-32600` (malformed batches
  with `-32700`); invalid UTF-8 and lone surrogates return `-32700`; duplicate envelope keys are
  rejected. `Schema` validates strict JSON and top-level `"type":"object"` only; callers own full
  JSON Schema dialect validation. `LineFramer` strips trailing CR, skips blank lines, flushes a
  non-empty final line at EOF, and discards overlong lines in O(1) memory until newline.
  `mcp.stdio.Runner` uses `session.max_message_bytes()` (default **4 MiB**) as the single inbound
  line limit; `read_chunk_bytes` defaults to 64 KiB. It writes through
  `std.sys.Stdio.write_out_no_sigpipe` so a closed stdout yields `StopReason.BrokenPipe` instead of
  `SIGPIPE`, and never writes to stderr ([README][pkg-mcp-readme]).
- **jsonrpc constraints:** synchronous and sans-I/O; async scheduling, cancellation tokens, timeouts,
  and framing belong to the transport. Numeric IDs are signed 64-bit (`i64`); fractional/out-of-range
  numeric IDs are rejected. The parser uses `std.json.Pull.with_surrogates(..., .Reject)`, enforces
  `std.json.MAX_DEPTH`, duplicate envelope keys, and configurable payload/batch caps
  ([README][pkg-jsonrpc-readme]).

Minimal handler pattern (matches the live probe):

```blood
@derive(std.Json)
@std.Json(deny_unknown_fields)
pub struct GreetArgs { pub name: str }

let session = mcp.Session.new(mcp.Session.Config.new("greet", "0.1.0"), move catalog)?
let runner = mcp.stdio.Runner.new()
while runner.next(mut session)? is .Some(event) {
    match move event {
        .CallTool(call) => {
            let out = match try call.decode<GreetArgs>() {
                .Ok(args) => mcp.Tool.Result.text("Hello, ${args.name}!"),
                .Err(bad) => mcp.Tool.Result.error(bad.format()),
            }
            let _ = session.reply_tool(call.id, move out)
        }
        _ => ()
    }
}
```

Live probe stdin sent `initialize` (protocolVersion `2025-06-18`), `notifications/initialized`,
`tools/list`, and `tools/call` for `greet`; outputs negotiated `2025-06-18`, advertised the tool
schema, and returned `Hello, Ada!` with exit code 0. The release binary was 552 KB and linked only
to libc.

### JSON parsing and serialization

`std.json` is in the standard library and works without package dependencies
([std guide / skill][blood-skill]):

- Typed encode/decode: `std.json.encode<T: std.Json>(x) -> str`, `decode<T: std.Json>(str) -> T
fails { std.json.Bad }`, and `decode_bytes<T>(bytes)`. Derive support includes `@derive(std.Json)`,
  field `@std.Json(omit_empty)`, and strict decoding with `@std.Json(deny_unknown_fields)` (the MCP
  probe compiled and ran with the latter).
- Limits and streaming: `std.json.MAX_DEPTH = 128` bounds typed `from_json` recursion;
  `decode_value_bytes(bytes, max_depth)` accepts an explicit depth. `Cursor` is an
  allocation-free, strict RFC 8259 walker with `.field(str)`, `.as_u64()`, zero-copy
  `as_str_raw()`, and owned/unescaped `as_str()`; `Pull` supports surrogate policies; a DOM
  `std.json.Value` is available with `get_view`/`at_view` to avoid clones.
- Pretty-printing: `format_pretty`, `format_pretty_with`, and
  `encode_pretty_into<T>(T, PrettyOptions, mut Bytes)` with `PrettyOptions { indent = 2,
max_output = 0 }` and string-escaping options.
- Untrusted key maps: `decode_secure_map` / `decode_secure_map_bytes` use `std.SecureMap` and
  `std.sys.Random` (or a supplied `SipKey`) to avoid unseeded map HashDoS; `Map`/`Set` are
  unseeded.

### Concurrency, task scheduling, and observability

Blood's concurrency model is structured and capability-checked
([concurrency guide][blood-guide-concurrency], [skill][blood-skill]):

- `std.tasks.Tasks` is the task service. Scoped `fork`, `scope`, `all`, `race`, `race_ok`, and
  `with_timeout` manage task lifetimes and cancellation; `CancelToken` cancels waits, and tasks can
  cancel socket waits. `std.tasks.sleep` requires `Tasks`.
- `std.tasks.PoolTasks` uses OS threads (and runs inline on wasm); `Tasks.Deterministic` provides
  deterministic VM fibers for tests. Parallel helpers include `par_map`, `par_for` and
  `par_map_dynamic`.
- Synchronization primitives include channels, `Mutex`, `Atomic`, `Shared`, and `WaitFlag`.
  Workers can reach only shareable services/state; detached threads require `shareable` services.
- Task workers/threads have capability and ownership limits; runtime traps still abort the process.
- `pkg/schedule` is pure Blood, zero-allocation, and FFI-free: composable retry and repeat
  schedules, cron parsing/search, fixed-capacity AST, epoch-stamped `Driver`, deterministic jitter,
  and a `RetryBudget` token bucket (inline atomics; wrap in `Shared` when ownership escapes). Only
  runners require `std.sys.Clock`; manifest `caps: [.Clock]`
  ([schedule README][pkg-schedule-readme], [manifest][pkg-schedule-manifest]).
- For metrics, `pkg/metrics` is a pure-Blood, zero-FFI, thread-safe Prometheus/OpenMetrics library
  (counters, gauges, histograms, labeled families, registries, text exposition) with linear
  `Portable + Shareable` handles ([metrics README][pkg-metrics-readme]). Useful for API/worker
  metrics without a sidecar.

### Process spawning

`std.sys.Process` is a shareable service defaulting to `SystemProcess`; callers need the
`.Process` capability and root entry points can provide `std.sys.Host` ([std guide / skill][blood-skill]):

- `Process.run(std.sys.command(program)) -> Output fails { std.sys.IoError, std.sys.Nonzero }`.
  Command builders are free functions with mutable arguments: `std.sys.command(program)`,
  `std.sys.arg(mut cmd, arg)`, `std.sys.in_dir(mut cmd, cwd)`, and
  `std.sys.timeout(mut cmd, ns)` (the compiler requires `mut` at the call site because the
  parameter is mutable; `let mut` is not valid 0.0.23 syntax).
- `Output` carries `status`, captured `stdout`/`stderr`, `timed_out`, and `elapsed_ms`. A child outliving
  `timeout_ns` is killed; the run reports timeout (`Output.timed_out` / `TimedOut`) instead of a
  normal exit, and output written so far is lost. A nonzero exit fails `std.sys.Nonzero`.
- Streaming/background children use `std.sys.spawn_io(cmd, SpawnOptions.piped())` -> `IoChild`,
  `spawn_stdin`/`spawn_stdin_raw`, and `spawn_stdout_raw`; these do not wait and expose pipes.
  `RawCommand.new(argv)` and `SpawnOptions`/`SpawnActions` exist for low-level spawn control.
  `std.sys.Command` also supports environment replacement and raw Windows argument tail.
- Live probe: `Process.run` executed `printf '{"message":"from-child"}'`, decoded the captured
  stdout with `std.json.decode`, wrote it with `std.sys.write_text`, and printed
  `status=code(0) parsed={"message":"from-child"}`; binary was 489 KB, linked only to libc. A
  compile-time syntax note: `let mut cmd = ...` is rejected as `old_syntax`; write `let cmd = ...`
  and pass `mut cmd` to mutating helpers.

### File I/O and filesystem watching

`std.sys.Fs` is a shareable service defaulting to `SystemFs`, requiring `.Fs`; tests can provide
`std.sys.MemFs` ([std guide / skill][blood-skill]). Main APIs include:

- Whole-file reads: `read(path) -> Vec<u8>`, `read_text(path) -> str` (fails `IoError, Malformed`),
  and `read_into(path, mut Bytes)` to reuse a buffer.
- Writes: `write(path, bytes)` replaces the file atomically via a sibling temp file, fsyncs data and
  the parent directory, atomically renames, and preserves `0777` mode bits when replacing an existing
  regular file (new files use `0600` masked by umask); `write_atomic` omits fsync;
  `write_durable` exposes sync control; `open` + `write_all` streams without temp files.
  `std.sys.write_text(path, str)` is the convenience helper.
- Directories/metadata/locks: `list` (sorted, UTF-8 names), `list_lossless`, `stat`/`lstat`,
  `stat_fd`, `size`, `exists` (lstat semantics; dangling symlink counts), `make_dir_all`,
  `create_dir_mode`, `remove_tree`, `rename`, `resolve`, `read_link`, `open`/`close`,
  `read_some`, `lock`/`FlockMode`, and `sync` modes. Additional bounded reads and
  `copy_file`/`read_exact_at` helpers exist in the service.
- `pkg/walk` implements a pure-Blood directory walk with gitignore/glob handling, one `Fs.list` per
  directory, ignore-file tiers, and a bounded parallel walker, but its manifest declares one
  macOS-only FFI symbol (`getattrlistbulk`) and caps `[.Env, .Fs]`; consuming it requires an
  `allow_ffi` grant ([walk manifest][pkg-walk-manifest], [walk README][pkg-walk-readme]).
- `pkg/watch` is a pure-Blood recursive watcher with zero C files (Linux inotify+epoll, macOS
  FSEvents, Windows IOCP/ReadDirectoryChanges), but its manifest has FFI symbols
  (`symlink`, `chmod`, `renameat2`) and depends on `walk` with `allow_ffi: true`
  ([watch manifest][pkg-watch-manifest], [watch README][pkg-watch-readme]).
- `pkg/pty` uses a C source (`pty.c`) on Linux/macOS and FFI to kernel32 on Windows
  ([pty manifest][pkg-pty-manifest], [pty README][pkg-pty-readme]); not needed for ordinary Vessel
  worker/CLI use.

### SQLite and SQL

`pkg/sql` is a pure SQL interface (caps `[.Clock]`, no FFI/FS/network), with `@derive(sql.Row)`
row decoding, `sql"..."` bound-parameter query literals, transactions, retry helpers, and
`@derive(sql.Table)` helpers ([sql README][pkg-sql-readme], [manifest][pkg-sql-manifest]).
`pkg/sql/sqlite` implements it over pure-Blood `pkg/bsqlite`; it holds no FFI bindings itself
([sql.sqlite README][pkg-sql-sqlite-readme]; the probe package lock pinned it to commit `f3fc22cb0beab5bef698feaf274a7d472deb61af`).
`pkg/sql/pg` is the PostgreSQL adapter over `pkg/pg`.

`sql.sqlite` layers and behavior ([sql.sqlite README][pkg-sql-sqlite-readme]):

- `Memory`, `MemoryWith(options)`, and `Open(path, options)`. `Open` sets WAL mode,
  `synchronous=NORMAL`, and `foreign_keys=ON`. Defaults: `readers = 0`, `busy_ms = 5000`,
  `stmt_cache = .Lru { cap: 64 }`, `trusted = false`, `scratch = .None`; `trusted: true` is an
  explicit opt-in for caller-vouched files only.
- One `Open`/`Memory` layer can be shared across scoped `fork` tasks in its `provide` scope. The
  writer is serialized through a mutex-guarded FIFO slot with bounded `busy_ms`; WAL readers are
  read-only pooled connections when available. Contention returns `sql.Error.Busy`; cancellation is
  cooperative via `busy_ms`.
- Prepared statements use a bounded LRU cache; poisoned file-backed connections are closed and
  replaced with fresh handles (retrying transient `Busy` within `busy_ms`); in-memory poisoned
  connections fail closed. Nested transactions use `provide { sql.InTx(tx.id()) }` savepoints.
- Conversions validate UTF-8 on read; max bind parameters are 32,766; `Bool` binds as 1/0.
- The probe's file-backed insert committed with `journal_mode=wal` and was readable by the system
  `sqlite3` CLI (see evidence). Note bsqlite's warning: do not mix another engine on the same inode
  **in the same process**; use a private directory and respect its file-lock/admission rules.

`pkg/bsqlite` is a pure-Blood SQLite 3 reader, transaction engine, and WAL writer with no `unsafe`,
caps `[.Clock, .Fs, .Stdio]`, and its own C ABI (`bsqlite.cabi`, not the SQLite C ABI)
([bsqlite README][pkg-bsqlite-readme], [manifest][pkg-bsqlite-manifest]). Key limitations to plan
around:

- **Unsupported SQL:** `WITH RECURSIVE`, `RIGHT`/`FULL`/`NATURAL` joins, `REGEXP`, `MATCH`
  outside non-negated FTS5, custom collations, virtual tables except FTS5 (limited option support)
  and built-in `json_each`/`json_tree`, UTF-16, `VACUUM INTO`/other variants,
  `ATTACH`/`DETACH`, `ANALYZE`, `EXPLAIN` (including `EXPLAIN QUERY PLAN`), `ORDER BY` inside
  aggregates, `json_group_array`/`json_group_object`, `json_pretty`, `jsonb_*`,
  super-journals, and general correlated subqueries beyond plain per-row SELECT projections; TEMP
  objects and trigger-body restrictions also apply.
- **Supported:** SELECT/VALUES/non-recursive WITH, joins, set ops, subqueries, common scalar/JSON1/
  date-time functions, `RETURNING`, upserts, foreign keys, `ALTER TABLE`, triggers, views, FTS5
  (default/contentless/external-content with limited tokenizer options), `VACUUM`/`VACUUM MAIN`,
  window functions, etc. (full matrix in the [README][pkg-bsqlite-readme]).
- **Write/file constraints:** writes require UTF-8, schema format 4 or empty, usable page size
  > = 480, and no auto-vacuum; unsupported schema objects are refused on write. Writers require
  > admission; mutable sidecars must have exactly one hard link; use a private directory. POSIX uses
  > nonblocking `fcntl` locks; WAL writers share via `-shm` with specific rules.
- **WAL frame limit:** a WAL commit fails `Error.ResourceLimit` when committed frames in the current
  `-wal` generation plus the new commit exceed **262,144 frames** (about 1 GiB of 4 KiB page data,
  excluding headers). Uncheckpointed commits accumulate, so run checkpoints (for example
  `PRAGMA wal_checkpoint(FULL)`) with no blocking readers. Checkpoint backfill and WAL replay also
  cap distinct pages at 262,144. DELETE journal mode has no such frame limit.
- **Durability:** WAL mode flushes each commit by default; `synchronous=NORMAL` can lose recent
  commits on power failure; `OFF` skips syncs; `fullfsync` upgrades drains to full fsync variants.
- **Hashing:** default `open*` constructors retain an all-zero hash key; use `*_with_key(..., SipKey)`
  with randomness for untrusted data to protect against HashDoS.

PostgreSQL: `pkg/pg` is a pure-Blood PostgreSQL v3 wire client with SCRAM-SHA-256 auth and optional
TLS 1.3 upgrade through `pkg/tls/io`; it carries the unaudited crypto/TLS warning, rejects MD5 auth,
uses strict TLS verification in `Require`/`VerifyFull`, and only dials IPv4 ([pg README][pkg-pg-readme]).
For Vessel's resource-light profile, SQLite is the natural fit; if PostgreSQL is required later,
prefer an external service/trusted network until Blood's crypto/TLS is audited or use an external
TLS terminator.

### FFI to C libraries

Blood FFI is explicit and capability-checked ([FFI guide][blood-guide-ffi]):

- Declare foreign functions with `extern service Name { fn op(...) -> T = "c_symbol"; }` and list
  symbols in `ffi: Ffi { symbols: [...] }`; external FFI dependencies (even indirect) require
  `Dep { allow_ffi: true }` or root `Grant { via, allow_ffi: true }`; callbacks need
  `allow_callbacks`; `std.os.Libc` alone uses `Ffi {}`.
- `Ffi.{common,macos,linux,windows}` `Link` supports `c_sources`, `include_dirs`, `c_flags`,
  `libs`, `lib_dirs`, `frameworks`, and `ld_flags`. Native builds need Clang 16+ (the probe host used
  Clang 21.0.0). Relative rpaths are refused; Linux `$ORIGIN` is refused; macOS may use
  `@loader_path`; system lib dirs or absolute paths are required.
- C ABI types: `@repr(C)` structs/unions, `@repr(C, uN|iN)` payload enums, `@derive(abi.C)` for C
  headers, and `@derive(bind.Pack)` for packing. Slices map to `(ptr, size_t)`; `@ptr` and
  `std.ffi.Ptr`/`MutPtr`/`CStr` cover raw pointers (raw deref requires `std.Unsafe`). A buffer is
  freed after its last use, so keep it alive with `defer keep(v)` if C holds the address.
- Exports use `@export`/`@c_fn` (non-generic, no `fails`, limited `needs`); build shared libraries
  with `--emit cdylib --emit-header out.h` or static libraries with `--emit staticlib`. Native
  staticlib/cdylib entries return zero on trap; check `blood_last_trap_code()` immediately on the
  same thread. WASM has additional constraints (bigint pointers, undefined FFI symbols, wasm-ld).
- FFI adds build/packaging/lifetime/ABI risk: C dependencies must be compiled or linked per target;
  native thread entry/exit is required for exported libraries; callbacks and traps need careful
  design; musl cross compiles C sources with `-nostdlibinc` but needs musl headers/sysroot. Keep the
  FFI surface narrow and validate every input crossing it.

Live probe: a package with `ffi: Ffi { symbols: ["add_ints"], linux/macos: Link { c_sources:
["add.c"], c_flags: ["-std=c11"] } }` and an `extern service AddSys` compiled, ran, and exited 0
with the expected result; binary 96 KB, libc only. Initial attempt failed `service_wiring` until
`provide { AddSys }` (or a `needs` declaration) was added.

### HTML parsing, Markdown/XML/PDF, Tree-sitter, regex, and syntax

- **HTML:** `pkg/html` is pure Blood (`caps: []`, no FFI/C) and provides WHATWG character-reference
  decoding (2,231 entries), sealed `Html`/`Css`/`Js`/`Url` types, escaping, attribute/CSS/srcset
  builders, and `html"..."`/`html.strict"..."?` interpolators ([html README][pkg-html-readme],
  [manifest][pkg-html-manifest]). It has **no HTML parser or DOM tokenizer**; it is for generating
  safe HTML, not ingesting arbitrary HTML. For HTML ingestion, plan an FFI C parser (with
  `allow_ffi` and per-target build/link) or an external parser service.
- **Other formats in the catalog:** `pkg/md` (Markdown/GFM to HTML/terminal), `pkg/pdf` (reads,
  splits, merges, extracts raw text), `pkg/xml` (chunked XML scanning), `pkg/yaml`, `pkg/toml`,
  `pkg/csv`, `pkg/regex`, and `pkg/syntax` are available in Blood's package catalog
  ([catalog][blood-pkg-catalog]). `pkg/regex` is pure Blood and needs no capabilities: splitter,
  DFA/PikeVM, PCRE engine for backreferences/lookaround/possessive patterns, budgets, and Unicode
  tables ([regex README][pkg-regex-readme]). `pkg/syntax` is a zero-C, zero-allocation line lexer
  for 13 languages ([syntax README][pkg-syntax-readme]).
- **Tree-sitter:** `pkg/tree_sitter` is a pure-Blood incremental GLR runtime for Tree-sitter ABI
  14/15 `.bstb` v2 tables (`caps: [.Random]` only for random-keyed query compilation;
  parsing/`*_with_key` are pure; no unsafe/FFI) ([tree-sitter README][pkg-tree-sitter-readme],
  [manifest][pkg-tree-sitter-manifest]). It supports GLR split/merge, persistent COW edits, external
  scanners, queries, and matched upstream libtree-sitter S-expressions for JSON/regex/C/JS. Missing:
  runtime grammar compilation (grammars must be pre-extracted to `.bstb` v2 ahead of time),
  non-contiguous included ranges, UTF-16 input, bundled external scanners beyond JavaScript (others
  return `false` from `parser_set_scanner`), and minimum-cost error recovery (uses panic-mode
  fallback). This is sufficient for codemod if Vessel owns a grammar-table build pipeline and
  either avoids grammar external scanners or supplies them; otherwise use a sidecar/FFI parser.
- **Constrained generation:** `pkg/grammar` is a pure-Blood constrained-decoding engine with a C11
  shared-library ABI (`bg_*`) for JSON Schema, regex, EBNF, and structural tags
  ([grammar README][pkg-grammar-readme]); it is not an HTML parser or model runtime.

### Embeddings, vector search, and ML inference

There is **no embedding, tokenizer, transformer, or general ML inference package** in the v0.0.23
package catalog ([catalog][blood-pkg-catalog]; full `pkg/` tree was checked for embedding/onnx/
tokenizer/inference packages). Adjacent packages are:

- `pkg/gguf` — pure-Blood, zero-copy, zero-allocation GGUF v2/v3 header, KV metadata, and tensor
  table reader/validator (`caps: []`, no FFI). It does **not** perform inference or tokenization; it
  only reads/validates model file structure ([gguf README][pkg-gguf-readme],
  [manifest][pkg-gguf-manifest]).
- `pkg/blas` — pure-Blood BLAS Level 1/2/3 contract and reference provider (`caps: []`, no FFI):
  dot, axpy, scal, nrm2, gemv, gemm for row-major `f32`/`f64` ([blas README][pkg-blas-readme],
  [manifest][pkg-blas-manifest]). `pkg/blas/cblas` is FFI to Apple Accelerate (macOS) and
  `openblas` (Linux), requiring `Dep { name: "blas.cblas", allow_ffi: true }` and the native
  library; Windows/WASM require a different provider ([cblas manifest][pkg-blas-cblas-manifest],
  [cblas README][pkg-blas-cblas-readme]).
- `pkg/kmeans` — pure-Blood Lloyd/mini-batch k-means over row-major `f32`/`f64` samples, parallel
  over `std.tasks.Tasks` (`caps: [.Scheduler]`), deterministic per seed, includes predict
  ([kmeans README][pkg-kmeans-readme], [manifest][pkg-kmeans-manifest]).
- `pkg/gpu`, `pkg/sketch`, `pkg/bitmap`, `pkg/trie`, etc. are not ML inference runtimes; they may
  help with data structures or vector storage support but not embedding generation.

**Blocker:** Vessel semantic search embeddings need either (a) an external embedding service
(sidecar/process over stdio or localhost HTTP) or (b) FFI to a C/C++ inference library (ONNX Runtime,
llama.cpp, etc.) with `allow_ffi` grants, native library packaging, and careful thread/lifetime
management. Pure Blood can own query orchestration, caching, storage, vector similarity/ranking
(simple loops or `pkg/blas` reference), and optional `pkg/kmeans` clustering.

### Crypto and TLS status

- `std.crypto` exposes a broad pure-Blood primitive set (296 public functions in the 0.0.23 map),
  including AES-GCM, ChaCha20-Poly1305, Argon2/Argon2id, BLAKE2b/2s, Ed25519, HMAC-SHA1/256/384/512,
  HKDF-SHA256/384/512, MD5 (legacy), constant-time helpers (`ct_eq`, `ct_select_*`,
  `ct_copy_if`, etc.), and `SipKey` for keyed hashing.
- `pkg/tls` is pure-Blood sans-I/O TLS 1.3 (RFC 8446) and X.509 path validation (RFC 5280), with
  TLS 1.3 only, X25519/P-256, all three RFC 8446 §B.4 suites, at most one HelloRetryRequest, ALPN,
  SNI identity selection with optional fallback, and server CertificateVerify via Ed25519, ECDSA
  P-256/P-384 (RFC 6979), or RSA-PSS 2048–4096-bit keys (PKCS#1 v1.5 certificate-only). Client
  verification requires a trust store, valid time, and SAN identity; common names never establish
  identity. `ServerIdentity.from_pem` loads a leaf-first chain (up to 8 certs) and unencrypted
  PKCS#8/SEC1/PKCS#1 key; encrypted keys are rejected; `ServerKey` is wrapped in a linear
  `WipeGuard`. No resumption, 0-RTT, client certificate authentication, PKCS#1 v1.5 server
  CertificateVerify, OCSP, or CRL; NewSessionTicket is parsed and discarded. `pkg/tls` declares
  `caps: [.Fs]` only because `TrustStore.system()` requests `std.sys.TlsRoots`, which widens from
  `.Fs`; non-test functions do not use `std.sys.Fs` ([tls README][pkg-tls-readme],
  [manifest][pkg-tls-manifest]).
- **Explicit warning:** Blood TLS/crypto is early pre-alpha and unaudited; the package catalog says
  `std.crypto`, `std.hash` BLAKE3, `pkg/tls`, `pkg/jwt`, and other crypto packages must **not** be
  used in production ([catalog][blood-pkg-catalog], [tls README][pkg-tls-readme],
  [http README][pkg-http-readme]). `pkg/http` WebSocket handshakes use `std.crypto` even without
  TLS; `pkg/pg` uses `std.crypto` for SCRAM and `pkg/tls` for optional TLS; `pkg/grpc` uses
  `pkg/http` + `pkg/tls` for TLS ([pg README][pkg-pg-readme], [grpc README][pkg-grpc-readme]).
- TLS package compile probe succeeded (96 KB release binary, libc only); this confirms API/package
  availability, not production security.

**Recommendation:** do not terminate public TLS or make security-critical crypto decisions in Blood
0.0.23. Put an audited TLS terminator/reverse proxy/load balancer in front of `apps/api` and any
HTTP service, keep Blood HTTP on loopback/private networks, and prefer external identity/auth or
battle-tested services until Blood's crypto/TLS audit and API stabilization complete.

### Build, targets, and deployment footprint

Build requirements and targets ([repo README][blood-readme], [targets guide][blood-targets],
installed 0.0.23 release notes `~/.blood/toolchains/v0.0.23/share/migrations/UPGRADE.md`):

- **Host prerequisites:** macOS 15+ Apple Silicon with Xcode Command Line Tools; Linux x86-64
  glibc 2.27+, Clang 16+, Intel Haswell or AMD Zen or newer; Linux arm64 glibc 2.27+, Clang 16+,
  Graviton2/Raspberry Pi 5 or newer; Windows 10/11 x86-64 experimental. `BLOOD_CPU=generic` targets
  older CPUs. WebAssembly builds need `wasm-ld`.
- **Targets:** `linux-x64`, `linux-arm64`, `macos-arm64` are main release targets; `macos-x64` is
  cross-compile only; `x86_64-unknown-linux-musl` and `aarch64-unknown-linux-musl` cross-compile
  `exe`/`staticlib`/`ir` and need `musl-dev`, native musl, or `BLOOD_MUSL_SYSROOT`; Windows
  targets are experimental; `wasm32-unknown-unknown` and `wasm32-wasi` need wasm-ld; Apple app
  targets emit `staticlib` only; Android emits no staticlib. `staticlib` works only for arm64 Apple
  and Linux ELF (glibc/musl) targets.
- **Build flags:** `--dev`/`--release`, `--opt 0|1|2|3|s|z`, `--lto off|thin|full`,
  `--pgo`, sanitizers, `--symbols`, `--emit exe|dylib|cdylib|staticlib|ir`, `--emit-header`, and
  `--target`. The host used Clang 21.0.0 for the probes below.
- **0.0.23 changes:** the stack is pre-alpha with no backward compatibility before 1.0; crypto/TLS
  unaudited. Workspace cache moved to `~/.cache/blood/v1/ws/<key>/f36/` and locked packages to
  `~/.cache/blood/v1/pkgs/`; caching `.blood/` in CI misses, and `rm -rf .blood` / worktree
  removal does not free `v1/ws/` yet. Uncaught `main` failures print only the error type name;
  external package declarations are confined to their namespace; Git `replace` refs are disabled;
  relative rpaths are refused. `let mut` syntax is removed (installed 0.0.23 release notes,
  confirmed by local probe).

Measured release footprints on this Linux x86-64 host (Clang 21, installed `blood 0.0.23`):

| Probe / build                                | Size                 | Dynamic dependencies                                                         |
| -------------------------------------------- | -------------------- | ---------------------------------------------------------------------------- |
| Empty program `--dev`                        | 247 KB               | libc only                                                                    |
| Empty program `--release`                    | 96 KB                | libc only                                                                    |
| Empty program `--release --opt z --lto thin` | 50 KB                | libc only                                                                    |
| Empty program `--release --emit staticlib`   | 654 KB (`.a`)        | —                                                                            |
| TLS compile probe `--release`                | 96 KB                | libc only                                                                    |
| FFI C probe `--release`                      | 96 KB                | libc only                                                                    |
| Process + JSON + Fs probe `--release`        | 489 KB               | libc only                                                                    |
| MCP stdio server `--release`                 | 552 KB               | libc only                                                                    |
| HTTP API server `--release`                  | 899 KB (build ~19 s) | libc only                                                                    |
| SQLite file service `--release`              | 5.4 MB               | libm, libc                                                                   |
| `x86_64-unknown-linux-musl` hello            | link failed          | missing musl CRT/static libc; install `musl-dev` or set `BLOOD_MUSL_SYSROOT` |

Default Linux builds are dynamically linked against glibc; plan a matching glibc runtime or build
musl/static artifacts with the required musl toolchain. Small services are compact; SQLite's pure
Blood engine dominates the binary size. Use `--release --opt z --lto thin` as a baseline for size
and measure PGO if needed. The 0.0.23 external cache means CI should key on `~/.cache/blood`
appropriately and account for the toolchain pin.

## Vessel component implications

| Vessel component    | Can be pure Blood?                             | Recommended approach and blockers                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/api`          | **Yes**                                        | Use `pkg/http` (`@derive(http.Api)` route service or manual `http.App`), `std.json`, `std.tasks`, `pkg/sql` + `sql.sqlite` (or an external DB service), and `pkg/metrics`. Use `http.serve_on_signals`/container address binding and a supervisor. Terminate TLS externally; avoid Blood TLS in production. No FFI.                                                                                                                                                               |
| `apps/mcp`          | **Yes**                                        | Use `pkg/mcp` + `mcp.stdio` + `std.json`/typed `@std.Json` args; wire tools/resources/prompts to package functions. Choose protocol version strategy for clients (handshake `2025-11-25`/`2025-06-18` vs modern `2026-07-28`) and account for 2026-07-28 out-of-scope features, 4 MiB default message limit, stdout framing, broken-pipe handling, and stderr-only diagnostics. No FFI.                                                                                           |
| `apps/cli`          | **Yes**                                        | Use `std.sys` Process/Fs/Env/Stdio, `std.json`, and pure Blood packages (`pkg/syntax`, `pkg/regex`, etc.). Prefer `std.sys.Fs.list` unless gitignore-aware `pkg/walk`/watching is worth the explicit `allow_ffi` grant; avoid `pkg/pty` unless terminal features are needed (C source/FFI). Build per-platform release binaries; TLS/crypto client calls carry the production caveat.                                                                                             |
| `apps/worker`       | **Mostly yes**                                 | Pure Blood orchestration with `std.tasks` (`PoolTasks`/scoped tasks/cancellation), `pkg/schedule` retries/cron/jitter, `std.sys.Process` for external tools, `std.sys.Fs`, `std.json`, and SQLite. Sidecar/FFI only for HTML parsing and embeddings; Tree-sitter grammar tables must be prebuilt; watch/walk/pty require allow-FFI if used. Run under a process supervisor because traps exit the process.                                                                        |
| `packages/core`     | **Yes**                                        | Pure Blood domain types/logic with no capabilities or FFI; use `@derive(std.Json)` and `@derive(sql.Row)` where contracts need them. Keep interfaces stable across compiler upgrades.                                                                                                                                                                                                                                                                                             |
| `packages/store`    | **Yes (SQLite)**                               | Use `pkg/sql` + `sql.sqlite` + `pkg/bsqlite`; verify schema/SQL against bsqlite's supported matrix, avoid unsupported features (recursive CTEs, EXPLAIN/ANALYZE, ATTACH, jsonb, etc.), plan indexing/FTS5 needs, checkpoint WAL before the 262,144-frame cap, and respect private-directory/hard-link/locking rules. If PostgreSQL is ever needed, `pkg/pg` is pure Blood but its TLS/SCRAM crypto is unaudited; prefer external DB/trusted network for production until audited. |
| `packages/ingest`   | **Mostly yes**                                 | Pure Blood orchestration/Fs/tasks/HTTP/JSON; use available `pkg/md`, `pkg/pdf`, `pkg/xml`, `pkg/toml`, `pkg/yaml`, `pkg/regex`, `pkg/syntax` where applicable. **Blocker:** HTML parsing is not provided by `pkg/html`; define a parser adapter and implement it with an FFI C HTML parser or a sidecar service. Directory walking can use `Fs.list`; `pkg/walk` adds `allow_ffi` for one Darwin symbol.                                                                          |
| `packages/resolver` | **Yes**                                        | Pure Blood JSON/TOML/YAML/semver packages and local Git reader (`pkg/git` in catalog) plus `std.sys.Process` for external tools; HTTP fetching uses `pkg/http` and inherits its TLS/crypto caveat. No FFI required.                                                                                                                                                                                                                                                               |
| `packages/search`   | **Yes for ranking/storage; no for embeddings** | Pure Blood retrieval/ranking, SQLite storage, `pkg/blas` reference math, `pkg/kmeans` clustering, `pkg/bitmap`/`pkg/sketch`/`pkg/trie` as needed. **Blocker:** embedding generation needs an external embedding service or FFI inference runtime; `pkg/gguf` only reads headers/tensors, and `pkg/blas/cblas` is an optional FFI acceleration path requiring OpenBLAS/Accelerate and `allow_ffi`. Define a provider interface in Blood and keep ML in a sidecar initially.        |
| `packages/codemod`  | **Yes with grammar build step**                | Pure Blood transformation engine using `pkg/tree_sitter` incremental parsing, `pkg/syntax` lexer, and `pkg/regex`. **Blockers:** pre-extract each grammar to `.bstb` v2 (no runtime grammar compilation); only the JS external scanner is bundled, so other external-scanner grammars need a sidecar/FFI or alternate parser; minimum-cost error recovery is absent; HTML codemods need an HTML parser or suitable tree-sitter grammar.                                           |

## Risks and mitigations

1. **Pre-alpha compiler and API churn.** Blood 0.0.23 explicitly has no backward compatibility
   before 1.0 and already changes syntax/tooling (`let mut` removed, cache paths moved). Keep the
   `workspace.blood` toolchain pin at 0.0.23 and lock package commits; budget upgrade work and read
   `UPGRADE.md` per release; avoid depending on unstable internals.
2. **Unaudited crypto/TLS.** Never expose production TLS terminated in Blood 0.0.23; use an audited
   reverse proxy/LB, keep Blood services on loopback/private networks, and treat `pkg/jwt` and
   native TLS clients as experimental until audited. Revisit after a crypto/TLS audit.
3. **Runtime traps in servers/workers.** A trap in an HTTP handler exits the whole process (status
   101), skipping `defer` and graceful drain. Validate untrusted input with recoverable APIs, catch
   declared errors, run under a supervisor with restart policy, and monitor for trap exits.
4. **FFI cost and safety.** FFI works but introduces C toolchain/musl requirements, `allow_ffi`
   grants, cross-target linking, buffer lifetime rules, callback constraints, and process-ending
   trap behavior. Keep FFI adapters small and isolated; prefer pure-Blood packages (e.g., bsqlite,
   not libsqlite3 FFI) where they satisfy requirements; consider separate processes for crash
   isolation.
5. **SQLite compatibility and file limits.** bsqlite is a real pure-Blood engine, but it does not
   implement all SQLite SQL and has admission, locking, sidecar hard-link, and WAL frame limits.
   Validate Vessel's queries/schema and FTS5 options up front; avoid unsupported statements; keep DB
   files in private directories; checkpoint WAL to avoid the ~1 GiB frame cap; do not open the same
   inode with another engine in the same process.
6. **HTML and embedding capability gaps.** Do not plan on pure Blood for arbitrary HTML parsing or
   ML inference; design stable provider interfaces now and choose sidecars (simplest isolation) or
   FFI (fewer processes, more packaging/safety burden). Budget licensing, distribution, timeout,
   and error handling for external services.
7. **Tree-sitter grammar pipeline.** Runtime parsing is pure Blood, but grammars must be compiled to
   `.bstb` v2 externally; external scanners beyond JS are missing, and recovery is panic-mode.
   Schedule grammar-table generation in build/CI, test the needed languages, and plan FFI/sidecar
   for unsupported grammars/scanners.
8. **HTTP/MCP protocol limits.** Enforce size/timeouts/body caps; note HTTP/1.1 head limits, no
   transparent decompression, H2 streaming opt-in, no h2c upgrade/CONNECT/push, and MCP 4 MiB
   default message limit plus 2026-07-28 out-of-scope features. Test with real clients and plan
   version negotiation.
9. **Concurrency and operational constraints.** Use structured scopes and cancellation; keep shared
   services shareable and handles linear where required; respect pool limits and bounded queues;
   remember SQLite writer serialization and cooperative cancellation via `busy_ms`; monitor
   worker/task failures.
10. **Build and deployment variance.** Clang 16+ and glibc 2.27+ are required; musl/static builds
    need the musl toolchain/sysroot; Windows is experimental; staticlib is limited to arm64
    Apple/Linux ELF; default binaries are glibc-dynamic. Pin CI toolchains, test the target matrix,
    and cache `~/.cache/blood` with the 0.0.23 workspace cache behavior in mind.

## Recommendation

1. **Keep the backend core in Blood and use pure-Blood packages for the first implementation:**
   `apps/api` on `pkg/http` + `std.json` + SQLite, `apps/mcp` on `pkg/mcp` + `mcp.stdio`,
   `apps/cli` on `std.sys`, `apps/worker` on `std.tasks` + `std.sys.Process` + `pkg/schedule`,
   and `packages/core`/`store`/`resolver` plus the pure-Blood parts of `ingest`/`search`/`codemod`.
2. **Isolate the three gaps behind adapters:**
   - **HTML parser adapter:** implement with a C parser via FFI (`allow_ffi: true`, vendored/system
     library) or a sidecar service; do not treat `pkg/html` as a parser.
   - **Embedding adapter:** start with an external embedding service (stdio or loopback HTTP) and
     store vectors in SQLite; keep similarity/ranking in pure Blood. Add `pkg/blas/cblas` or FFI
     inference only if profiling/requirements demand it.
   - **TLS termination:** put an audited reverse proxy/load balancer in front of the API; keep Blood
     HTTP on private/loopback interfaces and do not use Blood TLS/crypto for production security
     decisions in 0.0.23.
3. **Store on SQLite initially** with `sql.sqlite`/`bsqlite`: verify the Vessel schema and query
   set against bsqlite's supported matrix, plan FTS5 options, checkpoint WAL, and keep DB files in
   private directories. Defer PostgreSQL unless required; if used, treat Blood TLS/SCRAM as
   experimental or keep the DB on a trusted network until crypto is audited.
4. **Plan for the Tree-sitter grammar build step:** pre-extract required grammars to `.bstb` v2 in
   tooling/CI, test scanner requirements per language, and provide a sidecar/FFI fallback for
   grammars needing unbundled external scanners or HTML parsing.
5. **Operate defensively:** run API/worker processes under a supervisor, use graceful signal
   handling, set explicit HTTP/MCP/body limits, use bounded task/worker pools, and test trap paths.
   Prefer `Fs.list` over `pkg/walk`/`pkg/watch` unless `allow_ffi` is explicitly accepted and
   their ignore/watcher features are needed; avoid `pkg/pty` unless required.
6. **Lock the toolchain and CI:** keep `toolchain: "0.0.23"`, lock package deps to the v0.0.23
   release commit, install Clang 16+ (and `musl-dev`/`BLOOD_MUSL_SYSROOT` for musl/static
   builds), baseline release builds with `--release --opt z --lto thin`, and re-evaluate on each
   Blood release for breaking API/cache changes.

## Probe evidence

Probes were scratch packages under `/tmp/opencode` built with `blood 0.0.23`; they are not committed
to Vessel. Each probe's package lock resolved Blood packages to commit
`f3fc22cb0beab5bef698feaf274a7d472deb61af` / `refs/tags/v0.0.23`.

- **HTTP API** (`probe-http`): `blood check` passed; `blood test` reported
  `picked=1 executed=1 passed=1`; release server build succeeded (899 KB, libc only). Live server
  on `127.0.0.1:18080`: `GET /notes` -> `200 []`; `POST /notes` with
  `{"text":"milk"}` -> `201 {"id":1,"text":"milk"}`; read-back -> `200 [{"id":1,"text":"milk"}]`;
  `GET /notes/99` -> `404 application/problem+json {"title":"Not Found","status":404}`.
- **MCP stdio** (`probe-mcp`): release server 552 KB, libc only; stdin `initialize` (2025-06-18),
  `notifications/initialized`, `tools/list`, `tools/call` returned negotiated protocol
  `2025-06-18`, tool schema, and `Hello, Ada!`; exit 0.
- **SQLite memory** (`probe-sql`): `blood test` passed `picked=1 executed=1 passed=1` with
  `sql.sqlite.Memory`, `@derive(sql.Row)`, `RETURNING`, and bound parameters.
- **SQLite file** (`probe-sql`): release binary 5.4 MB, libm + libc; inserted `alpha` via
  `sql.sqlite.Open("/tmp/opencode/probe-sql/vessel-test.db", .{})`; system `sqlite3` returned
  `1|alpha` and `pragma journal_mode` returned `wal`; DB file 8 KB.
- **Process + JSON + Fs** (`probe-process`): release binary 489 KB, libc only;
  `Process.run` of `printf` with `std.sys.arg` captured
  `{"message":"from-child"}`; `std.json.decode`/`encode` round-tripped it; `std.sys.write_text`
  wrote `out.txt`; output `status=code(0) parsed={"message":"from-child"}`, exit 0. Note:
  `let mut` rejected as `old_syntax`; use `let cmd = ...` and `std.sys.arg(mut cmd, ...)`.
- **FFI** (`probe-ffi`): `add.c` compiled via `Ffi.linux/macos.Link { c_sources: ["add.c"] }` and
  `extern service AddSys`; release binary 96 KB, libc only; exit 0 after adding
  `provide { AddSys }`.
- **TLS compile** (`probe-tls`): `blood check` passed on a function using `tls.ServerConfig`;
  release binary 96 KB, libc only (availability check only, not a handshake or audit).
- **Footprint** (`probe-footprint`): sizes as listed in the build/deployment table; the musl
  cross-compile target failed at link time with missing musl CRT/static libc and instructed
  installing `musl-dev` or setting `BLOOD_MUSL_SYSROOT`.

## Sources

- [Blood repository at tag v0.0.23 (commit f3fc22cb0beab5bef698feaf274a7d472deb61af)][blood-repo]
- [Blood README][blood-readme], [build targets][blood-targets], [packages guide][blood-guide-packages],
  [FFI guide][blood-guide-ffi], [concurrency guide][blood-guide-concurrency],
  [traps guide][blood-guide-traps], [package catalog][blood-pkg-catalog]
- Blood 0.0.23 upgrade notes: installed toolchain
  `~/.blood/toolchains/v0.0.23/share/migrations/UPGRADE.md`
- Installed compiler guides: `blood guide std`, `blood guide concurrency`, `blood guide ffi`,
  `blood guide packages`, `blood guide traps`; compiler version `blood 0.0.23 (#304e45c1,
store vintage #ce5d0f30)`
- Project skill: [.agents/skills/blood/SKILL.md](../../.agents/skills/blood/SKILL.md)
- Package documentation/manifests: [http README][pkg-http-readme], [http manifest][pkg-http-manifest],
  [tls README][pkg-tls-readme], [tls manifest][pkg-tls-manifest],
  [mcp README][pkg-mcp-readme], [mcp manifest][pkg-mcp-manifest],
  [jsonrpc README][pkg-jsonrpc-readme], [sql README][pkg-sql-readme],
  [sql manifest][pkg-sql-manifest], [sql.sqlite README][pkg-sql-sqlite-readme],
  [bsqlite README][pkg-bsqlite-readme], [bsqlite manifest][pkg-bsqlite-manifest],
  [pg README][pkg-pg-readme], [html README][pkg-html-readme], [html manifest][pkg-html-manifest],
  [tree_sitter README][pkg-tree-sitter-readme], [tree_sitter manifest][pkg-tree-sitter-manifest],
  [regex README][pkg-regex-readme], [syntax README][pkg-syntax-readme],
  [schedule README][pkg-schedule-readme], [schedule manifest][pkg-schedule-manifest],
  [metrics README][pkg-metrics-readme], [walk README][pkg-walk-readme],
  [walk manifest][pkg-walk-manifest], [watch README][pkg-watch-readme],
  [watch manifest][pkg-watch-manifest], [pty README][pkg-pty-readme], [pty manifest][pkg-pty-manifest],
  [gguf README][pkg-gguf-readme], [gguf manifest][pkg-gguf-manifest],
  [blas README][pkg-blas-readme], [blas manifest][pkg-blas-manifest],
  [blas.cblas README][pkg-blas-cblas-readme], [blas.cblas manifest][pkg-blas-cblas-manifest],
  [kmeans README][pkg-kmeans-readme], [kmeans manifest][pkg-kmeans-manifest],
  [grammar README][pkg-grammar-readme], [grpc README][pkg-grpc-readme]
- Official site linked from the repository README: [blood-lang.org][blood-site]

[blood-repo]: https://github.com/anomalyco/blood/tree/f3fc22cb0beab5bef698feaf274a7d472deb61af
[blood-readme]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/README.md
[blood-targets]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/docs/targets.md
[blood-site]: https://blood-lang.org
[blood-guide-packages]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/docs/guide/packages.md
[blood-guide-ffi]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/docs/guide/ffi.md
[blood-guide-concurrency]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/docs/guide/concurrency.md
[blood-guide-traps]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/docs/guide/traps.md
[blood-pkg-catalog]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/README.md
[blood-skill]: ../../.agents/skills/blood/SKILL.md
[pkg-http-readme]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/http/README.md
[pkg-http-manifest]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/http/package.blood
[pkg-tls-readme]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/tls/README.md
[pkg-tls-manifest]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/tls/package.blood
[pkg-mcp-readme]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/mcp/README.md
[pkg-mcp-manifest]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/mcp/package.blood
[pkg-jsonrpc-readme]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/jsonrpc/README.md
[pkg-sql-readme]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/sql/README.md
[pkg-sql-manifest]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/sql/package.blood
[pkg-sql-sqlite-readme]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/sql/sqlite/README.md
[pkg-bsqlite-readme]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/bsqlite/README.md
[pkg-bsqlite-manifest]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/bsqlite/package.blood
[pkg-pg-readme]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/pg/README.md
[pkg-html-readme]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/html/README.md
[pkg-html-manifest]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/html/package.blood
[pkg-tree-sitter-readme]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/tree_sitter/README.md
[pkg-tree-sitter-manifest]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/tree_sitter/package.blood
[pkg-regex-readme]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/regex/README.md
[pkg-syntax-readme]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/syntax/README.md
[pkg-schedule-readme]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/schedule/README.md
[pkg-schedule-manifest]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/schedule/package.blood
[pkg-metrics-readme]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/metrics/README.md
[pkg-walk-readme]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/walk/README.md
[pkg-walk-manifest]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/walk/package.blood
[pkg-watch-readme]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/watch/README.md
[pkg-watch-manifest]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/watch/package.blood
[pkg-pty-readme]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/pty/README.md
[pkg-pty-manifest]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/pty/package.blood
[pkg-gguf-readme]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/gguf/README.md
[pkg-gguf-manifest]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/gguf/package.blood
[pkg-blas-readme]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/blas/README.md
[pkg-blas-manifest]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/blas/package.blood
[pkg-blas-cblas-readme]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/blas/cblas/README.md
[pkg-blas-cblas-manifest]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/blas/cblas/package.blood
[pkg-kmeans-readme]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/kmeans/README.md
[pkg-kmeans-manifest]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/kmeans/package.blood
[pkg-grammar-readme]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/grammar/README.md
[pkg-grpc-readme]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/grpc/README.md
