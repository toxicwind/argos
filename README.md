# 🔭 Argos — the Pens's all-seeing search engine

<div align="center">

[![License: BSD-3-Clause](https://img.shields.io/badge/License-BSD--3--Clause-blue.svg?style=for-the-badge)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/toxicwind/argos?style=for-the-badge)](https://github.com/toxicwind/argos)
[![GitHub issues](https://img.shields.io/github/issues/toxicwind/argos?style=for-the-badge)](https://github.com/toxicwind/argos/issues)

</div>

---

## **Argos** (formerly **xerj**) — the hundred-eyed watchman of the fleet

One Rust binary that indexes code, docs, specs, logs, JSONL/CSV and PDFs across
the Pens (~1000+ checkouts) for BM25 full-text, vector and hybrid search,
code search and agent memory, behind an Elasticsearch-compatible API — with
a native MCP server and a `/_memory` agent-memory lane. Renamed from xerj
2026-10-31 as part of the agentic-moment consolidation (hephaistos family).
Binary `bin/argos` v1.0.0-rc.100, `~/.local/bin/argos` symlinks here.

**Polyglot runtime: Bun owns the product surface (`bunfig.toml`, `package.json`,
`bun.lock`), Rust provides the native engine crates (`engine/engine/Cargo.toml`)
via napi-rs bindings.** Bun 1.4.4 + Rust 1.101 nightly.

---

## Why Argos

Every repo, doc, and log in the Pens deserves one search surface you own —
not a proxy of an external indexer (Prowlarr/NZBHydra), but an index **ours,
seeded by us**. Argos is the Pens's own indexer + search surface: a full
indexer behind an ES-compatible API, a native MCP server, and a `/_memory`
agent-memory lane. It replaces grepping whole files into an agent's context
with returning the exact passage, `file:line` included.

**Why it exists:** agents burn their context window reading files. The PHP in
WordPress core is ~5.2 million tokens — 26 full context windows — so an agent
cannot simply read it. Grep does not solve this either, because a grep hit is a
line, and judging that line means opening the whole file. Querying an index
costs kilobytes per question instead: in an AI security audit of WordPress
core, an agent worked across 1,492 PHP files on roughly 26,000 tokens — about
half a percent of the tree.

**Measured reason** (upstream, on code the model had not memorised):

| | output tokens | cost | solved |
|---|---:|---:|---:|
| from memory only | 260,916 | $11.18 | 11/16 |
| grep-driven agent | 26,477 | $3.27 | 16/16 |
| **Argos** | 9,982 | $1.58 | 16/16 |

That is 2.7× fewer output tokens than grep and 26× fewer than memory alone at
the same solve rate — enough for a smaller, cheaper model to out-code a pricier
one working from memory.

---

## Features

- **Autoindex any folder** — `argos autoindex <dir>` sniffs every file, works
  out what it is, and creates one typed, queryable index per dataset. No schema
  to write, no pipeline to configure. Code arrives through tree-sitter with its
  symbols and line numbers, not as flat text.
- **Reference coding** — index the OSS repos closest to what you're building,
  search how they solved a problem *before* writing code, cite what you use.
- **Codebase Q&A / RAG** — ask for the mechanism, get the passage with
  `file:line` instead of a directory listing.
- **Code search & go-to-definition** — `argos def "euler_to_rotationmatrix"`
  returns `file:line` + signature.
- **Agent long-term memory (second brain)** — `/_memory/{namespace}` stores
  what an agent learns and recalls it by meaning next session, with a
  knowledge graph (`/_graph` routes, evidence on links, eight detectors,
  two-hop cap) over your own documents.
- **Native MCP server** — `argos mcp` (23 tools), works with 26 MCP clients
  including Claude Code, Cursor, Codex, OpenCode, Cline, Kimi, Gemini, Copilot.
- **Batch search** — `argos batch-search --input queries.json` for several IDs
  or questions at once: ordered results, citations, per-item errors.
- **Corpus Hub packs** — `argos hub` pulls pre-indexed packs; `argos ask`
  answers from a hub corpus; `argos code` runs the reference-coding pipeline.
- **Shareable search** — `argos share <index|folder>` gives someone read-only
  search over one index: link + passcode + expiry.
- **Usage tracking** — `argos gain` reports what it did for you, counted not
  estimated.
- **ES-wire compatible** — `_bulk`, `_search`, `_cat/indices`; drop-in for ES
  clients, Kibana-style dashboards, and the xerj→argos legacy tooling.

---

## Quick start

```sh
bin/argos --insecure --port 9200 -d ~/argos-data
# ES-compat :9200 · native REST :9201 · gRPC :9202
argos autoindex ~/my-project          # point it at anything
argos search "how do we rotate the WAL segment"   # ranked passages, file:line
argos def "euler_to_rotationmatrix"   # go-to-definition: file:line + signature
argos gain                            # what it did for you — counted, not estimated
```

Auth is **ON by default** (key minted at `<data-dir>/admin.key` on first
start); `--insecure` is for one-user dev only — it turns off TLS and API-key
auth, so every caller that can reach the port is a superuser. A fresh node
binds `127.0.0.1` only; a cleartext bind on any other interface refuses to
start unless you explicitly allow it. Keep the data dir **outside** any folder
you autoindex (`data/` is not in the built-in ignore list).

---

## Connect an agent over MCP

`argos mcp` speaks MCP over stdio and proxies to the node named by `ARGOS_URL`.
It does not start a node; the node is the prerequisite. Drop this into your MCP
client's config:

```json
{
  "mcpServers": {
    "argos": {
      "command": "/home/toxic/.local/bin/argos-mcp",
      "args": ["mcp"],
      "env": { "ARGOS_URL": "http://127.0.0.1:25254" }
    }
  }
}
```

**Use `bin/argos-mcp` (the entrypoint), not `bin/argos` directly.** The engine
is the Pens's own fork (`toxicwind/argos-engine`, renamed from xerj at
v1.0.0-rc.100) and reads its `ARGOS_URL` / `ARGOS_AUTH` env contract natively.
The wrapper only sets the default node (`http://127.0.0.1:25254`) so a bare
`argos mcp` never proxies `localhost:9200`.

If the node runs with auth (anything but `--insecure`), add
`"ARGOS_AUTH": "ApiKey <key>"` alongside `ARGOS_URL`. The key is in
`<data-dir>/admin.key`.

### xerj drop-in compatibility

| xerj (upstream) | argos (this fork, merged) |
|-----------------|---------------------------|
| `xerj` binary | `argos` binary |
| `xerj mcp` | `argos mcp` / `argos-mcp mcp` |
| `XERJ_URL` | `ARGOS_URL` |
| `xerj_search` etc | `argos_search` etc |
| `xerj_memory_*` | `argos_memory_*` |

A repo that installs the `argos-mcp` plugin gets the full merged tool surface
under `argos_*`. The upstream `xerj` plugins can still be installed too — they
talk to the same node over `XERJ_URL`.

### The 23 MCP tools

| Tool | What it does |
|---|---|
| `argos_search` | keyword search over an index, from plain words (`query`) or an ES query-DSL clause (`query_dsl`) |
| `argos_semantic_search` | recall by meaning over a `semantic_text` field, the query embedded server-side |
| `argos_vector_search` | kNN over a `dense_vector` field |
| `argos_hybrid_search` | RRF or linear fusion of sub-queries |
| `argos_memory_store` / `argos_memory_recall` | durable agent memory in a namespace, recalled by text, meaning or vector |
| `argos_brain_overview` / `argos_brain_ego` / `argos_brain_link` / `argos_brain_unlink` | the second-brain link index: orient, expand one node's evidence-backed neighborhood, assert and retire links |
| `argos_plan` | a plain-words filter in, validated query DSL out (`POST /_ask`; deterministic and rule-based, not an LLM) |
| `argos_def` | go-to-definition with the same query, ranking and location dedup as `argos def --json` |
| `argos_map` | per-index field map from the autoindex catalog |
| `argos_code_search` | the `argos code` reference-coding pipeline, rendered text out |
| `argos_index_budget` | counts a folder and estimates its index against the node's disk budget before hashing |
| `argos_autoindex_remove` | drops one autoindexed folder after listing it; deletes nothing unless `confirm` |
| `argos_status` | node banner, cluster health and visible indices with up to three bounded reads |
| `argos_batch_search` | ordered batches with per-item outcomes and citations |
| `argos_corpus_feedback` | rates a hub corpus |
| `argos_field_report` | files a field report |
| `argos_hub_find` / `argos_hub_def` / `argos_hub_ask` | answer from Corpus Hub packs already on the machine (the `argos ask` flow) |

> **Tool names are the engine's.** The Pens fork renamed the engine side too:
> 123 `XERJ_*` env constants, 19 crates (`xerj-server` → `argos-server`, …),
> the MCP tool names (`argos_search`, `argos_memory_recall`, …), proto services
> (`ArgosSearch`/`ArgosHub`), the cluster name (`cluster_name: "argos"`), and
> the wire magic. Verified live 2026-11-06: `strings bin/argos | grep -ci xerj`
> = 0 (was 1484), MCP `serverInfo` = `argos-mcp`.

---

## Roadmap

- [x] ES-wire compatible API (BM25, vector, hybrid search)
- [x] Native MCP server (23 tools, 26 clients)
- [x] Agent memory lane (`/_memory`, knowledge graph)
- [x] Polyglot Bun + Rust runtime (Bun owner, napi-rs bindings)
- [x] Xerj backwards compatibility (aliases, env translation shim)
- [x] Thresher MCP federation integration (`argos-mcp` shim on 25254)
- [x] Verbose context-reset-safe `retrieve_tools` instructions
- [x] Autoindex any folder (tree-sitter, incremental)
- [x] Reference coding / code search & go-to-definition
- [x] Corpus Hub packs + `argos ask` / `argos code`
- [ ] Dashboard UI for index management
- [ ] Multi-node cluster replication
- [ ] S3 object storage backend (single-writer v1)

---

## Architecture

```mermaid
graph LR
  A[ES clients] -->|_bulk/_search| P1(ES-compat :9200)
  B[argos CLI] -->|autoindex/index| P2(Native REST :9201)
  C[gRPC stream] -->|fast ingest| P3(gRPC :9202)
  P1 --> S[(index store)]
  P2 --> S
  P3 --> S
  S --> V[bge-m3 embedding lane]
  S --> M[/_memory agent memory/]
  S --> MCP[argos mcp - 23 tools]
```

---

## Config / optional services

- `--embed-mode proxy` → external OpenAI-compatible `/v1/embeddings` (bge-m3 on
  the RTX 3090, ONNX int8 ≈3× speedup). Mode is fixed per index at ingest —
  changing requires re-index. `neural` = built-in MiniLM-L6-v2 (~90 MB) offline
  fallback; the default lexical embedder is offline.
- **Qdrant is not part of this stack.** Argos's own vector kNN is the
  integrated semantic lane; the Pens's qdrant service (:25133/:25134) is a
  separate service.
- Hardened mode: auth ON by default; key minted at `<data-dir>/admin.key` on
  first start.
- **Reranking** (`rerank` search stage) is optional and OFF until you set a
  provider key; it is the only search-time feature that sends document text off
  the node. `_decide` answers locally from labelled examples instead (nothing
  leaves the machine, no key needed).

---

## Elasticsearch compatibility

Argos implements the Elasticsearch REST API: indices, documents, bulk, search,
aggregations, mappings, kNN, scroll, reindex and the `_cat` endpoints. Kibana
and the official client libraries connect directly. The conformance suite runs
on every commit and passes 1444 of 1454 cases (0 failed, 10 skipped). One
boundary: scroll is a bounded up-front snapshot, not a segment-walking cursor,
so a query whose exact total exceeds the snapshot window is refused with a
`400` rather than silently truncated — use `search_after` for result sets of
any size. Argos is compatible with the API; it is not a reimplementation of ES
internals, and it is not a fork.

---

## Benchmarks

Argos is benchmarked head to head against Elasticsearch 8.13.4 across ingest,
full-text search, aggregations, vector search, and reads under a concurrent
write flood. The latest closed-loop run scores **55 wins, 26 ties, 4 losses**,
including 1.72× ingest throughput and a 1.61× smaller on-disk footprint. The
four losses are the same gap — read p99 while a high-rate writer runs — written
up in full rather than hidden. Treat any number you cannot reproduce with
skepticism, including ours.

---

## Pens integration

- Live instance: pitchfork daemon `argos-node` (agentic-moment pen) runs
  `bin/argos --insecure --port 25254 -d /home/toxic/.argos-data` (ports
  25254-56; the engine claims N, N+1, N+2). Cluster green 92/92 shards.
- `sweep-digest` index: Pens theme sweep (swarm/nim/nvidia/nvcf), `_bulk`
  ingest 2026-10-31.
- `lg-webos-vendor` index: the LG webOS vendor corpus (fleet/devices/lg-fleet/
  vendor/* — webos-homebrew-channel, glasshouse, nuvio-native-legacy, autoroot
  kits, tv-tools, webos-apps-repo, NuvioPlusIPTV, livetv-symbiont). Built by
  the first-class embed builder `ops/embed-vendor.ts`: record-shaped corpora →
  `_bulk`, no autoindex. 9 products, ~7k chunks, 1.3 s ingest; hybrid search
  verified (`screensaver disable off` → glasshouse levers on first page).
- Ops skill: `argos-Pens-search-engine` (managed skill) — boot flags, stream
  ingest paths, hermetic TDD recipe.

---

## Ingest paths (choose per shape)

- **Record-shaped corpora** (NZB metadata, embed-vendor output) → ES `_bulk`
  API (server-side, streaming). Do NOT use `autoindex` for these — it also
  indexes the container file, so `foo.jsonl` outranks the records.
- **Code/docs folders** → `argos autoindex <dir>` (tree-sitter, incremental,
  phase A/B).
- `argos index --index <n> --file <f>` is LOCAL-only (bypasses HTTP, writes its
  own store — does NOT hit a running node; can litter `./data` under cwd).
- Fast-stream knobs: `--bulk-mb`, `--workers` (autoindex); `--batch`,
  `--workers` (autoindex); gRPC on P+2.

---

## Use cases

- **Reference coding** — retrieve how peer projects already solved it instead
  of re-deriving. Measured 2.7× fewer output tokens than grep-driven coding.
- **Code search and security audits** — AST-aware indexing, so an agent finds a
  function instead of a line.
- **AI search and RAG** — full-text, vector and hybrid retrieval in one query,
  with no separate vector database.
- **Agent memory (second brain)** — durable recall with a knowledge graph over
  your own documents.
- **Log analytics and observability** — logs, metrics and traces in one engine.
- **Elasticsearch replacement** — same wire protocol, one binary.

---

## Dev / contributing

```sh
bun test tests/           # hermetic: spawns per-run nodes, real readiness polls
bun run build             # compile bin/argos
bun run polyglot:check    # verify bun + rustc + cargo versions
```

Not fixture-locked: besides the Cosmic Disclosure cases, `tests/dynamic-trakt.test.ts`
seeds a **random popular movie + random popular TV show pulled live from Trakt
every run** (client_id via `TRAKT_CLIENT_ID` env or the CoreELEC box's redlight
`settings.db`) and asserts both are findable by search — the corpus-agnostic
proof. `elasticsearch` 9.5.5 is available globally via mise for wire-compat checks.

### Build from source

```sh
git clone https://github.com/toxicwind/argos-engine
cd argos-engine/engine
cargo build --profile quick -p argos-server   # or --release for fat-LTO shipping builds
./target/quick/argos --insecure --port 25254 -d ~/.argos-data
```

`engine/` is the Pens's own fork (`toxicwind/argos-engine`) — xerj renamed to
argos at v1.0.0-rc.100 (lapidary rename: 1268 edits over 668 files — crates,
env constants, MCP tool names, proto services, cluster name, wire magic — then
straggler seds for `XerjError`-class identifiers the word rules can't see inside).
Built 2026-11-06 with `--profile quick` (52 s, no LTO); `bin/argos` is that
build, untracked (binaries are runtime artifacts). The old upstream blob is
`bin/argos.old` on disk only, never committed (GitHub rejects >100 MB).

The x86_64 release builds target `x86-64-v2` (SSE4.2; set per target in
`engine/.cargo/config.toml`). The HNSW dot-product kernel also compiles an
AVX2+FMA variant and selects it at runtime when the CPU has both features.
`RUSTFLAGS="-C target-cpu=native"` overrides that file for a host-local build.

---

## License + security

BSD-3-Clause. No secrets in repo — embed keys via env or the NIM lane.
