/**
 * paper-finder/src/paper-dedupe.ts — Semantic deduplication of papers.
 *
 * Uses bge-m3 embeddings + cosine similarity to find near-duplicate papers
 * across sources (arXiv vs alphaXiv vs Semantic Scholar often have the same paper).
 */

import { searchPapers, PaperRecord } from "./paper-search.ts";
import { embedSingle } from "./paper-ingest.ts";

const SIMILARITY_THRESHOLD = parseFloat(process.env.PAPER_FINDER_DEDUPE_THRESHOLD ?? "0.85");
const EMBED_MODEL = process.env.PAPER_FINDER_EMBEDDING_MODEL ?? "bge-m3";
const EMBED_ENDPOINT = process.env.PAPER_FINDER_EMBEDDING_ENDPOINT ?? "http://127.0.0.1:25193/v1/embeddings";

export interface DedupeResult {
  beforeCount: number;
  afterCount: number;
  removedCount: number;
  removed: PaperRecord[];
  kept: PaperRecord[];
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export async function dedupePapers(options: { threshold?: number } = {}): Promise<DedupeResult> {
  const threshold = options.threshold ?? SIMILARITY_THRESHOLD;

  // Fetch all papers from all sources (broad query to get everything)
  const allPapers: PaperRecord[] = [];
  for (const source of ["arxiv", "alphaxiv", "semantic-scholar", "openalex"]) {
    try {
      const results = await searchPapers("", { limit: 100, source });
      allPapers.push(...results);
    } catch {
      // skip source on error
    }
  }

  // Deduplicate by arxiv ID first (exact match)
  const seenIds = new Set<string>();
  const exactUnique: PaperRecord[] = [];
  for (const p of allPapers) {
    const key = p.arxivId || p.url;
    if (key && seenIds.has(key)) continue;
    if (key) seenIds.add(key);
    exactUnique.push(p);
  }

  // Semantic dedupe on title + abstract embeddings
  const embeddings: number[][] = [];
  for (const p of exactUnique) {
    const text = `${p.title}\n${p.abstract ?? ""}`;
    const emb = await embedSingle(text);
    embeddings.push(emb);
  }

  const kept: PaperRecord[] = [];
  const removed: PaperRecord[] = [];
  const removedIds = new Set<number>();

  for (let i = 0; i < exactUnique.length; i++) {
    if (removedIds.has(i)) continue;
    kept.push(exactUnique[i]);
    for (let j = i + 1; j < exactUnique.length; j++) {
      if (removedIds.has(j)) continue;
      const sim = cosineSimilarity(embeddings[i], embeddings[j]);
      if (sim >= threshold) {
        removedIds.add(j);
        removed.push(exactUnique[j]);
      }
    }
  }

  return {
    beforeCount: allPapers.length,
    afterCount: kept.length,
    removedCount: removed.length,
    removed,
    kept,
  };
}
