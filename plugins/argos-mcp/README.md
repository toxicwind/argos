# ARGOS-MCP plugin for Claude Code — unified search, knowledge & memory

ARGOS (the pens fork of argos): one local Rust binary that indexes your code,
docs, specs and logs, plus Corpus Hub packs, and returns cited answers. This
plugin registers the `argos-mcp` MCP server over stdio and exposes the unified
tool surface from all three argos MCP surfaces (code search, document knowledge,
agent memory) merged into one.

## Install

```bash
# 1. Install the binary: https://github.com/toxicwind/argos
# 2. Start a node
argos --insecure --data-dir ~/argos-data
# 3. Add this marketplace and install the plugin
claude plugin marketplace add toxicwind/argos
claude plugin install argos-mcp@argos
```

`ARGOS_URL` defaults to `http://127.0.0.1:25254`. For a node with auth on,
set `ARGOS_AUTH` (for example `ApiKey <key>`); on a loopback node the key is
read from `<data-dir>/admin.key`, so you can leave it unset.

## Unified tool surface

One `argos mcp` server exposes every tool from the three merged argos surfaces:

| Surface | Tools |
|---------|-------|
| Code search (`argos`) | `argos_search`, `argos_semantic_search`, `argos_vector_search`, `argos_hybrid_search`, `argos_def`, `argos_code_search`, `argos_batch_search`, `argos_map`, `argos_index_budget`, `argos_autoindex_remove`, `argos_status`, `argos_plan`, `argos_field_report`, `argos_corpus_feedback` |
| Document knowledge (`argos-knowledge` → `argos-knowledge`) | Same `argos_*` tools over document indexes (PDFs, Word, Excel, mail); `/argos-mcp:index` and `/argos-mcp:find` commands |
| Agent memory (`argos-memory` → `argos-memory`) | `argos_memory_store`, `argos_memory_recall`, `argos_brain_ego`, `argos_brain_link`, `argos_brain_unlink`, `argos_brain_overview`; `/argos-mcp:mem` and `/argos-mcp:recall` commands |

## Commands

- `/argos-mcp:index <path> [name]` — index a local folder/file under a name so ARGOS can search it with file + page citations
- `/argos-mcp:find <question>` — search indexed local documents and answer citing file + page
- `/argos-mcp:mem <fact>` — store a durable, self-contained fact in ARGOS agent memory
- `/argos-mcp:recall [topic]` — recall stored facts by keywords (blank = all)

## argos drop-in compatibility

This plugin is the argos-native equivalent of upstream `argos`, `argos-knowledge` and `argos-memory`. All three register `<name> mcp` over stdio and expose the same tool family:

| argos (upstream) | argos (this fork, merged) |
|-----------------|---------------------------|
| `argos` binary | `argos` binary |
| `argos mcp` | `argos mcp` / `argos-mcp mcp` |
| `XERJ_URL` | `ARGOS_URL` |
| `argos_search` etc | `argos_search` etc |
| `argos_memory_*` | `argos_memory_*` |

A repo that installs the `argos-mcp` plugin gets the full merged tool surface under `argos_*`. The upstream `argos` plugins can still be installed too — they talk to the same node over `XERJ_URL`.

The tool list and schemas are in the argos docs (`argos mcp --help` / landing schema json in this repo).
