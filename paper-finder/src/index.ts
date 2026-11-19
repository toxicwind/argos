/**
 * paper-finder/src/index.ts — CLI entry point for the argos paper finder.
 *
 * Commands:
 *   argos paper search <query> [--limit N] [--source arxiv|alphaxiv|semantic-scholar|openalex]
 *   argos paper ingest <url|doi|arxiv-id>
 *   argos paper dedupe [--threshold 0.85]
 *   argos paper summarize <paper-id>
 *
 * Maximal full grade stack: Bun 1.4.4 owner + Rust napi-rs + Tau agent orchestration
 * + Mimetite model routing (:25193) + bge-m3 embeddings + arXiv/alphaXiv/Semantic Scholar/OpenAlex sources.
 */

import { searchPapers } from "./paper-search.ts";
import { ingestPaper } from "./paper-ingest.ts";
import { dedupePapers } from "./paper-dedupe.ts";
import { summarizePaper } from "./paper-summarize.ts";

const USAGE = `argos paper — research paper finder & ingester (Bun 1.4.4 + Rust + Tau + Mimetite)

USAGE:
  argos paper search <query> [--limit N] [--source <arxiv|alphaxiv|semantic-scholar|openalex>]
  argos paper ingest <url|doi|arxiv-id>
  argos paper dedupe [--threshold 0.85]
  argos paper summarize <paper-id>

EXAMPLES:
  argos paper search "attention is all you need" --limit 10 --source arxiv
  argos paper ingest https://arxiv.org/abs/1706.03762
  argos paper dedupe --threshold 0.85
  argos paper summarize 1706.03762

ENV:
  PAPER_FINDER_ARGOS_URL      argos node URL (default: http://127.0.0.1:25254)
  PAPER_FINDER_INDEX_NAME     target index (default: paper-corpus)
  PAPER_FINDER_EMBEDDING_ENDPOINT  bge-m3 via mimetite (default: http://127.0.0.1:25193/v1/embeddings)
  PAPER_FINDER_SUMMARY_ENDPOINT    summary LLM (default: https://freeinference.org/v1)
`;

async function main() {
  const args = process.argv.slice(2);
  const command = args[0];

  if (!command || command === "--help" || command === "-h") {
    console.log(USAGE);
    process.exit(0);
  }

  try {
    switch (command) {
      case "search": {
        const query = args[1];
        if (!query) {
          console.error("ERROR: search requires a query argument");
          console.log(USAGE);
          process.exit(2);
        }
        let limit = 10;
        let source: string | undefined;
        for (let i = 2; i < args.length; i++) {
          if (args[i] === "--limit" && args[i + 1]) {
            limit = parseInt(args[i + 1], 10);
            i++;
          } else if (args[i] === "--source" && args[i + 1]) {
            source = args[i + 1];
            i++;
          }
        }
        const results = await searchPapers(query, { limit, source });
        console.log(`\n📄 Found ${results.length} papers for: "${query}"\n`);
        for (const r of results) {
          console.log(`  ${r.id}  ${r.score?.toFixed(3) ?? "n/a"}`);
          console.log(`    ${r.title}`);
          console.log(`    ${r.authors.join(", ")}`);
          console.log(`    ${r.source} — ${r.published ?? "unknown date"}`);
          console.log(`    ${r.url}`);
          console.log(`    ${r.abstract?.slice(0, 200) ?? ""}...`);
          console.log("");
        }
        break;
      }
      case "ingest": {
        const id = args[1];
        if (!id) {
          console.error("ERROR: ingest requires a URL, DOI, or arXiv ID");
          console.log(USAGE);
          process.exit(2);
        }
        const result = await ingestPaper(id);
        console.log(`\n✅ Ingested: ${result.id}`);
        console.log(`   Title: ${result.title}`);
        console.log(`   Index: ${result.indexName} / ${result.docId}`);
        console.log(`   Chunks: ${result.chunkCount}`);
        console.log(`   Embeddings: ${result.embeddingCount}\n`);
        break;
      }
      case "dedupe": {
        let threshold = 0.85;
        for (let i = 2; i < args.length; i++) {
          if (args[i] === "--threshold" && args[i + 1]) {
            threshold = parseFloat(args[i + 1]);
            i++;
          }
        }
        const result = await dedupePapers({ threshold });
        console.log(`\n🔀 Dedupe complete (threshold: ${threshold})`);
        console.log(`   Before: ${result.beforeCount} papers`);
        console.log(`   After:  ${result.afterCount} papers`);
        console.log(`   Removed: ${result.removedCount} near-duplicates\n`);
        break;
      }
      case "summarize": {
        const id = args[1];
        if (!id) {
          console.error("ERROR: summarize requires a paper ID");
          console.log(USAGE);
          process.exit(2);
        }
        const summary = await summarizePaper(id);
        console.log(`\n📝 Summary for ${id}:`);
        console.log(`   ${summary.title}`);
        console.log(`   ${summary.summary}\n`);
        break;
      }
      default: {
        console.error(`ERROR: unknown command "${command}"`);
        console.log(USAGE);
        process.exit(2);
      }
    }
  } catch (e) {
    console.error(`ERROR: ${(e as Error).message}`);
    process.exit(1);
  }
}

main();
