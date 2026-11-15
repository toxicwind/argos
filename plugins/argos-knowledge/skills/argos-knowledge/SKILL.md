---
name: argos-knowledge
description: Search the user's indexed local documents (AGENTS/docs/mail/PDFs) with ARGOS and answer with file + page citations. Use whenever the user asks about their own folders, notes, mail, contracts, or imported documents, or before answering a question that may live in their files.
---

# When to use

Use ARGOS to answer from the user's own files whenever:

- they reference a folder, document, note, mail export, contract, or PDF;
- a fact they need may already be in their indexed docs rather than online;
- they ask "find X in my documents/mail/contracts".

If nothing is indexed yet, tell them and offer `argos autoindex <path>` (or the
`/argos-knowledge:index` command). The tool names in this plugin are `argos_*`
(argos_search, argos_map, argos_autoindex_remove, ...); the MCP server is
`argos mcp` talking to the local node.

# How to search

1. `argos_search` with the words the documents would use; try 2-3 phrasings if
   the first misses. If you know the index prefix, pass it.
2. Answer in the user's language. Cite the file and (for PDFs) the page each
   fact came from. If the answer is not in the documents, say so plainly —
   never invent a citation.
3. The node also exposes agent memory (`argos_memory_store` / `argos_memory_recall`)
   and brain/ego tools (`argos_brain_*`) for related knowledge, when those apply.