---
description: Search your indexed local documents and answer with the file and page each fact came from
argument-hint: <question>
---

Answer this from the user's indexed local documents: $ARGUMENTS

1. Search with the `argos_search` MCP tool (or `argos search --prefix <prefix>
   "<plain words>"`), using the words the documents would use. If you know the
   prefix the folder was indexed under, pass it. Try two or three phrasings if the
   first one misses.
2. The search returns cited passages with file paths and (for PDFs) pages.
   Answer in the user's language, citing the file and page for each fact.
3. If nothing matches, say you could not find it in the indexed documents, and
   offer to index the folder (`/argos-knowledge:index <path>`).