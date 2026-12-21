<p align="center">
  <img src="assets/banner.png" alt="Argos — ES-compatible BM25, vector &amp; hybrid search with native MCP" width="100%" />
</p>

# Argos

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Runtime: Bun + Rust](https://img.shields.io/badge/runtime-Bun%20%2B%20Rust-orange.svg)](package.json)
[![MCP: 23 Tools](https://img.shields.io/badge/MCP-23%20tools-58a6ff.svg)](#the-23-mcp-tools)
[![ES-Compat: API](https://img.shields.io/badge/API-Elasticsearch--compatible-005571.svg)](#elasticsearch-compatibility)
[![Tests: bun test](https://img.shields.io/badge/tests-bun%20test-brightgreen.svg)](#tests--verification)

**Single-binary hybrid search engine — BM25 full-text, vector kNN, AST-aware code search, embedded Raft cluster metadata, and `/_memory` agent memory behind an Elasticsearch-compatible REST API and native 23-tool MCP server.**

Forked from [`xerj-org/xerj`](https://github.com/xerj-org/xerj) and paired with a Bun + TypeScript product surface ([`package.json`](package.json)), **Argos** replaces dumping whole files into an agent's context window with ranked `file:line` passages, go-to-definition lookups, and persistent semantic recall.

## Architecture

```mermaid
flowchart LR
    CLI["argos CLI / argos-grep<br/>bin/argos-grep"]
    MCP["argos mcp (stdio)<br/>23 MCP tools"]
    UI["Control-Plane Dashboard<br/>(planned tab / integration)"]
    ES["ES-compat REST<br/>:9200 (default)"]
    REST["Native REST<br/>:9201"]
    GRPC["gRPC Ingest<br/>:9202"]
    CONSOLE["Console Backend API<br/>/_argos-console/api/v1/*"]
    CLUSTER["Embedded Raft Metadata<br/>argos-cluster crate"]
    STORE[("Hybrid Index Store<br/>BM25 + kNN + tree-sitter")]
    MEM["/_memory &amp; /_graph<br/>Agent Memory Lane"]
    PF["paper-finder<br/>arXiv · alphaXiv · S2"]

    CLI --> REST
    MCP --> ES
    PF --> ES
    UI -. "reads / manages" .-> CONSOLE
    UI -. "/_cat/indices · /_cluster/health" .-> ES
    ES --> STORE
    REST --> STORE
    GRPC --> STORE
    STORE --> MEM
    CONSOLE --> STORE
    CLUSTER --> STORE
```

## Dashboard UI & Multi-Node Cluster Replication

These two capabilities are top priorities in Argos's architecture. Here is the exact **shipped vs. planned** boundary today — no vaporware:

| Capability | Shipped in Engine Today | Planned / Integration Roadmap |
| --- | --- | --- |
| **Dashboard UI for index management** | Backend API crate (`argos-console-api`) mounted at `/_argos-console/api/v1/*` with passkey/magic-link/API-token auth, `/cluster/info`, `/prefs`, `/dashboards` CRUD + built-in seeding, `/views`, read-only `/data-sources/connections`, `/graph/*` reads, and SPA asset serving; plus ES-compatible `/_cat/indices` and `/_cluster/health` endpoints. | **Unified control-plane dashboard integration** — expose index management, shard health, and saved views as a dedicated tab inside an existing control-plane dashboard rather than shipping a duplicate standalone UI; plus SSE streams for dashboards/views, `/users` admin routes, and writable `/data-sources/connections`. |
| **Multi-node cluster replication** | Embedded from-scratch Raft consensus crate (`argos-cluster`) with leader election, log replication, persistent Raft log, metadata proposals (index schemas, shard assignments, node roster), region routing, transport auth, and cluster integration tests (`log_catchup`, `metadata_proposal`, `persistent_raft_test`, `region_tests`, `replication_tests`, `transport_auth_tests`, `transport_tests`). Cluster identity metadata is tracked in [`docs/es-cluster-identity-decision.md`](docs/es-cluster-identity-decision.md). | **Production multi-node operations & operator API** — expose `/cluster/raft*` management endpoints in `argos-console-api`, automated multi-node failover/rebalancing runbooks, and full live multi-node cluster soak verification. |

## Key Modules & Deep Links

| Path | Role |
| --- | --- |
| [`bin/argos-grep`](bin/argos-grep) | Grep-shaped CLI entrypoint into indexed corpora (`--json`, exit codes `0`/`1`/`2`) |
| [`bin/argos-mcp`](bin/argos-mcp) | Stdio MCP wrapper targeting `ARGOS_URL` (defaults to local node) |
| [`plugins/argos-mcp/`](plugins/argos-mcp/README.md) | Ready-to-install MCP plugin bundle (`find`, `index`, `mem`, `recall` commands + skills) |
| [`paper-finder/src/`](paper-finder/src/index.ts) | Paper discovery, embedding, dedupe, and ingestion pipeline ([search](paper-finder/src/paper-search.ts), [dedupe](paper-finder/src/paper-dedupe.ts), [ingest](paper-finder/src/paper-ingest.ts), [summarize](paper-finder/src/paper-summarize.ts)) |
| [`ops/autoindex-warm.sh`](ops/autoindex-warm.sh) | Hardened autoindex warmup script with API-key auth and env overrides |
| [`ops/build-pens-corpus.ts`](ops/build-pens-corpus.ts) | Corpus builder for bulk-loading document trees via `_bulk` |
| [`ops/embed-vendor.ts`](ops/embed-vendor.ts) | Record-shaped vendor corpus builder writing directly to `_bulk` |
| [`ops/argos-node.toml`](ops/argos-node.toml) | Example node configuration file |
| [`docs/es-cluster-identity-decision.md`](docs/es-cluster-identity-decision.md) | Design decision note on cluster identity (`cluster_name: "argos"`) |
| [`CHANGELOG.md`](CHANGELOG.md) | Release and rename history |

## Features

- **Autoindex any folder** — `argos autoindex <dir>` sniffs files, parses code with tree-sitter (symbols + line numbers), and creates queryable typed indices with no manual schema setup.
- **Code search & go-to-definition** — `argos def "<symbol>"` returns `file:line` and function signature.
- **Agent long-term memory** — `/_memory/{namespace}` stores durable knowledge with semantic recall, backed by `/_graph` link traversal.
- **Native MCP server** — `argos mcp` exposes 23 tools over stdio for Claude Code, Cursor, Codex, OpenCode, Cline, Gemini, and other MCP clients.
- **Batch search** — `argos batch-search --input queries.json` runs ordered queries with per-item outcomes and citations.
- **Corpus Hub packs** — `argos hub` pulls pre-indexed packs; `argos ask` and `argos code` query them directly.
- **Shareable read-only search** — `argos share <index|folder>` creates a passcode-protected, expiring read-only search endpoint.
- **Usage accounting** — `argos gain` reports measured usage counts instead of estimates.
- **ES-wire compatible** — `_bulk`, `_search`, `_cat/indices`, `_cluster/health`, aggregations, kNN, scroll, and reindex endpoints.

## Quickstart

```sh
git clone https://github.com/toxicwind/argos.git
cd argos

# Start a local node (auth is ON by default; key minted at <data-dir>/admin.key)
# --insecure is for single-user local dev only (disables TLS and API-key auth)
argos --insecure --port 9200 -d ~/argos-data
# ES-compat :9200 · native REST :9201 · gRPC :9202

# Index a folder and query it
argos autoindex ~/my-project
argos search "how do we rotate the WAL segment"
argos def "euler_to_rotationmatrix"
argos gain
```

Keep the data directory **outside** any folder you autoindex. A fresh node binds to `127.0.0.1` only.

## Connect an Agent over MCP

`argos mcp` speaks MCP over stdio and proxies to the node specified by `ARGOS_URL`. Drop this into your MCP client configuration:

```json
{
  "mcpServers": {
    "argos": {
      "command": "argos-mcp",
      "args": ["mcp"],
      "env": {
        "ARGOS_URL": "http://127.0.0.1:9200",
        "ARGOS_AUTH": "ApiKey <admin-key>"
      }
    }
  }
}
```

Use [`bin/argos-mcp`](bin/argos-mcp) (installed on `PATH`) rather than calling the engine binary directly so `ARGOS_URL` and `ARGOS_AUTH` defaults are applied consistently. Omit `ARGOS_AUTH` only when running a local `--insecure` node.

### Upstream `xerj` Drop-in Compatibility

| Upstream (`xerj`) | Argos |
| --- | --- |
| `xerj` binary | `argos` binary |
| `xerj mcp` | `argos mcp` / `argos-mcp mcp` |
| `XERJ_URL` | `ARGOS_URL` |
| `xerj_search` / `xerj_memory_*` | `argos_search` / `argos_memory_*` |

### The 23 MCP Tools

| Tool | Purpose |
| --- | --- |
| `argos_search` | Keyword search (`query`) or ES query-DSL (`query_dsl`) |
| `argos_semantic_search` | Recall by meaning over a `semantic_text` field |
| `argos_vector_search` | kNN over a `dense_vector` field |
| `argos_hybrid_search` | RRF or linear fusion of sub-queries |
| `argos_memory_store` / `argos_memory_recall` | Durable agent memory in a namespace |
| `argos_brain_overview` / `argos_brain_ego` / `argos_brain_link` / `argos_brain_unlink` | Second-brain link index operations |
| `argos_plan` | Deterministic rule-based filter-to-DSL planner (`POST /_ask`) |
| `argos_def` | Go-to-definition matching `argos def --json` |
| `argos_map` | Per-index field map from the autoindex catalog |
| `argos_code_search` | Reference-coding search pipeline |
| `argos_index_budget` | Estimates folder index size against disk budget |
| `argos_autoindex_remove` | Drops one autoindexed folder (requires `confirm`) |
| `argos_status` | Node banner, cluster health, and visible indices |
| `argos_batch_search` | Ordered batch queries with citations |
| `argos_corpus_feedback` | Rates a hub corpus |
| `argos_field_report` | Files a field report |
| `argos_hub_find` / `argos_hub_def` / `argos_hub_ask` | Queries pre-indexed Corpus Hub packs |

## Elasticsearch Compatibility

Argos implements the Elasticsearch REST API surface: indices, documents, `_bulk`, `_search`, aggregations, mappings, kNN, scroll, reindex, `_cluster/health`, and `_cat` endpoints. Scroll is implemented as a bounded up-front snapshot rather than a segment-walking cursor; use `search_after` for unbounded pagination.

## Ingest Paths

- **Record-shaped corpora (JSONL/metadata)** → use the ES `_bulk` API directly so container filenames do not outrank individual records (see [`ops/embed-vendor.ts`](ops/embed-vendor.ts) and [`ops/build-pens-corpus.ts`](ops/build-pens-corpus.ts)).
- **Code & docs directories** → use `argos autoindex <dir>` (tree-sitter, incremental).
- **Local-only offline index** → `argos index --index <name> --file <file>` writes directly without hitting a running node.

## Tests & Verification

```sh
# Repo test suites (Bun)
bun test tests/grep.test.ts          # 4 pass, 0 fail (CLI usage, hits, --json, exit 1)
bun test tests/search.test.ts        # 5 pass, 0 fail (corpus ranking + CLI search)
bun test paper-finder/tests/         # 8 pass, 3 fail under live API 400/406/429 timeouts
```

Notes on test requirements:
- [`tests/cosmic-disclosure-search.test.ts`](tests/cosmic-disclosure-search.test.ts) expects a live node listening on `http://127.0.0.1:9200` (fails with `ECONNREFUSED` when no node is bound to `:9200`).
- [`tests/dynamic-trakt.test.ts`](tests/dynamic-trakt.test.ts) pulls live fixtures using `TRAKT_CLIENT_ID`.
- [`paper-finder/tests/paper-dedupe.test.ts`](paper-finder/tests/paper-dedupe.test.ts) queries live upstream arXiv / alphaXiv / Semantic Scholar endpoints and may time out under upstream HTTP `400`/`406`/`429` rate limits.

## Roadmap

- [x] ES-wire compatible API (BM25, vector, hybrid search)
- [x] Native MCP server (23 tools)
- [x] Agent memory lane (`/_memory`, `/_graph`)
- [x] Embedded Raft metadata crate (`argos-cluster`) & console API crate (`argos-console-api`)
- [x] Autoindex with tree-sitter symbols
- [x] Reference coding & go-to-definition
- [x] Corpus Hub packs (`argos hub` / `argos ask` / `argos code`)
- [ ] **Dashboard UI integration for index management** (control-plane tab over `/_argos-console/api/v1/*`, `/_cat/indices`, `/_cluster/health`)
- [ ] **Multi-node cluster replication ops** (`/cluster/raft*` operator routes, multi-node failover/rebalancing runbooks)
- [ ] S3 object storage backend

## License

Licensed under the [Apache License 2.0](LICENSE) — matching [`package.json`](package.json) and the upstream [`xerj-org/xerj`](https://github.com/xerj-org/xerj) engine license.
