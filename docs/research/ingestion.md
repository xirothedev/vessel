# Ingestion research: source types, Firecrawl, and field extraction

- Ticket: [#3](https://github.com/xirothedev/vessel/issues/3)
- Date: 2026-12-26
- Scope: Vessel v1 ingestion (`packages/ingest`)
- Status: research complete; recommendation; key points superseded by later ADRs

> Supersession note (2026-12-27): Later decisions take precedence over parts of this research. ADR-0003 makes MCP v1 read-only; ADR-0005 extends the coalescing key with tenant scope, replaces fixed caps with resource-budget scheduling, makes explicit cancellation terminal `cancelled` (committed pages remain a partial snapshot with a reason), and reserves terminal `partial` for early-stop/profile rules or partial failures.

## Executive recommendation

Vessel v1 should use five source types with one normalization pipeline:

1. **Package registry metadata** for canonical package identity, versions, release
   dates, and docs/repository links.
2. **Documentation sites** for public HTTP(S) docs, using `llms.txt` and sitemaps
   first, then the self-hosted Firecrawl engine for bounded crawl and scrape.
3. **Git repositories** pinned to a ref (tag, branch, or commit), read from a
   tarball archive or shallow clone.
4. **OpenAPI specifications** parsed deterministically from a URL, upload, or
   repository file.
5. **Local directories and archives** for self-hosted/CLI use only, with explicit
   roots and no Firecrawl dependency.

Use the self-hosted Firecrawl engine as the **crawler adapter for public HTTP(S)
documentation sites**, not as the metadata registry, not as the version resolver,
and not as an LLM extractor. The current self-hosted stack has authentication off
and no configured LLM, so Vessel must keep Firecrawl on a trusted network and do
version, date, section, and OpenAPI extraction deterministically in Vessel code.

Keep Context7-compatible slash library IDs (`/org/project`, optional
`/org/project/version`) and MCP argument names where practical. Use the
Context7 and probelabs/docs-mcp findings as behavioral references only. The map
notes that Vessel must not clone or refactor either repository
([Vessel map #1](https://github.com/xirothedev/vessel/issues/1)).

## Source-type taxonomy

| Source type                | Locator examples                                                | Discovery inputs                                                       | Version signal                                        | Release date signal                                                                   | Vessel v1 role                               |
| -------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------- | -------------------------------------------- |
| Package registry           | npm package name, PyPI project, crates.io crate, Go module path | Registry metadata endpoint; package manifest                           | Selected registry version; dist-tag or newest version | Registry publish timestamp                                                            | Canonical identity and version/date source   |
| Documentation site         | Base docs URL, versioned docs URL, `llms.txt` URL               | `robots.txt`, sitemap, `llms.txt`, Firecrawl `/v2/map`, scoped links   | Requested version, URL path, docs version selector    | Usually null; use registry or Git. `lastmod` is content update time, not release date | Human docs content via Firecrawl             |
| Git repository             | Git URL plus tag, branch, or commit SHA                         | GitHub archive, shallow clone, Git host API                            | Ref tag, manifest version, release tag                | Release `published_at` or tag/commit time                                             | Docs, changelogs, manifests, OpenAPI files   |
| OpenAPI specification      | Spec URL, uploaded file, repo file                              | `llms.txt` links, docs links, repo file names, common well-known paths | `info.version` candidate                              | Not reliable in the spec; use source context                                          | Deterministic API reference index            |
| Local directory or archive | Filesystem path or uploaded archive                             | File walk with ignore rules and extension allowlist                    | Manifest or frontmatter; optional ref metadata        | File metadata or manifest date, marked low trust                                      | Trusted local and self-hosted ingestion only |

### Documentation site discovery

Use this order so Vessel spends the fewest requests:

1. Fetch `/robots.txt` and read `Sitemap:` directives. Robots rules apply to
   crawlers; Firecrawl respects `robots.txt` by default. The robots standard is
   [RFC 9309](https://www.rfc-editor.org/rfc/rfc9309).
2. Fetch `/llms.txt` and any more-specific subpath `llms.txt`. The llms.txt
   proposal defines a Markdown file with an H1 title, blockquote summary, and links
   to LLM-friendly pages; it also recommends `rel="alternate" type="text/markdown"`
   and `rel="describedby"` links ([llms.txt proposal](https://llmstxt.org/)).
   Firecrawl's docs show a practical example: `https://docs.firecrawl.dev/llms.txt`
   lists a version group and direct OpenAPI spec links.
3. Resolve `llms.txt` links first. Prefer explicit Markdown URLs when the site
   publishes them. If the Markdown is usable, store it directly and avoid redundant
   HTML scraping.
4. Read sitemaps. The sitemap protocol covers sitemap indexes, `lastmod`, the
   50,000-URL and 50 MB uncompressed limits, and indexing through `robots.txt`
   ([sitemap protocol](https://www.sitemaps.org/protocol.html)). Use `lastmod` as
   `last_modified` content metadata, not as the library release date.
5. Use Firecrawl `POST /v2/map` with `sitemap: "only"` or `"include"` to
   discover URL candidates. Filter candidates deterministically in Vessel.
6. Run a bounded Firecrawl crawl or targeted scrapes only for selected pages.
   Set `includeSubdomains: false`, `allowSubdomains: false`, and
   `allowExternalLinks: false` explicitly when the source is a docs root.

Example primary evidence: `https://docs.firecrawl.dev/robots.txt` exposes
`Sitemap: https://docs.firecrawl.dev/sitemap.xml`; its sitemap contains
`<lastmod>` values; and its `llms.txt` links to versioned docs pages and
`/api-reference/v2-openapi.json`. These are discovery inputs, not trust
assertions.

### Git repository discovery

- Pin every ingestion run to a resolved commit SHA. Store the requested ref and
  the resolved SHA, and never treat a moving branch as an immutable version.
- Prefer an archive tarball for one-shot ingestion when the host supports it; use
  a shallow clone when periodic updates or Git history metadata is needed.
- Inspect a bounded path set: `README*`, `docs/`, `documentation/`,
  `website/docs/`, changelog/release files, package manifests, docs version
  manifests, and OpenAPI files.
- Read releases and tags from the Git host API when available. GitHub documents
  release objects with tags and `published_at`
  ([GitHub releases REST API](https://docs.github.com/en/rest/releases/releases)).
  Fall back to tag commit or tagger timestamps only when release metadata is
  absent, and record which timestamp field was used.
- Apply ignore rules for `.git`, `node_modules`, build outputs, test snapshots,
  binaries, and media. Enforce path depth, file count, and byte limits.

### Package registry discovery

Registry adapters should return one normalized package record and version list.
The adapter reads version and publish time first, then follows repository and
documentation links into the docs-site or Git adapters.

Observed on 2026-12-26:

| Registry  | Endpoint                                             | Fields observed                                                                                         |
| --------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| npm       | `https://registry.npmjs.org/is-number`               | `dist-tags.latest`, `versions`, `time.created`, per-version `time[version]`                             |
| PyPI      | `https://pypi.org/pypi/requests/json`                | `info.version`, `info.requires_python`, `info.project_urls`, `releases[version][].upload_time_iso_8601` |
| crates.io | `https://crates.io/api/v1/crates/serde`              | `crate.newest_version`, `crate.updated_at`, `versions[].num`, `versions[].created_at`                   |
| Go proxy  | `https://proxy.golang.org/golang.org/x/text/@latest` | `Version`, `Time`, `Origin.VCS`, `Origin.URL`, `Origin.Hash`, `Origin.Ref`                              |

References: npm registry metadata documentation
([npm/registry](https://github.com/npm/registry/blob/main/docs/responses/package-metadata.md)),
PyPI JSON API ([PyPI docs](https://docs.pypi.org/api/json/)), crates.io API
([crates.io API](https://crates.io/data-access)), and Go module proxy protocol
([Go reference](https://go.dev/ref/mod#goproxy-protocol)).

The local Grounded docs stack has adapters for 11 ecosystems: npm, PyPI, Cargo,
Go, Maven/Gradle, RubyGems, NuGet, Composer, Hex, Pub, and SwiftPM
(`/home/xiro/workspace/hub/infra/homelab/stacks/docs-mcp-server/shared/sources/`).
That is a useful adapter map for Vessel, but Vessel v1 does not need all 11 on
day one. Start with a narrow adapter contract and the ecosystems with the highest
demand; add adapters without changing the normal form.

### OpenAPI specification discovery

OpenAPI specs can arrive by explicit URL, upload, repo file, or a link found in
`llms.txt` or HTML. Scan for root keys `openapi` or `swagger` before trusting a
file name. Common names are `openapi.json`, `openapi.yaml`, `openapi.yml`,
`swagger.json`, and `swagger.yaml`; common web paths include `/openapi.json`.
Do not probe many paths blindly; use links first and a small bounded probe list.

OpenAPI 3.1 defines `openapi`, `info` (`title`, `version`, `description`),
`servers`, `paths`, `webhooks`, `components`, and `security`
([OpenAPI 3.1.0](https://spec.openapis.org/oas/v3.1.0.html)). The Petstore
sample shows the practical shape: `openapi: "3.0.4"`, `info.version: "1.0.27"`,
`servers: ["/api/v3"]`, 13 paths, tags, and operation IDs
([Petstore spec](https://petstore3.swagger.io/api/v3/openapi.json)).

Parse JSON and YAML with a deterministic parser. Resolve internal `$ref` values
by default. Reject or require an explicit allowlist for external `$ref` URLs to
avoid a second unbounded crawl. Set size, nesting, and operation-count caps.

## Firecrawl self-hosted findings

### Deployment observed

The homelab stack runs the Firecrawl Docker Compose stack on xiroserver and binds
the API to loopback `127.0.0.1:3006`
(`/home/xiro/workspace/hub/infra/homelab/stacks/firecrawl/compose.yaml`). The
Compose stack includes API, Playwright, Redis, RabbitMQ, PostgreSQL queue, and an
optional FoundationDB service. The API has `USE_DB_AUTHENTICATION=false` and the
local README states that the API has no Firecrawl bearer-key check; keep it on
loopback and put remote access behind Cloudflare Access
(`/home/xiro/workspace/hub/infra/homelab/stacks/firecrawl/README.md`).

The running container reported build commit
[`f3149aa88cb3b62b6b6851cbf3863c927a357c3f`](https://github.com/firecrawl/firecrawl/commit/f3149aa88cb3b62b6b6851cbf3863c927a357c3f)
(2026-12-21). The Compose comment says it was based on `v2.11.886`; the image is
digest-pinned. The source paths below cite that build commit. This version
mismatch in the Compose comment is an infrastructure cleanup item.

Live checks on 2026-12-26 confirmed:

- `POST /v2/scrape` works with no `Authorization` header and also accepts a bogus
  bearer token, matching the local README.
- `POST /v2/crawl` starts a job without an `Authorization` header.
- `POST /v2/map` returns synchronously with `links`, plus an `id` field. The
  `id` is not a pollable map job: `GET /v2/map/:id` returns `404`.
- Scraping a public docs page returned `{ success, data: { markdown, links,
metadata } }`; metadata included `title`, `statusCode`, `sourceURL`,
  `contentType`, `language`, `scrapeId`, and `proxyUsed`.
- A request for the `json` format returned `LLM_NOT_CONFIGURED`: the local stack
  has empty `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `MODEL_NAME`, and
  `OLLAMA_BASE_URL`, so LLM-backed extraction is unavailable.
- The self-hosted deployment blocked a target URL that resolved to a private or
  internal address. Do not use Firecrawl for loopback, private-network, or local
  filesystem sources.

The upstream self-hosting guide says the default stack includes core scrape,
crawl, map, and search routes, requires an OpenAI-compatible provider or Ollama
for LLM-backed extraction, and does not include Fire-engine anti-bot behavior;
screenshots and page actions are not available in the default stack
([Firecrawl self-hosting guide](https://docs.firecrawl.dev/contributing/self-host)).

### API surface and limits relevant to Vessel

Source checked at Firecrawl commit `f3149aa88cb3b62b6b6851cbf3863c927a357c3f`:

- **Routes**: `POST /v2/scrape`, `GET /v2/scrape/:jobId`, `POST /v2/map`,
  `POST /v2/crawl`, `GET /v2/crawl/:jobId`, `DELETE /v2/crawl/:jobId`,
  `GET /v2/crawl/:jobId/errors`, `GET /v2/crawl/ongoing`, and
  `GET /v2/crawl/:jobId` WebSocket; batch scrape and parse routes also exist
  ([routes/v2.ts](https://github.com/firecrawl/firecrawl/blob/f3149aa88cb3b62b6b6851cbf3863c927a357c3f/apps/api/src/routes/v2.ts#L193)).
  Vessel v1 needs only scrape, map, crawl status, crawl cancel, and crawl errors.
- **Scrape schema**: `url` is required. `formats` defaults to `markdown`.
  Supported formats include `markdown`, `html`, `rawHtml`, `rawBase64`, `links`,
  `images`, `emails`, `phoneNumbers`, `summary`, `json`, `screenshot`,
  `attributes`, `parse`, `question`, `query`, and `network`.
  `onlyMainContent` defaults to `true`; `timeout` must be at least 1000 ms;
  `waitFor` accepts 0-60,000 ms; `removeBase64Images` and `blockAds` default to
  `true`; `proxy` is `basic` or `auto`
  ([types.ts](https://github.com/firecrawl/firecrawl/blob/f3149aa88cb3b62b6b6851cbf3863c927a357c3f/apps/api/src/controllers/v2/types.ts#L846)).
  Vessel should use `formats: ["markdown", "links"]`, `onlyMainContent: true`,
  and `proxy: "basic"` for self-hosted documentation crawls.
- **Map schema**: `sitemap` is `only`, `include`, or `skip` (default
  `include`); `ignoreQueryParameters` defaults to `true`;
  `includeSubdomains` defaults to `true` in the API schema, so Vessel must set
  it to `false`; `limit` defaults to 5000 and has a hard maximum of 100,000 in
  this build
  ([types.ts](https://github.com/firecrawl/firecrawl/blob/f3149aa88cb3b62b6b6851cbf3863c927a357c3f/apps/api/src/controllers/v2/types.ts#L1313)).
  The cloud guide describes a lower default limit; treat the self-hosted schema as
  authoritative for this deployment.
- **Crawl schema**: defaults include `limit: 10_000`,
  `deduplicateSimilarURLs: true`, `ignoreQueryParameters: false`,
  `allowExternalLinks: false`, `allowSubdomains: false`,
  `ignoreRobotsTxt: false`, and `sitemap: "include"`. `delay` is in seconds and
  must be positive and at most 60 seconds. `includePaths` and `excludePaths`
  accept path regex patterns; cloud docs cap each at 1,000 patterns of 2,000
  characters
  ([types.ts](https://github.com/firecrawl/firecrawl/blob/f3149aa88cb3b62b6b6851cbf3863c927a357c3f/apps/api/src/controllers/v2/types.ts#L1225),
  [crawl reference](https://github.com/firecrawl/firecrawl-docs/blob/main/features/crawl.mdx)).
- **Crawl status and cancellation**: create returns `{ success, id, url }`.
  Status responses expose progress fields such as `status`, `completed`,
  `total`, `current`, `data`, `creditsUsed`, `createdAt`, `completedAt`,
  `expiresAt`, and `success`. Cancellation returns `{ status: "cancelled" }`
  ([crawl-cancel.ts](https://github.com/firecrawl/firecrawl/blob/f3149aa88cb3b62b6b6851cbf3863c927a357c3f/apps/api/src/controllers/v2/crawl-cancel.ts)).
  Treat `creditsUsed` as informational only on self-hosted; do not build billing
  logic on it.
- **Sitemap and dedupe internals**: sitemap cache age is 7 days
  ([crawler.ts](https://github.com/firecrawl/firecrawl/blob/f3149aa88cb3b62b6b6851cbf3863c927a357c3f/apps/api/src/scraper/WebScraper/crawler.ts#L38));
  a crawl currently has a source limit of 20 sitemaps
  ([scrape-worker.ts](https://github.com/firecrawl/firecrawl/blob/f3149aa88cb3b62b6b6851cbf3863c927a357c3f/apps/api/src/services/worker/scrape-worker.ts#L1368));
  URL visits use Redis sets and URL permutations when
  `deduplicateSimilarURLs` is enabled
  ([crawl-redis.ts](https://github.com/firecrawl/firecrawl/blob/f3149aa88cb3b62b6b6851cbf3863c927a357c3f/apps/api/src/lib/crawl-redis.ts#L961)).
  This is URL-level dedupe within one crawl job, not content-level dedupe across
  pages or runs.
- **Rate limits and capacity**: cloud plans have per-endpoint requests-per-minute
  limits ([Firecrawl rate limits](https://github.com/firecrawl/firecrawl-docs/blob/main/rate-limits.mdx)),
  but the self-hosted local stack disables DB auth and does not provide Firecrawl
  cloud plan controls. Its Compose limits set `NUM_WORKERS_PER_QUEUE=8`,
  `CRAWL_CONCURRENT_REQUESTS=10`, `MAX_CONCURRENT_JOBS=5`, and
  `BROWSER_POOL_SIZE=5`; the API container is limited to 4 CPUs and 8 GB, and
  Playwright to 2 CPUs and 4 GB
  (`/home/xiro/workspace/hub/infra/homelab/stacks/firecrawl/compose.yaml`).
  Vessel should still enforce its own smaller crawl budget and disk/network limits.
- **Cloud-only or optional features**: search needs SearXNG settings, LLM formats
  need an OpenAI-compatible provider or Ollama, and Fire-engine-dependent
  screenshots/actions/anti-bot are absent from the default stack. Do not make
  v1 correctness depend on those features. The cloud docs also mention
  `ignoreRobotsTxt` as an enterprise option; Vessel should leave robots
  enforcement enabled.

### Authentication and deployment boundary

Self-hosted authentication is **off** in the homelab stack. Requests succeed from
loopback without a key, and a bogus bearer token is ignored. Remote access is
expected behind Cloudflare Access and an SSH tunnel or authenticated service
token, not a public listener
(`/home/xiro/workspace/hub/infra/homelab/stacks/firecrawl/README.md`). The
upstream quickstart explicitly treats authentication-off as a trusted-network
quickstart and not a production architecture
([self-host guide](https://docs.firecrawl.dev/contributing/self-host)).

Vessel must therefore:

- send requests only to a configured base URL, defaulting to a trusted loopback
  or private service URL;
- treat any bearer header as optional and pass it only from deployment config;
- never log or store credentials in source records;
- rely on network policy for protection when the local deployment has auth off;
- expect self-hosted-only endpoints such as `/v2/team/credit-usage` to be
  missing (the CLI status call returned `404` on this deployment).

## Conservative crawl profiles

Do not use Firecrawl's greedy defaults (`limit: 10_000`, broad domain scope,
subdomains, unlimited depth) for library ingestion. Start with a small profile
and require an explicit escalation.

| Parameter                               | Vessel default profile                                     | Rationale                                                 |
| --------------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------- |
| `limit`                                 | 100 pages per version; hard cap 500 with explicit override | Bounds cost and crawl time; avoids the 10,000 default     |
| `maxDiscoveryDepth`                     | 2                                                          | Keeps discovery near the docs root and version tree       |
| `sitemap`                               | `include` for crawl; use `only` for initial map discovery  | Prefer sitemap discovery, then fill gaps only when needed |
| `includePaths`                          | Anchored docs/version prefix, for example `^/docs/v2(/     | $)`                                                       | Excludes blog, pricing, login, marketing pages |
| `excludePaths`                          | Targeted auth, search, admin, and unrelated sections       | Keep patterns small and reviewable                        |
| `ignoreQueryParameters`                 | `true`                                                     | Prevents duplicate variants of the same page              |
| `deduplicateSimilarURLs`                | `true`                                                     | Keeps Firecrawl URL permutation dedupe                    |
| `allowSubdomains` / `includeSubdomains` | `false`                                                    | Avoid accidental subdomain expansion                      |
| `allowExternalLinks`                    | `false`                                                    | Prevent one-hop external crawling                         |
| `crawlEntireDomain`                     | `false`                                                    | Stay under the documentation root                         |
| `delay`                                 | 1 second                                                   | Politeness; forces concurrency 1 per Firecrawl docs       |
| `maxConcurrency`                        | 1 (or omit when delay is set)                              | Keeps resource use predictable                            |
| `scrapeOptions.formats`                 | `["markdown", "links"]`                                    | Enough for normalization; no LLM format                   |
| `scrapeOptions.onlyMainContent`         | `true`                                                     | Removes navigation and chrome                             |
| `scrapeOptions.timeout`                 | 20,000-30,000 ms                                           | Avoid stuck pages without waiting forever                 |
| `ignoreRobotsTxt`                       | `false`                                                    | Respect site policy and robots rules                      |

Recommended workflow per documentation source:

1. Resolve the source root and version prefix.
2. Run a capped `/v2/map` (for example `limit: 1000`, `sitemap: "only"`,
   `includeSubdomains: false`, `ignoreQueryParameters: true`).
3. Filter and canonicalize URLs deterministically in Vessel. Prefer explicit
   Markdown links from `llms.txt` or sitemap entries matching the target version
   path.
4. Scrape selected pages directly when the candidate set is small; otherwise start
   one bounded crawl with the profile above.
5. Poll crawl status and persist completed pages incrementally. Enforce a wall
   clock budget (for example 5 minutes per version) and cancel with
   `DELETE /v2/crawl/:id` when the page budget, time budget, or early-stop rule
   fires. Mark the result `partial` with a reason; explicit operator
   cancellation ends terminal `cancelled` with committed pages retained as a
   partial snapshot per ADR-0005.

Early-stop rules:

- page budget reached, or every selected URL has been processed;
- active crawl wall-clock budget reached (queue wait is bounded by admission controls; see ADR-0005);
- a consecutive-failure rate crosses the configured threshold (for example 50%
  failed pages);
- content saturation: after a minimum sample, the rolling ratio of new content
  hashes to fetched pages falls below a threshold; this often means a redirect,
  version alias, or repeated docs template;
- repeated redirects to an already-ingested canonical URL;
- profile cap or early-stop rule (terminal `partial`); explicit operator cancellation is handled as terminal `cancelled` per ADR-0005.

## Deduplication and idempotency

Deduplicate in layers, before chunking and embedding:

1. **Job-level coalescing**: one active ingestion job per
   `(tenant_scope, library_id, source_locator, version_or_ref, profile)`
   (tenant scope added by ADR-0005). Reuse an active job
   instead of starting a second one. The local Grounded docs proxy already does
   this for auto-index jobs
   (`/home/xiro/workspace/hub/infra/homelab/stacks/docs-mcp-server/ARCHITECTURE.md`).
2. **URL canonicalization**: normalize scheme, host case, `www`, default ports,
   trailing slash, duplicate slashes, fragments, tracking query parameters, and
   query parameter order. Keep the original URL in provenance.
3. **Content hash**: hash normalized Markdown/text after removing frontmatter
   noise and boilerplate. Store `content_hash` and a normalized locator hash.
4. **Cross-source dedupe**: `llms.txt`, sitemap, registry docs link, Git docs
   files, and Firecrawl crawl results can all point at the same page. Keep the
   highest-quality representation and record aliases.
5. **Cross-version dedupe**: do not silently merge versions. If two version roots
   have identical content, store both versions and link them as
   `content_equivalent_to` so version queries remain correct.
6. **OpenAPI dedupe**: hash the normalized spec and use
   `(method, path, operationId)` fingerprints. Store operation aliases when the
   spec changes only metadata.

Firecrawl gives URL-level dedupe inside a crawl and reports `expiresAt` for jobs;
Vessel must still own job coalescing, cross-run content hashes, version aliasing,
and refresh decisions. Conditional refresh can use `ETag`, `Last-Modified`, and
content hashes; a changed hash creates a new snapshot, while an unchanged hash
only updates `last_checked_at`.

## Extraction schema for Vessel v1

Use one provenance envelope and separate normalized records. The schema should be
independent of Firecrawl response fields.

### Common envelope

Every ingested object should carry:

- `id`, `kind` (`library`, `version`, `document`, `api_spec`, `api_operation`),
  `schema_version`
- `library_id` (slash ID such as `/org/project`), `version_id`
- `source_type` (`registry`, `docs_site`, `git`, `openapi`, `local_dir`)
- `source_locator` (URL, repo URL plus ref, registry coordinate, or path) and
  `canonical_locator`
- `resolved_commit` or `registry_version` when available
- `fetcher` and `extractor` identifiers plus extractor version
- `fetched_at`, `last_modified`, `content_hash`, `etag`
- `extraction_warnings[]`, `confidence` (`high`, `medium`, `low`)
- `raw_record_uri` or inline raw source reference for traceability

### Library and version records

`LibraryRecord`:

- `library_id`, `name`, `aliases[]`, `ecosystem`, `package_name`
- `registry_url`, `repository_url`, `docs_base_url`, `homepage_url`
- `latest_version_id`, `versions[]`
- `source_ids[]`

`VersionRecord`:

- `version_id`, `library_id`, `version` (raw string), `version_normalized`
  (semver or ecosystem-normalized when possible), `is_latest`, `is_prerelease`
- `release_date` (ISO date or timestamp), `release_date_source`,
  `release_date_precision` (`date` or `instant`)
- `published_at`, `registry_ref`, `git_ref`, `resolved_commit`
- `docs_url`, `source_ids[]`, `content_hash_set`

Version precedence for v1:

1. Explicit user-requested version or ref.
2. Resolved registry version selected during resolution.
3. Documentation URL version segment or docs version selector that maps to the
   registry version.
4. Git tag or manifest version (`package.json`, `pyproject.toml`,
   `Cargo.toml`, `go.mod`, ecosystem manifest, or docs version manifest).
5. OpenAPI `info.version` as a version candidate when the source is an API spec.
6. Prose or heading mention only as a low-confidence fallback; do not invent a
   version from display labels such as `latest` or `next`.

Always store `version_source` and the raw string. A requested version and the
served or resolved version must both be recorded when they differ.

Release-date precedence:

1. Registry publish timestamp (npm `time[version]`, PyPI
   `upload_time_iso_8601`, crates.io `created_at`, Go proxy `Time`).
2. Git release `published_at`, then tag or commit time with the exact field
   recorded.
3. First-party structured release note date only when unambiguous.
4. Otherwise `null`. Never use crawl time, sitemap `lastmod`, HTTP
   `Last-Modified`, or file mtime as the library release date. Store those as
   `last_modified` or `fetched_at`.

### Document record

`DocumentRecord` for each normalized page or file:

- identity: `document_id`, `library_id`, `version_id`, `source_type`
- location: `canonical_url` or `relative_path`, `parent_url`, `depth`
- presentation: `title`, `description`, `language`, `markdown`, `headings[]`,
  `links[]`
- `documentation_section`: array of section path segments relative to the
  version root, plus `heading_path[]` and `breadcrumb[]` when available
- `page_kind`: `guide`, `reference`, `changelog`, `release_note`,
  `api_reference`, or `other`
- `version`: raw and normalized values plus `version_source`
- `release_date` and `release_date_source` only when the document carries a
  trustworthy version release date; otherwise null
- `content_hash`, `last_modified`, `last_modified_source`

How to derive `documentation_section`:

- For docs-site pages, remove the site root and version root from the URL path,
  then use the remaining path segments; add the heading hierarchy after the
  version root.
- For Git and local docs, use the relative directory path under the docs root
  plus frontmatter title or heading hierarchy.
- For OpenAPI operations, use `tags[]` plus the path; store the operation ID
  separately.
- Do not derive sections from prose with an LLM in v1. `onlyMainContent: true`
  removes navigation, so do not expect a sidebar breadcrumb unless the source
  provides structured metadata.

### OpenAPI records

`OpenAPIRecord`:

- `spec_id`, `library_id`, `version_id` (if resolvable), `source_locator`,
  `fetched_at`, `spec_hash`
- `spec_version` (`openapi` value such as `3.1.0` or `swagger` value)
- `info`: `title`, `version`, `description`, `license`
- `servers[]`, `tags[]`, `security_schemes[]`, `external_docs`
- `operations[]`: method, path, `operationId`, summary, description, tags,
  deprecated flag, parameter names and locations, request body media types and
  schema references, response status codes and schema references, security
  requirements
- `component_schema_names[]`, `unresolved_refs[]`, `extraction_warnings[]`

Keep the raw spec separately if the size cap allows it; otherwise store a hash
and a normalized operation index. `info.version` is a version candidate, not a
guaranteed package version. Release dates usually come from the repository tag or
registry, not from the OpenAPI document.

## Comparison: probelabs/docs-mcp and Context7

### probelabs/docs-mcp

Probelabs/docs-mcp is a single-content-source MCP search server. Configuration
supports one `includeDir` or one `gitUrl` with `gitRef` (default `main`)
([README](https://github.com/probelabs/docs-mcp/blob/main/README.md),
[config.js](https://github.com/probelabs/docs-mcp/blob/main/src/config.js)).
Behavior found in the source:

- With `autoUpdateInterval: 0`, it downloads a GitHub archive
  `https://github.com/{owner}/{repo}/archive/{ref}.tar.gz` and extracts it into
  `dataDir`.
- With `autoUpdateInterval > 0`, it performs a shallow clone
  (`--depth 1 --branch <ref>`) and periodically fetches and pulls updates
  ([index.js](https://github.com/probelabs/docs-mcp/blob/main/src/index.js)).
- It searches files under `dataDir` with Probe and exposes one configurable
  search tool; default ignore patterns are `node_modules`, `.git`, `dist`,
  `build`, and `coverage`.
- Build cleanup removes binaries/media and files over 100 KB by default; it has
  no registry adapter, version-bucket model, structured version/date/section
  extraction, crawl profiles, content-hash dedupe, or multi-library queue.
- Git ref is a checkout selector, not a library/version model. Refreshing pulls
  the branch and replaces content without explicit version snapshots.

Vessel should reuse the useful ideas (archive snapshots, shallow clone for
updates, ignore rules, simple local modes) but add the library registry,
versioned records, bounded crawl, provenance, dedupe, and job orchestration that
this design lacks.

### Context7

Context7 models documentation as libraries with slash IDs and optional versions.
Its public docs and admin docs show:

- Library IDs use `/org/project`, and a version can be pinned in the ID such as
  `/vercel/next.js/v16.2.9`; resolve-library-id returns available versions
  ([Context7 version pinning](https://github.com/upstash/context7/blob/master/packages/opencode/README.md)).
- Added sources include GitHub, GitLab, Bitbucket, other Git, website,
  `llms.txt`, and OpenAPI. The REST API has endpoints for adding repositories,
  OpenAPI URL/upload, `llms.txt`, websites, Confluence, and Notion; there is also
  a refresh endpoint
  ([Context7 API guide](https://github.com/upstash/context7/blob/master/docs/api-guide.mdx),
  [add library admin MCP](https://github.com/upstash/context7/blob/master/docs/howto/admin-mcp.mdx)).
- Context7 parses docs files such as `.md`, `.mdx`, `.rst`, `.txt`, `.adoc`,
  `.html`, and `.ipynb`, converts PDF and DOCX to text, and does not index raw
  source files when documentation is present
  ([adding libraries](https://github.com/upstash/context7/blob/master/docs/adding-libraries.mdx)).
- Context7 exposes documentation lookup through MCP tools and REST endpoints;
  the client can pass a version to `query-docs`. Vessel should record both the
  requested version and the served version in its own responses.

Comparison implications for Vessel:

- Adopt Context7's source taxonomy (Git, website, llms.txt, OpenAPI) and slash
  library/version identity, and keep MCP names such as `resolve-library-id` and
  `query-docs` compatible where useful.
- Keep Vessel local-first: support trusted local directories and direct Git
  snapshots without requiring a hosted indexing service.
- Store requested and served versions explicitly; never present a fallback
  version as an exact match.
- Keep Vessel's extraction deterministic and inspectable, unlike LLM-dependent
  extraction paths.

### Grounded docs-mcp-server evidence to design against

The local Grounded docs stack is useful prior art for queue and version rules,
but its defaults show the failure modes Vessel must avoid
(`/home/xiro/workspace/hub/infra/homelab/stacks/docs-mcp-server/ARCHITECTURE.md`):

- It resolves packages across 11 ecosystems and auto-indexes only when a library
  is missing; version buckets are created only when a versioned docs URL exists
  (for example docs.rs, javadoc.io, and pkg.go.dev), otherwise it indexes an
  unversioned latest bucket.
- The proxy deduplicates jobs by version/job state and adopts active jobs, but
  job states still include pending, accepted wait, rejected, ambiguous,
  unresolved, failed, and deadline cases. Vessel should have a smaller explicit
  job state machine and deterministic idempotency key.
- The scraper config defaults are not conservative: `maxPages: 1000`,
  `maxDepth: 3`, `maxConcurrency: 3`, `pageTimeoutMs: 5000`; the auto-index
  proxy caps at 400 pages, depth 3, concurrency 3
  (`/home/xiro/workspace/hub/infra/homelab/stacks/docs-mcp-server/config/docs-mcp-server/config.yaml`,
  `/home/xiro/workspace/hub/infra/homelab/stacks/docs-mcp-server/compose.yaml`).
  Vessel should default lower and require explicit escalation.
- Its network config blocks private networks by default, and file access uses
  `allowedRoots` with `followSymlinks: false` and `includeHidden: false`
  (`/home/xiro/workspace/hub/infra/homelab/stacks/docs-mcp-server/config/docs-mcp-server/config.yaml`).
  Adopt these safe defaults for Vessel's local and URL adapters.

## Vessel integration boundaries

- **`packages/ingest`** owns source adapters, normalization, extraction rules,
  dedupe, crawl budgets, and job coalescing. Firecrawl is an implementation
  detail behind a crawler boundary. Domain records in `packages/core` and shared
  contracts in `packages/contracts` must not expose Firecrawl response fields
  (`packages/ingest/GLOSSARY.md`, `GLOSSARY-MAP.md`, `README.md`).
- **Firecrawl adapter** talks HTTP to a configured base URL, uses scrape, map,
  and crawl status/cancel/error endpoints only, applies the bounded profile, and
  passes optional auth headers from deployment secrets. It must not depend on
  cloud credits, team endpoints, LLM formats, screenshots, or agents.
- **Registry, Git, OpenAPI, and local adapters** run in process or in the worker
  without Firecrawl. Enforce URL/host allowlists and SSRF checks for remote
  adapters, just as the self-hosted Firecrawl engine does for its targets.
- **Worker** owns queueing, fairness, job coalescing, resource-budget scheduling,
  polling, cancellation, retry, and statuses. API, CLI, web, and admin surfaces
  create/read jobs; MCP v1 is read-only per ADR-0003 and returns `preparing`
  when indexed data is not ready. No request path runs unbounded fetches.
- **Store** persists normalized records, raw Markdown/spec snapshots within size
  caps, hashes, provenance, and retry metadata. Search and embeddings consume
  only deduplicated normalized chunks.
- **Local directories** are a trusted-host feature. Do not accept arbitrary
  filesystem paths from the public HTTP API. Restrict to configured roots, reject
  symlink escapes, hide hidden files by default, and cap file size and count.
- **Resource gate**: the Vessel map targets 1 vCPU / 512 MB, while the Firecrawl
  stack requests 4 CPUs / 8 GB for the API and 2 CPUs / 4 GB for Playwright
  (`/home/xiro/workspace/hub/infra/homelab/stacks/firecrawl/compose.yaml`,
  [map #1](https://github.com/xirothedev/vessel/issues/1)). Firecrawl must be an
  external optional crawler service, not embedded in the Vessel process. A
  lightweight direct fallback for `llms.txt`, Markdown links, sitemap metadata,
  registry, Git, and OpenAPI paths keeps basic ingestion usable without it; an
  HTML crawl still needs a crawler sidecar.

## Open questions

1. Which package ecosystems must v1 support at launch: start with npm, PyPI,
   crates.io, and Go, or include Maven/NuGet/RubyGems in the first adapter set?
2. Is the 1 vCPU / 512 MB target measured without Firecrawl running, or must
   Vessel ship a small default crawler path that does not require the full
   Firecrawl stack? Decide the supported deployment topologies.
3. What is the version policy for docs sites that expose `latest`, `stable`,
   `next`, or `v2` without a registry-mapped semver? Store an unversioned
   latest record, or require an explicit mapping?
4. Should local directory ingestion be CLI/worker-only at first, or should admin
   upload an archive? Define the trust boundary and archive scan policy.
5. What size and operation caps apply to OpenAPI specs and external `$ref`
   resolution? Recommend internal-ref-only by default and explicit allowlisting.
6. What crawl budget should be the product default per version, and what is the
   operator override path? Recommend 100 pages default with a 500-page hard cap.
7. How should private documentation auth work for docs sites and Git hosts, and
   how are tokens scoped, rotated, and redacted from logs?
8. Should multilingual docs use one canonical language or per-language sections?
   Use hreflang/sitemap alternates and a configured default, but the product
   policy is open.
9. Should Vessel index raw source files when docs are missing, or only docs and
   OpenAPI? Context7 does not index raw source when docs exist; local/Git code
   search may be a separate mode if needed.

## Recommendation checklist

- [ ] Implement five source adapters: registry, docs-site (Firecrawl),
      Git, OpenAPI, and local-directory.
- [ ] Use Firecrawl only for public HTTP(S) docs scraping, mapping, bounded
      crawling, polling, cancellation, and errors.
- [ ] Keep self-hosted Firecrawl on a trusted loopback/private URL, and send
      optional auth headers from deployment config.
- [ ] Extract version and release date deterministically from registry/Git/docs
      signals; never use sitemap `lastmod` as release date.
- [ ] Parse OpenAPI deterministically with internal refs only by default.
- [ ] Apply the 100-page default profile, URL/content dedupe, job coalescing, and
      early-stop budgets.
- [ ] Store provenance, raw hashes, extractor versions, and partial status.
- [ ] Keep slash library IDs and Context7-compatible MCP argument shapes.
- [ ] Keep the resource boundary: Firecrawl is an external service, not part of
      the 1 vCPU / 512 MB core process.
