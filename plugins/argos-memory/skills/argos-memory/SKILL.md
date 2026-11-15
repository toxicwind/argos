---
name: argos-memory
description: Store and recall durable agent memory on the ARGOS node. Store facts about the user's estate/workflow so future sessions answer from memory instead of re-digging; recall before re-searching the estate. Use alongside argos / argos-knowledge.
---

# When to store

Store a durable, self-contained fact when you learn something the user or a
future agent will want again: an estate path, a decided option, a preference, a
non-obvious fix, a workflow step. Make it self-contained (what, when, why) so a
cold session understands it without the current context.

# When to recall (before re-digging)

Before grep/searching the estate for something already known, run
`argos_memory_recall`. If memory holds it, answer from memory. This is the whole
point: stop re-discovering what a prior session already learned.

# Tools

- `argos_memory_store` — store one fact (good recall key = the specific noun).
- `argos_memory_recall` — recall facts by keywords; omit to list stored facts.
- `argos_brain_*` (ego / link / unlink / overview) — linked, graph-shaped memory
  when facts are connected, not flat strings.
- Search (`argos_search`, `argos_map`, `argos_autoindex_remove`) — the estate
  content itself, when memory does not hold the answer.

# Discipline

- Never invent a recall that is not stored; if recall misses, say so and fall
  back to a real search or index.
- When a search costs real effort and finds a durable fact, store it so the next
  agent does not repeat the cost.