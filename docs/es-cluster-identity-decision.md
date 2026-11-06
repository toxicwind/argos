# ES cluster identity: renamed with the fork (2026-11-06, superseded)

> **Superseded same-day.** The original decision (leave `cluster_name: "xerj"`
> as engine-internal, document it) held for the vendored upstream binary. The
> architect overruled it hours later: the rename goal moved from the backlog to
> execution, and the cluster identity is part of the identity. This doc records
> the reversal and the outcome.

## Outcome

The estate fork [`toxicwind/argos-engine`](https://github.com/toxicwind/argos-engine)
renamed the engine source (lapidary 1268 edits / 668 files + straggler seds),
rebuilt, and swapped under pitchfork. The cluster identity is now:

```json
{"cluster_name":"argos","cluster_uuid":"argos-cluster-0000-0000-0000-000000000000","version":{"number":"8.13.0"}}
```

- `cluster_name: "argos"` — reported by `GET http://127.0.0.1:25254/` and
  `/_cluster/health` (green, 92/92 shards after 9 dead 0b shards were dropped).
- The rename covers every layer: crate names, the `XERJ_*`→`ARGOS_*` env
  contract, MCP tool names (`argos_search`…), proto services
  (`ArgosSearch`/`ArgosHub`), the `/_xerj/*` operator namespace → `/_argos/*`,
  and the cluster wire magic (`XERJCLUS` → `ARGOCLUS`).
- Original rationale (binary is ground truth, docs lie) — kept, but the binary
  was changed instead of the docs. `strings bin/argos | grep -ci xerj` = 0
  (was 1484).

## Lesson

"Engine-internal identity" is not a reason to stop a rename — it's a scope
item. When the rename tooling (lapidary) already rewrites source at scale, the
compiled artifact is just one rebuild away from matching the docs.
