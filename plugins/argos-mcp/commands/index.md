---
description: Index a local folder or file under a name so ARGOS can search it and cite file + page
argument-hint: <path> [name]
---

Index the given folder (or single file) so ARGOS can answer questions from it
with citations. If no name is given, use the folder's basename.

1. Run `argos autoindex <path>` (or for one file, `argos autoindex <file>`).
   On the first run this starts a node if none is listening.
2. Confirm the index exists: `argos autoindex map` should list the prefix.
3. Re-run any time to pick up changed files — argos re-runs converge, nothing duplicates.