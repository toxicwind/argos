# Receipt: argos fix task maximal + fork-rename rc.106 sync (2026-12-22)

## Summary

Pass 1 diagnosed and fixed four stacked root causes behind `argos:argos_search` returning 0 hits on `nvext`, `pens-index:pens_corpus` reporting 0 docs, and `pens-index:pens_ask` returning `[]`. Indexed core `pens` code and docs across 19 active pens (`pens-corpus`: 591 -> 11,233 docs, 312 products) plus 8 budgeted `argos autoindex` targets (`fluxling`, `alembun`, `fabric`, `scdocs`, `scarch`, `scaudits`, `gwanghwang`, `naru`).

Pass 2 completed the global hyphenated query fix in `pens-index/src/argos.ts`, verified all 19 pens and fenced directories, executed the 3-lane research sweep (web search, `blackbird` `caw`, `SearXNG`), and executed a proper **domain-safe fork-rename upstream merge** (`xerj-org/xerj` `upstream/main` `6abd8ee2` rc.106 -> `argos`) on branch `sync/xerj-rc106-argos` in worktree `/tmp/argos-rc106-merge`, preserving local `argos` functional patches and all real external URLs (`xerj.org`, `hub.xerj.org`, `github.com/xerj-org/xerj`).

All owned repos remain `PRIVATE`. No commits or pushes were made to GitHub. Hard fences (`/dev/sdb`, `ssot/`, `kilo.db`, `keys-vault/`, `crypt/` secrets, `node_modules/`, `venv/`, `lg-full/`, `strawberrychips/docs/recon/`, `com.dialplayer.app`, and live playback on `10.0.0.176`) were untouched.

## Root Causes Found (Pass 1 + Pass 2)

1. **Missing `Authorization: ApiKey` header in `pens-index` (HTTP 401 silently swallowed)**
   - Live `argos` node on `:25254` runs with auth enabled (admin key in `~/.argos-data/admin.key`, `0600`).
   - `/home/toxic/pens/barn/product/pens-index/src/argos.ts` sent no `Authorization` header and defaulted `host` to stale `http://127.0.0.1:9200`.
2. **Stale `walker.ts` layout and `skipPath` prefix bug**
   - `REAL_PENS` was hardcoded to 6 pens and plural `products/`, whereas `/home/toxic/pens` uses singular `product/` across 19 active pens.
   - `skipPath(doc.path)` split `"kind:readme/<pen>/..."` and checked `seg[0]` (`"kind:readme"`) against `REAL_PENS`, dropping 100% of walked docs inside `scanPens()`.
3. **`pens-corpus` vector dimension mismatch (4096 vs. 1024)**
   - Existing `pens-corpus` (591 docs, 59 MB) mapped `text` as `semantic_text` with `dimensions: 4096`, while the live proxy embedder (`http://127.0.0.1:25193/v1`) returns width `1024`.
4. **Hyphenated query parsing and index scope mismatch**
   - Unescaped hyphens in `query_string` act as negation/operator syntax in Lucene/ES/Tantivy-style parsers.
   - `range-stitcher` lives in `naru` code/tests (`test/range-stitcher.test.ts`, `src/proxy/stream.ts`, `src/proxy/transcode.ts`), indexed in `naru-docs` under `body` (not `pens-corpus` high-signal markdown `text`).
5. **Fork-rename drift vs. `upstream/main` (`6abd8ee2`, `xerj` rc.106)**
   - Local detached `HEAD` `dff28a0e` sat on `merge-base 682d7ce0` (v1.0.0-rc.100), 1,213 commits behind `upstream/main` `6abd8ee2`.
   - Missing crate: `argos-sources` (upstream `xerj-sources`).
   - Missing CLI subcommands: `prefetch`, `rg`, `grep`, `find`, `refs`, `eval`, `status`, `sources`, `storage`, `trace`, `service`, `connect`, `__extract-pdf`, `WORKER_ARG`.
   - Missing MCP tools: `argos_sources`, `argos_status`, `argos_references`, `argos_embedding_backend`, `argos_text`.

## Fixes Applied and Backups

| File | Change | Backup Path |
| --- | --- | --- |
| `/home/toxic/pens/barn/product/pens-index/src/argos.ts` | Pass 1: `Authorization: ApiKey`, default `:25254`, error surfacing, deterministic `_id`. Pass 2: `buildSearchQuery()` with hyphen escaping in `query_string` + `match` (`operator: "and"`) on `text`/`title` + `match_phrase` on `text` + `term` on `product` | `argos.ts.bak-20261222-argos`, `argos.ts.bak-20261222-xerj` |
| `/home/toxic/pens/barn/product/pens-index/src/walker.ts` | Singular `product/`, 19 active pens, strip `kind:<k>/` prefix in `skipPath()`, hard-fence `SKIP_DIRS` | `walker.ts.bak-20261222-argos` |
| `/home/toxic/pens/barn/product/pens-index/mcp/server.ts` | Backed up prior to live process restart | `server.ts.bak-20261222-argos` |
| `/home/toxic/pens/agentic-moment/product/argos/ops/autoindex-warm.sh` | Added `warm_both` entries for `fluxling`, `alembun`, `fabric`, `scdocs`, `scarch`, `scaudits`, `gwanghwang`, `naru` (`--no-semantic --plan code-and-docs`) | `autoindex-warm.sh.bak-20261222-argos` |
| `/home/toxic/.local/bin/argos` | Safety backup of live rc.100 binary prior to rc.106 cutover | `/home/toxic/.local/bin/argos.bak-20261222-xerj` (138 MB) |
| `engine` git branch `backup/pre-rc106-merge-20261222` | Safety branch pinned at pre-merge detached `HEAD` `dff28a0e` | Local git branch in `product/argos/engine` |
| `engine` git branch `sync/xerj-rc106-argos` | Clean domain-safe fork rename from `upstream/main` `6abd8ee2` (`16a6f736`, 765 files renamed, `engine/crates/xerj-*` -> `argos-*`, external domains `xerj.org` / `hub.xerj.org` / `github.com/xerj-org/xerj` shielded) + cherry-picked local functional commits | Worktree `/tmp/argos-rc106-merge` |

## Git Fork-Rename Merge Lineage (`product/argos/engine`)

- Remotes: `origin` (`git@github.com:toxicwind/argos-engine.git`), `upstream` (`https://github.com/xerj-org/xerj.git`).
- Pre-merge state: `MERGE_BASE=682d7ce072c644239cfa13ca1a9ca9a0e45d794b`, `HEAD=dff28a0e` (21 ahead), `upstream/main=6abd8ee2` (1,213 ahead).
- Backup branch: `backup/pre-rc106-merge-20261222` -> `dff28a0e`.
- Fork-rename branch: `sync/xerj-rc106-argos` (base `upstream/main` `6abd8ee2`):
  - `16a6f736`: `feat: fork-rename upstream xerj (6abd8ee2, rc.106) -> argos (domain-safe)` (765 files renamed, 19 crates including `argos-sources`, 0 leftover `xerj-*` crate dirs, 0 leftover `xerj_*` MCP tool names).
  - Clean cherry-picks (7/11 applied verbatim):
    - `8a0d422b` (from `5e95de1a`): single-corpus catalogues route confidently
    - `124acd92` (from `15bdc489`): merge survives `_ids` with JSON escapes
    - `3a2d6ffb` (from `2c025e97`): deleted-ratio merge trigger
    - `de04c38f` (from `ddf14897`): real per-segment `deleted_docs` in `_segments`
    - `95667b7e` (from `759f4644`): real per-segment `deleted` in `_cat/segments`
    - `a033834b` (from `4b437654`): honor merge batch cap below `min_merge_count`
    - `c3241e68` (from `4dee7939`): `FIRST_AUTO_PORT 9300 -> 25330`
  - Surgical port (replacing conflicted `f98e3296`, `2c66fbd3`, `6dc077ad`):
    - `bbd6e367`: `feat(argos-api): port per-index SearchGate + handler-receipt timeout budget onto rc.106` (`state.rs` + `es_compat.rs`).
  - URL fix: restored `https://xerj.org/llms.txt` in `es_compat.rs:26824` (the single external URL caught by audit after cherry-picks).
  - Deferred refactor-only commit: `dff28a0e` (`field_mapping_property` helper refactor).
- Build status at receipt write: `cargo build --release -p argos-server` running cleanly via `kairos` session `rf-eb9a781d` (compiled `argos-common`, `argos-wasm`, `argos-ai`, `argos-sources`, `argos-compress`, `argos-logs`, `argos-query`, `argos-cluster` with 0 errors so far).

## Global 19-Pen `pens-corpus` Coverage and Fence Audit

Total docs on `:25254`: `2,850,038` (201 indices) -> `2,871,138` (217 indices).
`pens-corpus`: `591` (59 MB, broken 4096-dim mapping) -> `11,233` docs (19.6 MB, 19 pens, 312 products, 2.92s ingest).

`aggs.by_pen` (aggregation returned cap 10,000; actual `docs.count` = 11,233):
`control-plane: 6454`, `hermes: 1375`, `geode: 1185`, `olympus: 828`, `flux: 456`, `llama: 321`, `strawberrychips: 228`, `barn: 143`, `agentic-moment: 109`, `dedicated: 49`, `kelpie: 32`, `fathom: 27`, `bench: 5`, `forge: 5`, `mosaic: 5`, `netrace: 4`, `army: 3`, `ranch: 3`, `synkrasis: 1`.

Fence audit (`wildcard` on `ax_path` in `pens-corpus`):
- `keys-vault`: 0
- `lg-full`: 0
- `node_modules`: 0
- `kilo.db`: 0
- `ssot`: 2 (benign skill names: `pens-provider-catalog-ssot/SKILL.md`, `pens-credential-ssot-and-gateway-consolidation/SKILL.md`)
- `crypt`: 9 (benign filenames/skills: `crypto-globally-available`, `encryption/SKILL.md`, `crypto-expert/SKILL.md`, `encrypted-github-fs`, `lens-cryptographic`, `libtomcrypt`)
- `recon`: 28 (benign filenames/skills: `recon-ops/README.md`, `reconciling-predev-docs`, `infra-recon-forensics`, `reconnect`, `reconciliation`, `stemforge-recon`, `panel-recon/*`)
- No fenced directories (`ssot/`, `keys-vault/`, `crypt/`, `lg-full/`, `strawberrychips/docs/recon/`) are indexed in `pens-corpus`.

## Live Query Verification

| Tool | Index | Query | Hits | Latency | Top Hit |
| --- | --- | --- | --- | --- | --- |
| `pens-index:pens_corpus` | `pens-corpus` | stats | 11,233 docs / 217 indices | ok | Zero 401 |
| `pens-index:pens_ask` | `pens-corpus` | `nvidia-starfleet-client` | 3 | ok | `strawberrychips/nvidia-starfleet-client/README.md` (13.93) |
| `pens-index:pens_ask` | `pens-corpus` | `pens-fast-routes` | 3 | ok | `control-plane/.../pens-fast-routes/SKILL.md` (12.67) |
| `pens-index:pens_ask` | `pens-corpus` | `control-plane` | 3 | ok | `olympus/olympus/pitchfork.toml` (12.13) |
| `pens-index:pens_ask` | `pens-corpus` | `agentic-moment` | 3 | ok | `agentic-moment/agentic-moment/pitchfork.toml` (13.89) |
| `argos:argos_search` | `naru-docs` | `range-stitcher` (`match_phrase` on `body`) | 1 | 12 ms | `test/range-stitcher.test.ts` (9.71) |
| `argos:argos_search` | `pens-corpus` | `nvext` | 2 | 71 ms | `kind:readme/geode/mimetite/nim-gen/README.md` |
| `argos:argos_search` | `alembun-*` | `alembun` | 24 | 7 ms | `src/kleisli.ts` |
| `argos:argos_search` | `gwanghwang-*` | `gwanghwang` | 6 | 72 ms | `README.md` |

## Three-Lane Research Summary

- **Web search**: Elasticsearch `query_string` reserves `-` and punctuation operators (`match` / `simple_query_string` recommended for search boxes; Elastic Reference, SO 77046525, Elastic Discuss 6006). Tantivy `QueryParser` treats leading `-` as negation (Tantivy docs). SQLite FTS5 requires double-quoting hyphenated barewords or `tokenchars=-`.
- **`blackbird` (`caw`, `repo:xerj-org/xerj`)**: PR #4006 / Issue #3999 (`xerj_references` CLI parity), PR #3453 (`fields: ["*"]` BM25 ranking), PR #3178 and PR #3957 (compound `query_string` boolean rewriting), PR #3662 (keyword normalizer residuals).
- **`SearXNG`**: Returned `xerj.org/compare/` and `everydev.ai/tools/tantivy` (note: upstream brave/duckduckgo/google-cse/mojeek engines reported suspended/CAPTCHA).

## `argos` Crates and MCP Parity (`sync/xerj-rc106-argos`)

- **Crates (19/19)**: `argos-ai`, `argos-api`, `argos-autoindex`, `argos-cluster`, `argos-common`, `argos-compress`, `argos-console-api`, `argos-engine`, `argos-fts`, `argos-hub`, `argos-logs`, `argos-mcp`, `argos-query`, `argos-rerank`, `argos-server`, `argos-sources`, `argos-storage`, `argos-vector`, `argos-wasm`.
- **MCP tools in `argos-mcp` (27)**: `argos_autoindex_remove`, `argos_batch_search`, `argos_brain_ego`, `argos_brain_link`, `argos_brain_overview`, `argos_brain_unlink`, `argos_code_search`, `argos_corpus_feedback`, `argos_def`, `argos_embedding_backend`, `argos_field_report`, `argos_hub_ask`, `argos_hub_def`, `argos_hub_find`, `argos_hybrid_search`, `argos_index_budget`, `argos_map`, `argos_memory_recall`, `argos_memory_store`, `argos_plan`, `argos_references`, `argos_search`, `argos_semantic_search`, `argos_sources`, `argos_status`, `argos_text`, `argos_vector_search`.
- **Restored CLI subcommands in `main.rs`**: `search`, `def`, `rg`, `grep`, `find`, `refs`, `prefetch`, `eval`, `status`, `sources`, `storage`, `trace`, `service`, `connect`, `autoindex`, `ask`, `hub`, `index`, `mcp`.
