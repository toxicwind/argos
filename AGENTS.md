# AGENTS.md — xerj product (`pens/barn/products/xerj`)

Refines `/home/toxic/AGENTS.md` (barn scope). Nested rules apply only inside this subtree.

## Purpose

Own indexer + search surface for the usenet/spotnet stack: self-built BM25 + vector kNN + hybrid index behind an Elasticsearch-compatible API, native MCP server, `/_memory` agent memory. **Not** a cache/proxy against external indexers (Prowlarr/NZBHydra) — this index is ours, seeded by us.

## Conventions

- Entrypoint: `bin/xerj` (prebuilt static release binary, SHA-256 verified at install). Symlink `~/.local/bin/xerj -> pens/barn/products/xerj/bin/xerj` per the bin contract; keep the bin-verify manifest current when links move.
- Tooling via `mise`: `rust = "stable"`, `python = "3.12"`; `XERJ_DISABLE_FEEDBACK=true` in test runs.
- Data directory lives **outside** this tree (default `./data` gets autoindexed). Dev: `~/xerj-data`; tests use a hermetic `mktemp` dir per run.
- Auth ON by default (`<data-dir>/admin.key`); `--insecure` for local dev only.
- Ports: ES-compatible API `--port` (default 9200), native REST `+1`, gRPC `+2`. Allocate from `pens/barn/ssot/ports.env` under pitchfork.
- No `git submodule add` — vendor by cloning upstream into this product dir as a peer checkout, never as a submodule of another product.

## Dev loop

- `bun test` — TDD suite in `tests/` ("Cosmic Disclosure as search": prove BM25 search over a seeded NZB corpus before any wiring).
- Start node: `xerj --insecure --data-dir ~/xerj-data`, then `xerj search "<q>"` or `xerj mcp` (22 tools: search, semantic, vector, hybrid, memory…).
- Seed pipeline (Phase 2): bge-m3 ONNX → NDJSON `dense_vector` → `xerj index` bulk ingest; hybrid = lexical BM25 + dense kNN on one node. Qdrant is not part of this stack.

## What to avoid

- Don't point `data/` inside any folder you autoindex.
- Don't register a second xerj node on the same data-dir/ports (use `--auto-port` or distinct `--data-dir`).
