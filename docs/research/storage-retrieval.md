# Research: storage, retrieval, and local embeddings for Vessel v1

- Ticket: [#4](https://github.com/xirothedev/vessel/issues/4)
- Date: 2026-12-26
- Scope: Vessel v1 storage, retrieval, and optional local embeddings (`packages/store`, `packages/search`, `apps/worker`)
- Compiler/runtime: `blood 0.0.23 (#304e45c1, store vintage #ce5d0f30)`; Bun 1.5.0 (SQLite 3.54.1), Python 3.13.1, ONNX Runtime 1.32.0, sqlite-vec 0.1.9, llama.cpp build b13721
- Status: research complete; recommendation input for the storage decision

> **Bottom line:** Use one SQLite database in WAL mode as the source of truth and keep one
> deduplicated chunk table with an external-content FTS5 index (`detail=full`,
> `columnsize=1`, `porter unicode61`). Rank lexically with FTS5 `bm25()` and `snippet()`.
> Blood 0.0.23's pure-Blood `bsqlite` reads and writes this layout at low RSS, but it cannot
> call `bm25()`, `rank`, `snippet()`, or load vector extensions; v1 ranked search should
> therefore use stock SQLite behind a narrow FFI adapter unless Blood adds those functions.
> Ship FTS-first and make embeddings an optional worker/sidecar feature, never an API-process
> dependency. Measured FTS5 p95 was about 35 ms on 24k synthetic chunks. sqlite-vec brute force
> was 33 ms p95 at 24k float32 vectors and 137 ms at 100k. For local embeddings, llama.cpp
> `bge-small-en-v1.5` Q8_0 was the only measured runtime under 100 MB idle RSS (75 MB), with
> 31.5 ms query p95 and about 4.2 chunks/s indexing throughput. ONNX MiniLM and Model2Vec
> Python were faster but exceeded 100 MB RSS. Keep model inference out of the API process, and
> add vector ranking only after an evaluation shows it improves Vessel retrieval over BM25.

## Gates and method

The ticket asks for one design that meets Vessel's v1 gates for about 100 libraries:

| Gate              | Target                             | What this note checks                                        |
| ----------------- | ---------------------------------- | ------------------------------------------------------------ |
| Idle RSS          | <100 MB                            | Storage/FTS process and model process working-set RSS        |
| Cold start        | <1 s                               | Database open, model load, and representative startup probes |
| Query latency     | p95 <300 ms locally                | Warm FTS5/BM25, sqlite-vec KNN, and embedding-query paths    |
| Resource envelope | 1 vCPU / 512 MB for ~100 libraries | Single-thread runtimes, peak RSS, projected disk growth      |

The main synthetic corpus has **100 libraries × 40 pages × 6 chunks = 24,000 chunks**, each
about 180 words (~950 characters). I also generated 100k vector scale points to test how
brute-force vector search behaves beyond the nominal corpus ([corpus generator][bench-corpus]).
The measurements are local and synthetic: they are intended to compare options, not to predict
production relevance. Unless stated otherwise, queries are read-only and run against a warm
OS page cache; no concurrent writer was running. The machine was an 8-core/16-thread Intel
i7-11800H with Ubuntu 24.04. SQLite is single-threaded per connection; ONNX used one
intra-op and one inter-op thread; llama.cpp used `-t 1 -tb 1` with one slot. Neither OS CPU
affinity nor Python thread limits were forced, so treat Model2Vec throughput as optimistic
for a strict 1-vCPU host.

Measurement scripts are temporary local artifacts, not committed to Vessel:
[gen_fts.py][bench-corpus], [bench_fts.mjs][bench-fts], [bench_fts_snippet.mjs][bench-snippet],
[bench_vec.mjs][bench-vec], [bench_onnx.py][bench-onnx], [bench_m2v.py][bench-m2v],
[bench_llama.py][bench-llama], and [blood-fts-bench/main.blood][bench-blood]. Raw FTS results
are in [fts_bench_results.json][fts-results].

The recommendation also relies on primary documentation for SQLite FTS5, SQLite WAL,
sqlite-vec, ONNX Runtime, llama.cpp, the embedding model cards, and Blood 0.0.23.

## Measured results

### SQLite FTS5 storage and query cost

The FTS5 benchmark used the same chunks with five schema variants, 330 fixed queries (common
words, mid-frequency terms, rare terms, and two-word queries), prepared statements, a warm-up
pass, and `SELECT c.id, c.library_id, bm25(fts) AS score FROM fts JOIN chunks c ON c.id =
fts.rowid WHERE fts MATCH ? ORDER BY score LIMIT 10`. Times are milliseconds per query.

| FTS5 variant                        |      DB size |   p50 |    p95 |   Avg | Notes                                                           |
| ----------------------------------- | -----------: | ----: | -----: | ----: | --------------------------------------------------------------- |
| Content-bearing FTS5                | 89,726,976 B |  2.22 |  35.22 | 11.99 | Duplicates chunk text in FTS shadow content                     |
| External-content `content='chunks'` | 56,881,152 B |  2.35 |  35.47 | 12.47 | **Recommended:** one copy of text in `chunks`                   |
| Contentless `content=''`            | 56,881,152 B |  2.09 |  35.62 | 12.19 | Smallest, but cannot return column values and has update limits |
| External + `detail=column`          | 48,312,320 B | 11.06 | 290.42 | 95.50 | ~8x slower p95; loses phrase/offset detail                      |
| External + `columnsize=0`           | 56,594,432 B |  8.96 | 250.00 | 78.89 | ~7x slower p95; BM25 recomputes column sizes                    |
| External + BM25 + `snippet()`       |            — |  2.50 |  36.24 | 12.48 | Snippet added about 1 ms at p95                                 |

A repeat run varied by roughly 5–10%: baseline p95 stayed near 34–36 ms, while degraded
variants measured about 272–290 ms (`detail=column`) and 227–250 ms (`columnsize=0`).
Sizes are exact file sizes from the synthetic build. The external-content layout is about
32.8 MB (37%) smaller than content-bearing FTS5 on this corpus and still allows FTS5 to fetch
text for ranking/snippets from `chunks` ([FTS5 external content][fts5-doc], section 4.4.3).

FTS5's built-in `bm25()` returns a numerically smaller score for a better match; sorting
ascending puts the best matches first. It uses the token counts stored by `columnsize=1`;
setting `columnsize=0` forces on-demand token counting and explains the large latency
regression. `detail=column` removes term offsets needed for efficient phrase/instance
operations, and the docs note the slower fallback when this information is omitted
([FTS5 columnsize and detail][fts5-doc], sections 4.5–4.6, 5.1.1). Keep both defaults:
`detail=full` and `columnsize=1`.

Cold-open observations were comfortable but limited: a fresh Bun process opened the 56.9 MB
external DB and ran one BM25 query in about 34 ms with 23 MB RSS; the full 330-query workload
left the process at 29–51 MB RSS including the Bun runtime. Those numbers are a proxy for a
stock SQLite adapter, not a Blood API-process measurement. OS page cache was warm, so cold
disk I/O was not forced.

### sqlite-vec brute-force vector search

I installed `sqlite-vec==0.1.9` from npm/PyPI and loaded its `vec0` extension into Bun's
SQLite 3.54.1 ([package metadata][sqlite-vec-pkg]). Each table stored deterministic unit
vectors of dimension 384; 200 query vectors were run with `k=20` after warm-up. Times are
milliseconds. RSS includes the Bun process baseline and the extension.

| Vectors | Type            |       DB size |    p50 |    p95 |    Avg | RSS after warm-up |
| ------: | --------------- | ------------: | -----: | -----: | -----: | ----------------: |
|  24,000 | float32, cosine |  38,359,040 B |  32.02 |  33.29 |  32.13 |           40.4 MB |
|  24,000 | int8, cosine    |  10,010,624 B |  25.00 |  27.67 |  25.28 |           43.5 MB |
|  24,000 | bit             |   1,753,088 B |   1.70 |   2.67 |   1.86 |           38.7 MB |
| 100,000 | float32, cosine | 156,606,464 B | 133.51 | 137.35 | 133.78 |           32.9 MB |
| 100,000 | int8, cosine    |  40,853,504 B | 106.91 | 114.58 | 107.00 |           43.9 MB |
| 100,000 | bit             |   7,135,232 B |   6.54 |   8.19 |   6.71 |           31.6 MB |

Extension load time was 0.10–0.16 ms. Build times were sub-second to low single seconds for
the tested sizes (24k builds: 0.31–0.43 s; 100k int8: 1.58 s; 100k bit: 1.14 s). RSS fluctuates with
process allocator and page-cache state across runs; it includes Bun and does not measure the
extension in isolation.

The official sqlite-vec guide describes the extension as **currently brute-force only and meant
to run on small devices**; inspecting the installed v0.1.9 `vec0.so` also found full-scan
filter symbols only ([installed binary][sqlite-vec-so]). Binary quantization gives a 32× storage reduction in the guide, but it is lossy;
oversampling and rescoring are recommended when quality matters
([sqlite-vec binary quantization guide][sqlite-vec-bq], [kNN guide][sqlite-vec-knn]).
Metadata, partition-key, and auxiliary columns are supported; metadata columns accept only
simple predicates and are limited to 16, partition keys are limited to 4 and should have
hundreds of vectors per value to avoid oversharding
([vec0 features][sqlite-vec-vec0]). sqlite-vec is pre-v1 and its README warns to expect
breaking changes ([README][sqlite-vec-readme]).

For the nominal 24k-chunk corpus, even float32 brute force is about 33 ms p95, well inside
the 300 ms query gate. At 100k float32 vectors it is about 137 ms p95, still under the gate
on this machine but with less margin on slower 1-vCPU hardware. The bit and int8 results show
that a smaller candidate representation can be used later, but adding approximate indexes or
quantization before measuring real retrieval quality would add complexity without evidence.
Revisit ANN only if the corpus grows beyond about 100k vectors or real deployment p95 exceeds
the gate. Note that the nominal corpus is only 24k chunks; the 100k test is a scale probe.

### Local embedding runtimes

All models below ran on one CPU thread. “Load” is model session/server creation time after
interpreter imports; Python process RSS includes the Python interpreter and libraries.
“Batch” is the indexing path (multiple chunks per call), and “query” is a single-text
embedding request.

| Model / runtime                                                                | Artifact / dim                                                   | RSS summary                                                                                                            |                 Load |    Query p95 |                                                                                 Indexing throughput | Gate reading                                                           |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | -------------------: | -----------: | --------------------------------------------------------------------------------------------------: | ---------------------------------------------------------------------- |
| **ONNX Runtime + MiniLM-L6-v2**, `model_quantized.onnx` (int8), 1 thread       | 22,972,370 B; 384 dim; max 256 tokens                            | Import 58.8 MB; after load 109 MB; warm 117 MB; batch-32 RSS 339 MB with CPU arena; 235 MB / 377 MB peak without arena |             94–98 ms | 3.19–3.62 ms | 32 chunks × 221 tokens: 1,597 ms (20.0 chunks/s) with arena; 2,645 ms (12.1 chunks/s) without arena | Fast query, but >100 MB idle RSS; worker-only or skip                  |
| **llama.cpp server + bge-small-en-v1.5 Q8_0**, 1 thread, one slot, 512 context | 36,685,152 B; 384 dim; max 512 tokens                            | 75.1 MB RSS / 75.1 MB peak                                                                                             | ~124 ms to listening |     31.51 ms |                                             32 chunks × ~150 words: 7,665 ms median (4.17 chunks/s) | Only measured local model under 100 MB RSS; slow indexing              |
| **Model2Vec blink-8M** via Python 0.13.0, 1 thread                             | 30,720,088 B safetensors; 256 dim; static 30k vocab, 7.7M params | Before import 29.3 MB; import 37.3 MB; load 106.6 MB; warm 124.2 MB; batch peak 151.7 MB                               |       471 ms offline |     0.015 ms |                                                   64 × 180-word chunks in 0.5 ms (136,671 chunks/s) | Extreme speed, but Python process >100 MB and quality needs evaluation |
| Model2Vec potion-base-8M (for comparison)                                      | 30,236,760 B safetensors; 256 dim                                | Warm 122.4 MB; batch peak 149.5 MB                                                                                     |       558 ms offline |     0.019 ms |                                                                                     68,365 chunks/s | blink-8M's card says it fully supersedes potion at the same size       |

Model and configuration sources:

- **MiniLM:** 384-dimensional sentence embeddings, 6-layer BERT, 256-token maximum in its
  Sentence Transformers config; ONNX files include `model_quantized.onnx` at 22,972,370 B
  ([model card][minilm-card], [config][minilm-config], [sentence config][minilm-sbert-config],
  [ONNX files][minilm-onnx-files]). ONNX Runtime documents dynamic quantization and CPU
  thread controls ([quantization][ort-quant], [threading][ort-thread]); the benchmark set one
  intra-op and one inter-op thread, sequential execution, and compared CPU arena on/off.
- **BGE-small-en-v1.5:** 384-dimensional BERT with 12 layers, 512 position embeddings, CLS
  pooling; the GGUF repository provides a Q8_0 file measured locally at 36,685,152 B
  ([model card][bge-card], [config][bge-config], [sentence config][bge-sbert-config],
  [pooling config][bge-pooling], [GGUF repo][bge-gguf]). The benchmark used llama.cpp
  release build b13721 (`llama-server` version 1.2.0-dev) with `--embeddings`, one thread,
  one slot, and context 512. The server's `/v1/embeddings` endpoint is OpenAI-compatible and
  L2-normalizes pooled embeddings; `/embeddings` is the native pooled endpoint
  ([llama.cpp server docs][llama-server-readme], [release][llama-release]).
- **Model2Vec blink-8M:** static embedding table of 30,000 × 256 (7.7M parameters, 31 MB
  float32); its card recommends the native Rust `model2vec-rs` crate and reports MTEB(eng, v2)
  retrieval score 38.86, compared with 31.22 for potion-base-8M in the same table
  ([blink model card][blink-card], [potion card][potion-card], [model2vec-rs][model2vec-rs]).
  This is not directly comparable to every transformer model's MTEB version or to Vessel's
  corpus; it shows static retrieval quality is lower than the transformer-class options and
  must be evaluated before use.

The ONNX memory result is not just a model-size effect. The quantized model is only 23 MB,
but loading the runtime, tokenizer, weights, and session state brought the process from 58.8
MB to 109–117 MB before any batch. A 32-chunk batch with the CPU arena reached 339 MB RSS;
disabling the arena reduced steady RSS after the batch to 235 MB but raised peak to 377 MB
and slowed the batch. That fits inside the ticket's 512 MB envelope but not the 100 MB idle
gate, and it would be unsafe to share with the API process during large indexing jobs.

llama.cpp has a much smaller working set for the same task because it is a lean C/C++ server
loaded with a Q8_0 GGUF model: 75.1 MB RSS including the server, and model load to listening
was about 124 ms. Its query latency (31.5 ms p95) is comfortably below 300 ms, but indexing
throughput is low on one thread—about 4.2 chunks/s for 32 short chunks. At 24,000 chunks that
is roughly 96 minutes of pure embedding compute, so indexing must be a background worker job
with progress reporting and batching, not a synchronous API call. ONNX is about 5× faster
for indexing (20 chunks/s, about 20 minutes for 24k chunks) if the worker may use more memory.
Model2Vec's static path is dramatically faster, but only its Python process was measured;
`model2vec-rs` through FFI could reduce memory, but that integration and its retrieval quality
are unmeasured.

### In-process API vs worker or sidecar

Putting any of these runtimes in the API process would make the API's idle RSS and failure
domain depend on the embedding model:

- **ONNX in-process:** 109–117 MB warm RSS already exceeds the <100 MB idle gate; a batch
  can push peak to 339–377 MB. Runtime import also adds about 59 MB before the model loads.
- **llama.cpp in-process:** 75.1 MB RSS fits the memory number by itself, but adds model
  loading/lifecycle, a large native C++ dependency, and an HTTP server or FFI surface to the
  API. A model crash or runtime trap would take the API with it; two long-running processes
  also must fit the 512 MB envelope together.
- **Model2Vec Python in-process:** 106–124 MB warm RSS exceeds the idle gate and adds a Python
  runtime; a native FFI embedding library might be smaller, but that needs a separate probe.

A dedicated worker/sidecar is the safer boundary and matches Vessel's package layout: the
worker owns indexing and model jobs; the API and search path request text embeddings over a
local IPC/HTTP call when semantic retrieval is enabled. If the worker is unavailable, search
falls back to BM25. The worker can be stopped when embeddings are disabled, keeping the API
cold start and idle RSS independent of model size. For llama.cpp, bind the server to loopback
and supervise it as an optional child service; its own startup was about 124 ms in this probe.
The open question is whether the 100 MB gate applies to the API process alone or the whole
Vessel stack. llama.cpp (75 MB) plus a Blood process measured around 20 MB in the FTS-only
probe would be close to 100 MB; that must be measured with the real API and FFI SQLite adapter,
not assumed. ONNX and Model2Vec Python would exceed a whole-stack 100 MB idle budget if left
resident.

## Blood access: direct packages and FFI

Blood 0.0.23 can access SQLite directly through pure-Blood `pkg/bsqlite` and the typed
`pkg/sql/sqlite` layer, but the retrieval surface is narrower than stock SQLite:

| Capability                                                                                   | Pure-Blood access in 0.0.23 | Evidence / implication                                                                                                                                                                   |
| -------------------------------------------------------------------------------------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SQLite file read, WAL reads, SQL writes, foreign keys, triggers, views                       | **Yes** via `pkg/bsqlite`   | SQLite-format reader/WAL writer; normal triggers/views/foreign keys are supported ([bsqlite README][blood-bsqlite-readme])                                                               |
| FTS5 tables, external-content/contentless, `porter unicode61`, `columnsize=1`, `detail=full` | **Yes, limited**            | Only these FTS5 tokenizer/options are accepted; `prefix=` and other options fail; other virtual tables are refused on write                                                              |
| FTS5 `bm25()` auxiliary function                                                             | **No**                      | Probe returned `Error.Unsupported`                                                                                                                                                       |
| FTS5 `rank` ordering, `snippet()`, `highlight()`                                             | **No**                      | `ORDER BY rank` returned `Error.NotFound`; `snippet()`/`highlight()` failed SQL argument validation                                                                                      |
| Loadable SQLite extensions, `vec0` virtual tables                                            | **No**                      | `vec0` DBs are unreadable as virtual tables; `compat` is a C shim, not extension support ([bsqlite README][blood-bsqlite-readme])                                                        |
| `ANALYZE`, `PRAGMA optimize`, `EXPLAIN`, recursive CTEs                                      | **No**                      | README lists unsupported SQL; a benchmark DB with `sqlite_stat1` was refused for writer admission                                                                                        |
| WAL frame writes                                                                             | **Yes, capped**             | 262,144 frames per WAL generation (~1 GiB at 4 KiB pages); checkpoint when readers allow ([bsqlite README][blood-bsqlite-readme])                                                        |
| Embeddings / tokenizer / ML inference                                                        | **No**                      | No embedding runtime in the package catalog; `pkg/gguf` only reads GGUF metadata/tensor tables ([gguf README][blood-gguf])                                                               |
| BLAS vector math                                                                             | **Yes**                     | Pure-Blood `pkg/blas` has `sdot`, `sgemv`, `sgemm`; `pkg/blas/cblas` links native OpenBLAS/Accelerate through FFI ([BLAS README][blood-blas], [CBLAS README][blood-cblas])               |
| Markdown/code structure for chunking                                                         | **Mostly**                  | `pkg/md` has block/inline Markdown parsing and rendering; `pkg/tree_sitter` parses pre-extracted `.bstb` grammar tables ([md README][blood-md], [tree-sitter README][blood-tree-sitter]) |
| FFI to C libraries                                                                           | **Yes**                     | `extern service`, `ffi: Ffi`, `allow_ffi: true`; Clang 16+ builds C sources or links libs ([FFI guide][blood-ffi])                                                                       |

The pure-Blood probe built a release binary with `bsqlite` and opened the 56.9 MB
external-content FTS5 database read-only. Against the same 330-query list it ran
`SELECT rowid FROM fts WHERE fts MATCH ? ORDER BY rowid LIMIT 10` in 428 ms total, with
p50 0.141 ms, p95 5.13 ms, and avg 1.30 ms; opening the DB took 0.62 ms. The process used
19,972 KB (~19.5 MB) max RSS and 0.87 s wall including process startup and the warm-up pass
([probe source][bench-blood]). That proves pure-Blood can use FTS5 as a low-memory candidate
filter, but the query returns rowid order, not relevance order, because BM25/rank/snippet
are unavailable. A Vessel v1 ranker built on `bsqlite` would therefore have to implement
BM25/snippet in Blood over FTS5 candidates—additional tokenization and candidate scoring whose
latency and correctness were not measured here.

Two other Blood constraints matter for the storage decision:

1. **Do not mix SQLite engines on one file in one process.** The bsqlite README explicitly
   warns not to mix it with another SQLite engine on the same inode in the same process. If
   Vessel chooses stock SQLite for ranking/vector extensions, use stock SQLite consistently
   for that database (or isolate engines in separate processes, which still adds risk).
2. **FFI does not have an existing SQLite package binding.** Blood's FFI is capable, but the
   stock SQLite amalgamation/shared library and sqlite-vec extension must be bundled or linked,
   with `sqlite3_enable_load_extension`/extension support and per-platform packaging. A
   direct `bsqlite` path avoids that dependency; a stock SQLite FFI adapter needs a small
   implementation spike to measure binary size, RSS, and cold start in Blood itself.

The recommended split is therefore:

- **`packages/store`** owns schema/migrations, transactions, WAL checkpoints, and the storage
  contract. For v1, use **stock SQLite through a narrow FFI adapter** (FTS5 built in;
  sqlite-vec loaded only when vector indexing is enabled). Keep the Blood-facing repository
  interface independent of the C API so `bsqlite` can be revisited if Blood adds FTS5
  auxiliary functions or a stock-compatible extension path.
- **`packages/search`** owns query normalization, BM25 candidate retrieval, optional vector
  candidate retrieval, RRF fusion, snippets, and result shaping in Blood. It should not let
  raw user input become FTS5 syntax; parse user terms/phrases in Blood and bind it as a `?`
  parameter.
- **`apps/worker`** owns chunking work, optional embedding jobs, model-version changes, and
  reindexing. The API reads search results and requests query embeddings from the worker only
  when semantic search is enabled.

## Data layout recommendation

Use one SQLite database file per Vessel deployment (plus its `-wal`/`-shm` sidecars), with
WAL mode and short write transactions. WAL allows readers and a writer to proceed concurrently
on the same host, but all processes must share the same host/filesystem and long readers can
delay checkpoints ([SQLite WAL][wal-doc]). Let the worker be the only writer; API/search
connections should be read-only or `query_only`.

A representative layout:

```sql
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
PRAGMA busy_timeout = 5000;

CREATE TABLE libraries (
  id INTEGER PRIMARY KEY,
  canonical_id TEXT NOT NULL UNIQUE,   -- e.g. /org/project
  name TEXT NOT NULL
);

CREATE TABLE library_versions (
  id INTEGER PRIMARY KEY,
  library_id INTEGER NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  source_uri TEXT,
  ingested_at INTEGER NOT NULL,
  UNIQUE (library_id, version)
);

CREATE TABLE documents (
  id INTEGER PRIMARY KEY,
  library_version_id INTEGER NOT NULL REFERENCES library_versions(id) ON DELETE CASCADE,
  source_path TEXT NOT NULL,
  title TEXT,
  raw_hash TEXT NOT NULL,
  raw_text TEXT NOT NULL,              -- normalized snapshot; dedupe by raw_hash
  metadata_json TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE chunks (
  id INTEGER PRIMARY KEY,
  document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  ordinal INTEGER NOT NULL,
  heading_path TEXT NOT NULL,          -- e.g. "API > Auth > Retries"
  text TEXT NOT NULL,
  token_count INTEGER NOT NULL,
  content_hash TEXT NOT NULL,
  char_start INTEGER NOT NULL,
  char_end INTEGER NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  UNIQUE (document_id, ordinal)
);

CREATE VIRTUAL TABLE chunks_fts USING fts5(
  heading_path, text,
  content = 'chunks',
  content_rowid = 'id',
  tokenize = 'porter unicode61',
  detail = full,
  columnsize = 1
);

-- Keep the external-content index synchronized; see FTS5 §4.4.3.
CREATE TRIGGER chunks_ai AFTER INSERT ON chunks BEGIN
  INSERT INTO chunks_fts(rowid, heading_path, text)
  VALUES (new.id, new.heading_path, new.text);
END;
CREATE TRIGGER chunks_ad AFTER DELETE ON chunks BEGIN
  INSERT INTO chunks_fts(chunks_fts, rowid, heading_path, text)
  VALUES ('delete', old.id, old.heading_path, old.text);
END;
CREATE TRIGGER chunks_au AFTER UPDATE ON chunks BEGIN
  INSERT INTO chunks_fts(chunks_fts, rowid, heading_path, text)
  VALUES ('delete', old.id, old.heading_path, old.text);
  INSERT INTO chunks_fts(rowid, heading_path, text)
  VALUES (new.id, new.heading_path, new.text);
END;

CREATE INDEX chunks_document_ordinal ON chunks(document_id, ordinal);
```

The external-content FTS5 table is the key layout choice: the chunk text is stored once in
`chunks`, while FTS5 keeps the inverted index and docsize metadata. FTS5 needs the content
table for snippets and column values, so contentless FTS5 (`content=''`) is not a good fit
even though it has a similar size here; content-bearing FTS5 duplicates the text and was
about 32.8 MB larger on the measured corpus. Keep raw snapshots in `documents` within the
ingestion size caps; dedupe/reuse chunks by hash during ingestion.

For optional vectors, use a model metadata table plus either a `vec0` table (if the stock
SQLite FFI path is used) or a plain BLOB table (if a pure-Blood BLAS scan is prototyped):

```sql
CREATE TABLE embedding_models (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  revision TEXT NOT NULL,
  dim INTEGER NOT NULL,
  normalized INTEGER NOT NULL,
  tokenizer_revision TEXT,
  UNIQUE (name, revision)
);

-- Stock SQLite + sqlite-vec option (dimension fixed per table; model_id is metadata).
CREATE VIRTUAL TABLE chunk_embeddings USING vec0(
  chunk_id INTEGER PRIMARY KEY,
  model_id INTEGER,
  embedding FLOAT[384] distance_metric=cosine
);

-- Pure-Blood/BLOB fallback option (not benchmarked for latency).
CREATE TABLE chunk_embedding_blobs (
  chunk_id INTEGER NOT NULL REFERENCES chunks(id) ON DELETE CASCADE,
  model_id INTEGER NOT NULL REFERENCES embedding_models(id),
  dtype TEXT NOT NULL,                 -- e.g. f32-le
  vector BLOB NOT NULL,
  norm REAL,
  PRIMARY KEY (chunk_id, model_id)
);
```

`vec0` supports float32, int8, and bit columns, metadata/partition/auxiliary columns, and
cosine/L2 distance options. Metadata columns cannot have `NOT NULL`/`UNIQUE` constraints and
are limited to 16; a table also has a fixed vector dimension, so create a separate table or
rebuild when changing embedding dimension. Metadata predicates are limited, partition keys
can overshard if a value has too few vectors, and sqlite-vec is currently brute-force
([vec0 features][sqlite-vec-vec0], [kNN guide][sqlite-vec-knn], [binary quant][sqlite-vec-bq]).
The 24k float32 vector table added 38.4 MB in the probe (10.0 MB int8, 1.75 MB bit); at 24k
chunks this still leaves the combined store around 95 MB on disk, but embedding tables should
be optional/rebuildable and keyed by model revision. Store normalized vectors to make cosine
similarity a dot product, and recompute when `chunks.content_hash` or the model revision
changes.

Because WAL readers hold snapshots and can delay checkpointing, keep search transactions
short and let the worker checkpoint in small batches. If the pure-Blood `bsqlite` path is
chosen later, also account for its 262,144-frame WAL cap and avoid `ANALYZE`/stats tables
that fail writer admission. The measured 24k external-content store was 56.9 MB; do not
assume production docs fit exactly this synthetic size.

## Retrieval and hybrid ranking

### v1 lexical retrieval

Default to FTS-first:

1. Parse the user query in Blood into safe FTS5 terms/phrases; bind it as a parameter rather
   than concatenating raw input into `MATCH`.
2. Query `chunks_fts` with `bm25(chunks_fts)` in score order, joining `chunks` for source
   metadata, heading paths, and `snippet()` text. Return a bounded top-k (measure the exact k;
   10 was benchmarked; 20–50 may be a reasonable candidate pool for later fusion).
3. Apply library/version filters from the normalized tables, and verify the query plan and
   filtered latency in the stock SQLite FFI implementation. The benchmark measured unfiltered
   synthetic data, so filtered queries remain a validation item.
4. Use `porter unicode61` for English docs (stemming is English-specific in FTS5); use
   `unicode61` for non-English text. For code/API identifiers that need substring matching
   (for example `getUserById` or paths under `_tokens`), keep a separate optional
   `trigram` FTS5 table rather than making the primary index lose token behavior
   ([FTS5 tokenizers][fts5-doc], section 4.3).

The measured 35 ms p95 for BM25 on 24k chunks leaves large headroom under 300 ms. Keep
`detail=full` and `columnsize=1`: the “saved space” variants were 7–8× slower at p95 and
much closer to the gate.

### Optional vector candidates and RRF

For hybrid retrieval, run lexical and vector candidate retrieval separately, then fuse in
Blood with Reciprocal Rank Fusion (RRF):

```text
RRFscore(d) = sum over rankings r of 1 / (k + rank_r(d)),  k = 60
```

RRF requires no score calibration between BM25 and cosine distance, is simple to implement,
and the original paper found k=60 near-optimal and not critical; RRF outperformed Condorcet
Fuse and individual rankers in its experiments ([RRF paper][rrf-paper]). A practical flow is:

1. Get top-N BM25 chunks (with snippets) from FTS5.
2. If semantic search is enabled and the embedding worker is healthy, send the query to the
   worker, get its normalized vector, run sqlite-vec KNN (optionally per library/version
   filter) for top-N chunk ids, and reject stale model revisions.
3. Fuse both ranked lists with RRF (k=60), dedupe by chunk id, and hydrate the final top-k
   from `chunks`. Prefer lexical results on ties, and use snippets from the FTS row.
4. If the worker/model is unavailable, return the BM25 list. Semantic search is an optional
   capability; it must never block basic search or raise API idle RSS.

The vector candidate path is bounded by the measured brute-force costs: ~33 ms p95 at 24k
float32 vectors and ~137 ms at 100k. Running FTS (~35 ms) and vector search (~33 ms) in
sequence is still around 70 ms before hydration on this hardware, well below 300 ms, but run
the real combined path after choosing filters and candidate counts. If latency margin disappears
on slower hardware, binary/int8 candidates plus rescoring, library partitions, or a later ANN
extension are the natural levers; do not assume sqlite-vec v0.1.9 has ANN indexes.

## Chunking strategy

Use deterministic structure-aware chunking rather than fixed sliding windows alone:

- **Docs/Markdown:** split at heading boundaries and preserve the full heading path on every
  chunk (for example `API > Auth > Retries`), then split oversized sections at paragraph,
  list, or table boundaries. The heading path is separate metadata and is also indexed with the
  chunk so both lexical and vector retrieval see section context.
- **Chunk size:** use the chosen embedding model's limit as a hard cap. MiniLM-L6-v2's
  Sentence Transformers config caps at 256 tokens; BGE-small-en-v1.5 supports 512 tokens
  ([MiniLM config][minilm-sbert-config], [BGE config][bge-sbert-config]). A default near
  **256 model tokens** (roughly 170–220 English words) matches the benchmark corpus and fits
  MiniLM without truncation; allow up to 512 for BGE when a larger chunk improves context.
  Keep chunks small enough that a bad chunk cannot consume the whole retrieval budget.
- **Granularity evidence:** Dense X Retrieval found that the retrieval unit significantly
  affects retrieval and downstream results, with fine-grained proposition units outperforming
  passage-level units ([Dense X Retrieval][densex]). Full proposition extraction would add an
  LLM/dependency to ingestion; structure-aware sections and code/OpenAPI units are a
  deterministic v1 approximation. Keep a later experiment path for finer chunks.
- **OpenAPI:** make one chunk per operation from `paths` (method, path, summary, description,
  parameters, request body, responses) and include the tag/path heading context; the OpenAPI
  3.1 document defines `paths` and operation fields ([OpenAPI 3.1][openapi-spec]). Do not
  index a giant whole-spec chunk.
- **Code:** use existing Tree-sitter grammar tables to split by symbol/declaration where
  available; include qualified symbol name, file path, and signature in the heading/metadata.
  Keep code blocks intact when possible and cap by model tokens.
- **Overlap:** default to no overlap; it duplicates text and index size. If narrative sections
  split mid-argument, use a small sentence/paragraph overlap only after measuring recall; do
  not globally overlap tokens. Deduplicate exact chunk content by hash within a version.
- **Provenance:** store document/source path, library/version, character offsets, and heading
  path so results can cite and re-chunk deterministically. Re-chunk only when document hash or
  chunker version changes.

## Recommendation checklist

- [ ] **Storage:** one SQLite DB in WAL mode, foreign keys ON, one writer (worker) and
      read-only API/search connections; use stock SQLite through a narrow Blood FFI adapter for
      v1 ranked retrieval because `bsqlite` lacks BM25/rank/snippet and loadable extensions.
- [ ] **Layout:** normalized libraries/versions/documents/chunks metadata; one deduplicated
      `chunks` table; external-content FTS5 with `porter unicode61`, `detail=full`,
      `columnsize=1`; sync triggers; contentless and `detail=column`/`columnsize=0`
      rejected.
- [ ] **Retrieval:** FTS5 BM25 + snippets as the v1 default; safe query parsing; filters
      benchmarked; optional vector candidates fused with RRF (k=60) in Blood; degrade to BM25
      when the embedding worker is unavailable.
- [ ] **Embeddings:** optional worker/sidecar, never API-embedded; benchmark and eval candidate
      model quality; for the strict memory gate, start with llama.cpp `bge-small-en-v1.5`
      Q8_0 (75 MB RSS, 31.5 ms p95 query) and accept background indexing throughput
      (~4.2 chunks/s/thread), or use ONNX MiniLM in workers if higher throughput is worth the
      117 MB warm / 339–377 MB peak memory. Evaluate Model2Vec blink-8M/native `model2vec-rs`
      only if its retrieval quality passes Vessel's eval.
- [ ] **Chunking:** ~256-token default (up to 512 for BGE), heading paths, one OpenAPI
      operation per chunk, symbol-level code chunks via pre-extracted Tree-sitter grammars,
      no default token overlap, hash-based dedupe and provenance.
- [ ] **Validation before implementation:** build a minimal Blood FFI SQLite probe to measure
      binary size, cold start, RSS, and `load_extension`; benchmark filtered FTS + vector
      queries; run a real 100-library corpus; evaluate blink-8M/BGE-small relevance; test
      concurrent API reads with worker writes/checkpoints.

## Open questions

1. **Is the 100 MB idle-RSS gate per process or for the whole Vessel stack?** This determines
   whether an ONNX worker can stay resident when semantic search is enabled. Our measurements
   suggest keeping the model in a separate optional worker and stopping it when disabled.
2. **Is semantic retrieval part of v1, or optional after BM25?** If optional, FTS-first meets
   the query, RSS, cold-start, and disk expectations with the least implementation risk.
3. **Which model/language/revision is authoritative?** MiniLM and BGE are English-oriented;
   documentation sites may be multilingual. The model card/revision and re-embedding policy
   must be stored in `embedding_models`.
4. **Which vector storage path should Vessel own?** sqlite-vec via stock SQLite FFI is the
   measured route; a pure-Blood BLOB + BLAS scan or `model2vec-rs` FFI could reduce engine
   dependencies but needs an implementation probe.
5. **What indexing-time budget is acceptable?** On one thread, 24k chunks are roughly 20 min
   with ONNX MiniLM vs ~96 min with llama.cpp BGE; the product needs to decide whether that
   background delay is acceptable for initial ingest/upgrades.
6. **What are the real corpus size and growth expectations?** The 24k-chunk synthetic corpus
   is only a model of 100 libraries; if production reaches 100k+ chunks, re-benchmark filtered
   queries, FTS sizes, WAL checkpointing, and vector candidates on the actual 1-vCPU host.

## Sources

- [Vessel ticket #4][ticket-4], [Vessel README][vessel-readme], [store glossary][store-glossary],
  [search glossary][search-glossary]
- [Blood v0.0.23 repository][blood-repo], [package catalog][blood-pkg-catalog],
  [FFI guide][blood-ffi], [bsqlite README][blood-bsqlite-readme],
  [sql.sqlite README][blood-sqlite-readme], [Blood skill][blood-skill]
- [SQLite FTS5 documentation][fts5-doc] (tokenizers, external content, contentless,
  columnsize/detail, BM25, snippet, triggers), [SQLite WAL documentation][wal-doc],
  [SQLite load-extension API][load-ext-doc]
- [sqlite-vec repository][sqlite-vec-repo], [README][sqlite-vec-readme],
  [vec0 features][sqlite-vec-vec0], [kNN guide][sqlite-vec-knn],
  [binary quantization guide][sqlite-vec-bq], [installed package.json][sqlite-vec-pkg],
  [installed vec0.so][sqlite-vec-so]
- [MiniLM-L6-v2 model card][minilm-card], [config][minilm-config],
  [Sentence Transformers config][minilm-sbert-config], [ONNX files][minilm-onnx-files]
- [ONNX Runtime quantization documentation][ort-quant],
  [ONNX Runtime threading documentation][ort-thread],
  [ONNX Runtime memory documentation][ort-memory]
- [BGE-small-en-v1.5 model card][bge-card], [config][bge-config],
  [Sentence Transformers config][bge-sbert-config], [pooling config][bge-pooling],
  [BGE-small Q8_0 GGUF][bge-gguf]
- [llama.cpp server documentation][llama-server-readme], [llama.cpp release b13721][llama-release]
- [Model2Vec blink-8M card][blink-card], [potion-base-8M card][potion-card],
  [model2vec-rs][model2vec-rs]
- [Dense X Retrieval][densex], [Reciprocal Rank Fusion paper][rrf-paper],
  [OpenAPI 3.1.0][openapi-spec]
- Local measurement artifacts: [gen_fts.py][bench-corpus], [bench_fts.mjs][bench-fts],
  [bench_fts_snippet.mjs][bench-snippet], [fts_bench_results.json][fts-results],
  [bench_vec.mjs][bench-vec], [bench_onnx.py][bench-onnx], [bench_m2v.py][bench-m2v],
  [bench_llama.py][bench-llama], [blood-fts-bench/main.blood][bench-blood]

[ticket-4]: https://github.com/xirothedev/vessel/issues/4
[vessel-readme]: ../../README.md
[store-glossary]: ../../packages/store/GLOSSARY.md
[search-glossary]: ../../packages/search/GLOSSARY.md
[blood-repo]: https://github.com/anomalyco/blood/tree/f3fc22cb0beab5bef698feaf274a7d472deb61af
[blood-pkg-catalog]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/README.md
[blood-ffi]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/docs/guide/ffi.md
[blood-bsqlite-readme]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/bsqlite/README.md
[blood-sqlite-readme]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/sql/sqlite/README.md
[blood-gguf]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/gguf/README.md
[blood-blas]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/blas/README.md
[blood-cblas]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/blas/cblas/README.md
[blood-md]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/md/README.md
[blood-tree-sitter]: https://github.com/anomalyco/blood/blob/f3fc22cb0beab5bef698feaf274a7d472deb61af/pkg/tree_sitter/README.md
[blood-skill]: ../../.agents/skills/blood/SKILL.md
[fts5-doc]: https://www.sqlite.org/fts5.html
[wal-doc]: https://www.sqlite.org/wal.html
[load-ext-doc]: https://www.sqlite.org/c3ref/load_extension.html
[sqlite-vec-repo]: https://github.com/asg017/sqlite-vec/tree/v0.1.9
[sqlite-vec-readme]: https://github.com/asg017/sqlite-vec/blob/main/README.md
[sqlite-vec-vec0]: https://github.com/asg017/sqlite-vec/blob/main/site/features/vec0.md
[sqlite-vec-knn]: https://github.com/asg017/sqlite-vec/blob/main/site/features/knn.md
[sqlite-vec-bq]: https://github.com/asg017/sqlite-vec/blob/main/site/guides/binary-quant.md
[sqlite-vec-pkg]: /tmp/opencode/research-bench/node_modules/sqlite-vec/package.json
[sqlite-vec-so]: /tmp/opencode/research-bench/node_modules/sqlite-vec-linux-x64/vec0.so
[minilm-card]: https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2
[minilm-config]: https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/raw/main/config.json
[minilm-sbert-config]: https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/raw/main/sentence_bert_config.json
[minilm-onnx-files]: https://huggingface.co/Xenova/all-MiniLM-L6-v2/tree/main/onnx
[ort-quant]: https://onnxruntime.ai/docs/performance/model-optimizations/quantization.html
[ort-thread]: https://onnxruntime.ai/docs/performance/tune-performance/threading.html
[ort-memory]: https://onnxruntime.ai/docs/performance/tune-performance/memory.html
[bge-card]: https://huggingface.co/BAAI/bge-small-en-v1.5
[bge-config]: https://huggingface.co/BAAI/bge-small-en-v1.5/raw/main/config.json
[bge-sbert-config]: https://huggingface.co/BAAI/bge-small-en-v1.5/raw/main/sentence_bert_config.json
[bge-pooling]: https://huggingface.co/BAAI/bge-small-en-v1.5/raw/main/1_Pooling/config.json
[bge-gguf]: https://huggingface.co/ggml-org/bge-small-en-v1.5-Q8_0-GGUF
[llama-server-readme]: https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md
[llama-release]: https://github.com/ggml-org/llama.cpp/releases/tag/b13721
[blink-card]: https://huggingface.co/minishlab/blink-8M
[potion-card]: https://huggingface.co/minishlab/potion-base-8M
[model2vec-rs]: https://github.com/MinishLab/model2vec-rs
[densex]: https://arxiv.org/abs/2312.06648
[rrf-paper]: https://plg.uwaterloo.ca/~gvcormac/cormacksigir09-rrf.pdf
[openapi-spec]: https://spec.openapis.org/oas/v3.1.0.html
[bench-corpus]: /tmp/opencode/research-bench/gen_fts.py
[bench-fts]: /tmp/opencode/research-bench/bench_fts.mjs
[bench-snippet]: /tmp/opencode/research-bench/bench_fts_snippet.mjs
[fts-results]: /tmp/opencode/research-bench/fts_bench_results.json
[bench-vec]: /tmp/opencode/research-bench/bench_vec.mjs
[bench-onnx]: /tmp/opencode/research-bench/bench_onnx.py
[bench-m2v]: /tmp/opencode/research-bench/bench_m2v.py
[bench-llama]: /tmp/opencode/research-bench/bench_llama.py
[bench-blood]: /tmp/opencode/research-bench/blood-fts-bench/main.blood
