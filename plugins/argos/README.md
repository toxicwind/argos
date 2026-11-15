# ARGOS plugin for Claude Code

ARGOS: the search engine for AI agents. The pens fork of xerj. One local
Rust binary indexes your code, docs, specs and logs, plus Corpus Hub packs,
and returns cited answers.

This plugin registers one MCP server, `argos mcp`, over stdio. It needs the
`argos` binary on your PATH and, for the local-index tools, a running node.

```bash
# 1. Install the binary: https://github.com/toxicwind/argos
# 2. Start a node
argos --insecure --data-dir ~/argos-data
# 3. Add this marketplace and install the plugin
claude plugin marketplace add toxicwind/argos
claude plugin install argos@argos
```

`ARGOS_URL` defaults to `http://localhost:9200`. For a node with auth on,
set `ARGOS_AUTH` (for example `ApiKey <key>`) in your environment; on a loopback
node the key is read from `<data-dir>/admin.key`, so you can leave it unset.
The Corpus Hub tools work without a local index.

## xerj drop-in compatibility

This plugin is the argos-native equivalent of upstream `xerj`. Both register
`<name> mcp` over stdio and expose the same search family:

| xerj (upstream)  | argos (this fork)          |
|------------------|----------------------------|
| `xerj` binary     | `argos` binary             |
| `xerj mcp`        | `argos mcp`                |
| `XERJ_URL`        | `ARGOS_URL`                |
| `xerj_search` etc | `argos_search` etc         |
| `xerj_memory_*`   | `argos_memory_*`           |

For the MCP wire contract they are equivalent; only the binary name and env
prefix differ. A repo that installs the `argos` plugin gets the full tool
surface under `argos_*`. The upstream `xerj` and `xerj-knowledge` plugins can
still be installed too — they talk to the same node over `XERJ_URL`, which the
node answers on the same port.

The tool list and schemas are in the argos docs (`argos mcp --help` / landing
schema json in this repo).