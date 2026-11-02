# 🔭 Argos — estate search engine

> **Argos** (formerly **xerj**) — the all-seeing watchman of the fleet: the
> estate's own ES-compatible search engine. Renamed 2026-10-31 as part of the
> agentic-moment consolidation (hephaistos family); binary `bin/argos`
> v1.0.0-rc.100, `~/.local/bin/argos` symlinks here.

## Why Argos

Every repo, doc, and log in the estate (~1000+ checkouts) deserves one search
surface you own. Argos is a full indexer — BM25 + vector + hybrid — speaking
the Elasticsearch wire protocol, so any ES client (including `kubectl-es`,
Kibana-style dashboards, and the xerj→argos legacy tooling) just works.

## Features

- **ES-wire compatible** — `_bulk`, `_search`, `_cat/indices`; drop-in for ES
  clients
- **Hybrid ranking** — BM25 + bge-m3 vector (proxy lane) + sparse
- **Three faces, one node** — ES-compat `P`, native REST `P+1`, gRPC `P+2`
- **Hermetic TDD** — per-run data dirs, no shared state (see `tests/`)

## Quick start

```sh
bin/argos --insecure --port 9200 -d ~/.argos-data
# ES-compat :9200 · native REST :9201 · gRPC :9202
```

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
```

## Config / optional services

- `--embed-mode proxy` → external OpenAI-compatible `/v1/embeddings` (bge-m3 on
  the RTX 3090, ONNX int8 ≈3× speedup). Mode is fixed per index at ingest —
  changing requires re-index. `neural` = built-in MiniLM-L6-v2 offline fallback.
- Hardened mode: auth ON by default; key minted at `<data-dir>/admin.key` on
  first start.

## Estate integration

- Live instance: `bin/argos --insecure --port 9200 -d /home/toxic/.xerj-data`
  (data dir retained across the rename; node restarted 2026-10-31 from this
  new home).
- `sweep-digest` index: estate theme sweep (swarm/nim/nvidia/nvcf), `_bulk`
  ingest 2026-10-31.
- `lg-webos-vendor` index: the LG webOS vendor corpus (fleet/devices/lg-fleet/
  vendor/* — webos-homebrew-channel, glasshouse, nuvio-native-legacy, autoroot
  kits, tv-tools, webos-apps-repo, NuvioPlusIPTV, livetv-symbiont). Built by
  the first-class embed builder `ops/embed-vendor.ts`: record-shaped corpora →
  `_bulk`, no autoindex. 9 products, ~7k chunks, 1.3 s ingest; hybrid search
  verified (`screensaver disable off` → glasshouse levers on first page).
- Ops skill: `argos-estate-search-engine` (managed skill) — boot flags, stream
  ingest paths, hermetic TDD recipe.

## Dev / contributing

```sh
bun test tests/           # hermetic: spawns per-run nodes, real readiness polls
bun run build             # compile bin/argos
```

Not fixture-locked: besides the Cosmic Disclosure cases, `tests/dynamic-trakt.test.ts`
seeds a **random popular movie + random popular TV show pulled live from Trakt
every run** (client_id via `TRAKT_CLIENT_ID` env or the CoreELEC box's redlight
`settings.db`) and asserts both are findable by search — the corpus-agnostic
proof. `elasticsearch` 9.5.5 is available globally via mise for wire-compat checks.

## License + security

BSD-3-Clause. No secrets in repo — embed keys via env or the NIM lane.