# ARGOS Memory: agent persistence on the ARGOS node

The cutting-edge layer beyond xerj's search pair. ARGOS exposes an agent-memory
lane (`/_memory`) plus `argos_memory_store` / `argos_memory_recall`, and the
brain/ego tools (`argos_brain_*`, `argos_brain_ego`, `argos_brain_link`,
`argos_brain_overview`). This plugin wires an agent into that lane so it:

- **stores** durable facts (estate layout, workflow, prior decisions) instead of
  re-discovering them every session;
- **recalls** them from a cold start, so an interrupted or new agent answers from
  what it already learned rather than re-digging the estate.

It shares the same `argos mcp` server as `argos` / `argos-knowledge` and is
installed alongside them. Facts live in the local node's data dir — nothing
leaves your machine.

## Install

```bash
claude plugin marketplace add toxicwind/argos
claude plugin install argos-memory@argos
```

## Use

- `/argos-memory:mem <fact>` — store a durable fact (self-contained: what/when/why).
- `/argos-memory:recall <topic>` — recall stored facts for a topic (blank = all).
- Ask in plain words ("what did we decide about the tailnet?") — the skill tells
  the agent to recall before re-digging.

The `argos_brain_*` tools add linked, browsable memory (ego, links, overview)
for when facts are not flat strings but a connected graph.