---
description: Store a durable fact about the user's estate or workflow so you can recall it later (replaces re-discovering it)
argument-hint: <fact>
---

Store $ARGUMENTS as a durable, self-contained fact in ARGOS agent memory.

1. Make the fact self-contained: what, when, why — so a future cold session
   understands it without context.
2. `argos_memory_store` with that fact as the value and a good recall key
   (the specific noun, not a category).
3. Answer with one line: what you stored under which key.