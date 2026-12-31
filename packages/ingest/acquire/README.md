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
`profile_early_stop`, `partial_failure` and `none`. Keep unindexed Git rows for
file listings only. Use `operation` and `fingerprint` for operation identity;
`spec_hash` covers canonical JSON. `provenance.content_hash` covers normalized text.
Absent dates are empty strings. `Error.code` is safe to log. Retry only if
`retryable` and queue policy permits. Never log request, cursor, or record data.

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
  robots rules, drops queries and fragments, and skips excluded sections. It stops
  after two consecutive failures or redirects, a 50% failure rate from four attempts,
  or at most 50% unique content from six attempts. Quick allows 10 pages/depth 1,
  default 100/2, deep 500/4 only with audited `deep` approval. Set `use_firecrawl`
  and `firecrawl` to select a trusted, network-isolated, no-auth v2 sidecar origin.
  Default performs sitemap map discovery first. The sidecar must enforce robots,
  redirect and public-only egress policy. Polling accepts only same-job continuation
  URLs; page caps, failure and saturation stops cancel unfinished crawls.
- OpenAPI 3 JSON/YAML must match `info.version`. External references are inert.
  YAML aliases are rejected. Operation count uses the narrowed page budget.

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
```

The Python harness binds only loopback, runs the compiled Blood client, checks
requests and results, and closes the fixture service. It needs no live provider.
