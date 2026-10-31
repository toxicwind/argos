# argos — the estate's own search engine for agents

**Own indexer, never a proxy/cache of external indexers.** Vendored upstream
`argos-org/argos` v1.0.0-rc.100 (Apache-2.0) as a single static musl binary
(`bin/argos`, SHA-256 verified at install). `~/.local/bin/argos` → symlink here
(bin contract).

ARGOS = local-first search engine for AI: **BM25 + vector + hybrid**, an
Elasticsearch-wire-compatible API, tree-sitter code symbols, `/_memory` agent
memory, second brain, Corpus Hub, native MCP stdio server (22 tools).

## Why it's here

- Reference coding: an agent retrieves the exact passage (file:line) instead of
  burning context grepping whole files (measured 2.7× fewer output tokens than
  grep at the same solve rate).
- NZB seed pipeline: streaming Cosmic Disclosure / documentaries corpus into the
  engine, hybrid search over release metadata, semantic dedup, NNTP triage.
- Replaces the "FTS-only" indexer pattern with BM25 + kNN + hybrid in one binary,
  no separate vector DB to operate.

## Run

```sh
# dev (loopback, no auth):
bin/argos --insecure --port 9200 -d /home/toxic/.argos-data
# hardened (auth on; key minted at <data-dir>/admin.key on first boot):
bin/argos --port 9200 -d /home/toxic/.argos-data
```

- Port set: `--port P` → ES-compat `P`, native REST `P+1`, **gRPC `P+2`**.
- `argos search "<query>"` · `argos autoindex <dir>` (code/docs corpora) ·
  `argos index --index <n> --file <ndjson>` (local bulk, IndexWriter-style) ·
  `argos mcp` (stdio MCP server, `ARGOS_URL` points at the node).
- Data dir lives **outside the repo and outside any autoindexed tree**.

## TDD contract (`bun test`)

Hermetic, green 8/8: spawns its own node on `:19333` with a throwaway data dir,
ingests `fixtures/nzb/cosmic-disclosure.jsonl` via the ES `_bulk` API, asserts
ranking / recall / tolerant tokenization / decoy isolation / zero-hit, tears
everything down. Re-runs are disk-persistence-safe:

- the node data dir is per-run (`mkdtemp`),
- the autoindex resume journal default (`~/.argos/autoindex/<hash>`) is keyed by
  path, **not** data-dir — isolated per run via `--state-dir` (or use `_bulk`,
  which has no journal).

Known lesson encoded in the tests: seed via `_bulk`, not `autoindex`, for
record-shaped corpora — autoindex also indexes the container file, so
`cosmic-disclosure.jsonl` outranks the release records.

## Embedding lane (bge-m3)

- `--embed-mode proxy` → external OpenAI-compatible `/v1/embeddings` endpoint —
  the bge-m3 socket-fast-stream path; gRPC ingest on `P+2`, batched `_bulk` for
  HTTP.
- `neural` (built-in MiniLM-L6-v2, ~90 MB) = offline fallback; mode is fixed
  **per index at ingest time** — changing it requires re-index.
- Server-side bulk knobs: `--bulk-mb`, `--workers` (autoindex), `--batch`,
  `--workers` (index).

## Next steps

- [ ] pitchfork daemon (auth-on, `:9200`/`:9201`/`:9202`, healthck)
- [ ] thresher MCP registration (`argos mcp` via the gateway)
- [ ] bge-m3 embedding proxy (mise python 3.12.13, RTX 3090) + seed stream
- [ ] NZB seed source wiring (spotnet NNTP import / indexer dumps → `_bulk`)
- [ ] meta-manifest entry + remote for this product repo