# ES cluster identity: engine-internal, no patch (2026-11-06)

## Decision
`cluster_name: "xerj"` as reported by `GET http://127.0.0.1:25254/` stays as-is.
This is the vendored engine's compiled-in cluster identity (upstream
`xerj-org/xerj` v1.0.0-rc.100), not estate configuration. It is not a
configuration knob — the binary hardcodes it and there is no `--cluster-name`
flag or `XERJ_CLUSTER_NAME` env to override it (verified via `strings` on the
binary: no such flag; all 123 `XERJ_*` constants enumerated, none controls the
cluster name).

## Why not patch it
- Renaming the cluster_name requires rebuilding the engine from the upstream
  fork — that is the queued fork-rename goal, not a config/shim change.
- Nothing on the estate consumes `cluster_name` — ES clients see it in a health
  response, but no tool, config, or daemon branches on the string.
- Forcing it would mean either patching upstream source (a 19-crate workspace
  rebuild) or faking it through a proxy — both out of scope for the compat
  layer.

## What DOES identify as argos
- Bin links: `~/.local/bin/argos` → product `bin/argos`
- Pitchfork daemon: `agentic-moment/argos-node`
- MCP entry: gateway tool namespace `argos:xerj_*` (argos server, engine-named
  tools)
- Estate env contract: `ARGOS_URL` / `ARGOS_AUTH` (mapped by `bin/argos-mcp`)
- Docs/README/product identity: argos everywhere

## Consumer-facing invariant
`GET :25254/` returning `"cluster_name":"xerj"` is expected and correct until
the fork rebuild. Any agent seeing that string should read it as "the argos
node" — the pair is registered in lapidary
(`sources/agentic-moment__docs__argos-rename.lapidary`) so detector runs no
longer flag it as a stale ref.
