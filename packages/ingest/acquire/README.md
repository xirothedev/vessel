# Remote acquisition for the worker

Only the worker should depend on `Dep { name: "acquire", caps: [.Clock, .Process] }`.
The probe is the executable client until the daemon integration lands. The caller
checks tenant scope, source binding, authorization and lease ownership. It supplies
`Request` from the authoritative job fields. Job metadata may narrow limits only.

```blood
let cfg = acquire.Config {
    helper_dir: "/opt/vessel/acquire",
    allowed_origins: ["https://docs.example.org"],
}
let request = acquire.Request {
    kind: ingest.SourceKind.DocsSite, locator: "https://docs.example.org/v1.2.3/",
    version: "1.2.3", profile: ingest.CrawlProfile.Quick, pages: 10, depth: 1,
}
let run = acquire.start(request, cfg)?
while !run.done {
    // The daemon supplies this lease check and heartbeat.
    let cancelled = check_lease()?
    acquire.step(mut run, cancelled)?
}
```

On lease loss call `step(mut run, true)` before discarding the run. Each step
allows up to eight seconds, bounded by the remaining monotonic deadline (default
and maximum 300 seconds). Active sidecar cleanup has two extra seconds. A failed
DELETE adds `cancel_failed`. Cancellation before a crawl ID arrives cannot cancel
an unknown remote job. Provision sidecar timeouts and egress controls independently.

Read [the contract](contract.blood) for the complete record and counter fields.
Only consume results after successful completion. `partial_reason` distinguishes
`profile_early_stop`, `partial_failure` and `none`.
Absent dates are empty strings. `Error.code` is safe to log. Retry only if
`retryable` and queue policy permits. Never log request, cursor, or record data.

## Daemon handoff

- Use the scoped job columns after validating the v1 envelope and enabled source.
  Keep `Config` deployment-owned. Heartbeat between steps, including each pending
  poll. Discard on lease loss. The daemon owns retries and snapshot activation.
- `Relation.declared` is the manifest key. Match package edges on `target`,
  including the package named by an `npm:` alias. Preserve `specifier` verbatim.
  Optional entries supersede dependencies by declared key. Treat `runtime` as
  an engine constraint only. These are declarations; no range is resolved here.
- Git `blob` identifies the object in the resolved tree. For `CodeFileInput` use
  `path`, original Git tree `mode` (`100644` or `100755`), original byte `size`,
  and `binary` as the exclusion flag (`has_nul`
  reports actual NUL detection; undecodable bytes also set `binary`). For skipped
  rows pass `skipped_content` as the classifier input with empty symbols and
  references. Never chunk it. It retains fetched UTF-8 verbatim, including the
  first 400 bytes rounded down to a character boundary. Eligible code uses
  `content` and needs a matching `source_code` snapshot document. Handle Markdown
  guides separately. Provenance hashes retained text, or `git-blob:<id>` for a
  skipped row without text. Oversized blobs are never downloaded. Store currently
  hashes its input string for skipped files; preserving the object ID for absent
  text needs separate provenance at integration. No Store round trip is asserted.
- OpenAPI `Run.spec_json` is the canonical spec. `Record.operation_json` retains
  the operation object (256 KiB encoded limit), including tags, deprecation,
  security, request and response content, status keys and inert references.
  `evidence` is its source pointer. Use the spec for inherited settings and the
  merged `operation.parameters` for path and operation parameters. `fingerprint`
  includes operation ID; `chunk_fingerprint` matches `ingest.chunk_openapi` by
  uppercase method and path. Join within `spec_hash` using the latter. The daemon
  must persist structured details and include tag, body and response context when
  building bounded chunks. The current shared text renderer only covers the basic
  fields; its text hash alone cannot detect changes to the full operation.

## Deployment

Install these Python modules together in the read-only, operator-owned `helper_dir`
on Linux with `/usr/bin/python3` (tested with CPython 3.12), system CA certificates
and the distribution's PyYAML 6 package for YAML. No code is vendored. Blood starts
`provider.py` with `-I -B`, a replacement environment and bounded output. The
helper receives no keys, proxy settings, shell text, or repository configuration.
It accepts identity HTTP encoding and rejects redirects. Direct origins require
HTTPS on port 443 and public DNS addresses. Each connection uses a checked IP and
the original TLS hostname. Keep worker egress restricted to approved providers.
Only the explicit `test_loopback` config accepts HTTP source fixtures at 127.0.0.1.

- `registry` defaults to `https://registry.npmjs.org`. Use `npm/name` or
  `npm/@scope/name` and an exact version. The release must point to a same-origin
  SHA-512 integrity-checked tarball. Documentation comes from regular files under
  `package/`. Publication evidence is `time[version]`. No install or extraction to disk.
- `github` defaults to `https://api.github.com`. Supply `owner/repo` or its GitHub
  HTTPS URL and a ref. Commit, tree and blob requests use immutable object IDs after
  resolution. Only plain regular files with conservative ASCII paths qualify.
  Public unauthenticated requests are subject to provider rate limits.
- `allowed_origins` is empty by default for docs and OpenAPI. Use exact origins,
  without a trailing slash. Docs need an explicit `version` or `v{version}` path
  segment and use that source prefix. Direct discovery follows HTML links, checks
  robots rules, drops queries and fragments, and skips excluded sections. Navigation
  contributes links only. Navigation-only and title-only pages can discover links
  without empty documents; they still use a page attempt. No usable content at
  the end returns `no_content`. Ordinary child HTTP failures count toward bounded
  failure stops even before the first document; root and budget failures still fail.
  Robots denial fails the root and skips children
  with a partial result. Direct discovery stops
  after two consecutive failures or redirects, a 50% failure rate from four attempts,
  or at most 50% unique content from six attempts. Quick allows 10 pages/depth 1,
  default 100/2, deep 500/4 only with audited `deep` approval. Set `use_firecrawl`
  and `firecrawl` to select a trusted, network-isolated, no-auth v2 sidecar origin.
  Default performs sitemap map discovery first. The sidecar must enforce robots,
  redirect and public-only egress policy. Each active poll retains new URL samples
  and usable content, with content dedupe across steps. Repeated snapshots do not
  count again. Active crawls use the same minimum samples and failure/saturation
  thresholds as direct discovery. Page caps and early stops cancel unfinished
  crawls once, retaining usable rows as partial results. Each poll is a bounded
  lease checkpoint. Once terminal, follow only advancing same-job offsets while
  pages add new URLs. An empty or repeated terminal page ends paging before an
  unused `next` is inspected. Compare mapped and returned URLs ignoring trailing
  slashes, then request `GET /v2/crawl/:id/errors` once in a separate checkpoint
  (1 MiB ceiling within the cumulative budget). Count each scoped failed URL once,
  including failures also present inline. Ignore out-of-prefix error entries.
  Terminal errors are already-observed provider evidence, not additional content
  admissions: attempts/failures can exceed the client page cap without more source
  fetches or retained rows. Enumeration is bounded to 10,000 error entries plus the
  response and cumulative byte budgets; status totals do not cap these counters.
  Scraper failures return `upstream_busy` (retryable without usable content);
  robots blocks return `robots_denied` (non-retryable without usable content).
  Mixed useful content stays partial and carries these notices. An unavailable
  or malformed errors endpoint returns `crawl_errors_unavailable`, retryable if
  empty and partial if usable rows already exist. No usable content means failure,
  never a successful empty run. Missing pages and failed rows remain partial.
- OpenAPI 3 JSON/YAML must match `info.version`. External references are inert.
  YAML aliases are rejected. Operation count uses the narrowed page budget.

Firecrawl's [status counters](https://docs.firecrawl.dev/api-reference/endpoint/crawl-get)
exclude failed scrapes. Its [errors endpoint](https://docs.firecrawl.dev/api-reference/endpoint/crawl-get-errors)
also filters some internal failure classes. Thus even an empty errors list cannot
certify complete coverage: otherwise clean Firecrawl results carry
`coverage_unknown` and `partial_failure`, including when mapped URLs all appear.
Direct discovery can still finish with `partial_reason=none` for its bounded
planned source set. [Paging guidance](https://docs.firecrawl.dev/features/crawl#paging-through-results)
permits stopping when a page has no new documents. These are package outcomes;
the daemon must not promote unknown coverage to a completed snapshot.

`byte_budget` defaults to 16 MiB (maximum 64 MiB), including expanded tar bytes.
Per-response ceiling: 8 MiB, reduced to 1 MiB per direct page and 2 MiB per spec.
A helper has a 256 MiB address space limit. Oversized responses, cursors and output
fail explicitly. A partial result requires usable content. No model or Store calls.

## Local protocol checks

From the workspace root, with `BLOOD_DB` set to an isolated store:

```sh
blood test packages/ingest/acquire
blood build --release acquire_probe.main -o "$TMPDIR/acquire-probe"
/usr/bin/python3 -B packages/ingest/acquire/probe/integration.py "$TMPDIR/acquire-probe"
/usr/bin/python3 -B packages/ingest/acquire/probe/outcomes.py "$TMPDIR/acquire-probe"
/usr/bin/python3 -B packages/ingest/acquire/probe/checkpoints.py "$TMPDIR/acquire-probe"
/usr/bin/python3 -B packages/ingest/acquire/probe/edges.py "$TMPDIR/acquire-probe"
```

The Python harness binds only loopback, runs the compiled Blood client, checks
requests and results, and closes the fixture service. It needs no live provider.
