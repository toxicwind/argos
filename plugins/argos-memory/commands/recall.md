---
description: Recall what the agent has stored about this estate or workflow, instead of re-digging on disk
argument-hint: <topic or blank>
---

Recall the user's stored ARGOS agent memory for $ARGUMENTS (or all of it if blank).

1. `argos_memory_recall` with the topic's keywords. If that returns nothing or
   too little, recall a broader term or omit the key to list what is stored.
2. Answer directly from the recalled facts — do not re-grep the estate for what
   memory already holds.
3. If nothing is stored for the topic, say so and offer to store it on the spot.