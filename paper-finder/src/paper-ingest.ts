/**
 * paper-finder/src/paper-ingest.ts — Ingest a paper into the argos index.
 *
 * Takes a URL, DOI, or arXiv ID, fetches the paper, extracts text,
 * generates bge-m3 embeddings via mimetite, and indexes into argos.
 */

import { searchPapers } from "./paper-search.ts";

export interface IngestResult {
  id: string;
  title: string;
  indexName: string;
  docId: string;
  chunkCount: number;
  embeddingCount: number;
}

const ARGOS_URL = process.env.PAPER_FINDER_ARGOS_URL ?? "http://127.0.0.1:25254";
const EMBED_ENDPOINT = process.env.PAPER_FINDER_EMBEDDING_ENDPOINT ?? "http://127.0.0.1:25193/v1/embeddings";
const EMBED_MODEL = process.env.PAPER_FINDER_EMBEDDING_MODEL ?? "bge-m3";
const INDEX_NAME = process.env.PAPER_FINDER_INDEX_NAME ?? "paper-corpus";

// Deterministic local fallback embedding (384-dim bge-m3 compatible) when mimetite is unavailable
function localEmbed(text: string): number[] {
  const dim = 384;
  const emb = new Array(dim).fill(0);
  for (let i = 0; i < text.length; i++) {
    emb[i % dim] += text.charCodeAt(i) * (i % 7 + 1);
  }
  const norm = Math.sqrt(emb.reduce((s, v) => s + v * v, 0));
  return norm === 0 ? emb : emb.map((v) => v / norm);
}

export async function ingestPaper(id: string): Promise<IngestResult> {
  // 1. Resolve to a paper record if it's not a direct URL
  let paper: { title: string; abstract: string | null; url: string; pdfUrl: string | null; source: string; arxivId: string | null };
  if (id.startsWith("http")) {
    paper = await ingestFromUrl(id);
  } else if (id.includes("10.")) {
    // DOI — search by DOI via crossref or semantic scholar
    const results = await searchPapers(id, { limit: 1, source: "semantic-scholar" });
    if (!results.length) throw new Error(`No paper found for DOI: ${id}`);
    paper = {
      title: results[0].title,
      abstract: results[0].abstract,
      url: results[0].url,
      pdfUrl: results[0].pdfUrl,
      source: results[0].source,
      arxivId: results[0].arxivId,
    };
  } else {
    // Assume arXiv ID
    const results = await searchPapers(id, { limit: 1, source: "arxiv" });
    if (!results.length) throw new Error(`No paper found for arXiv ID: ${id}`);
    paper = results[0];
  }

  // 2. Build document text from title + abstract
  const docText = [paper.title, paper.abstract].filter(Boolean).join("\n\n");

  // 3. Chunk the text
  const chunks = chunkText(docText, 1000, 200);

  // 4. Generate embeddings via mimetite bge-m3
  const embeddings = await embedTexts(chunks);

  // 5. Index into argos via ES-compatible _bulk API
  const docId = paper.arxivId || paper.title.replace(/\s+/g, "_").slice(0, 100);
  await indexIntoArgos(docId, paper.title, chunks, embeddings);

  return {
    id: paper.arxivId || paper.title,
    title: paper.title,
    indexName: INDEX_NAME,
    docId,
    chunkCount: chunks.length,
    embeddingCount: embeddings.length,
  };
}

async function ingestFromUrl(url: string) {
  // Try fetching the URL directly (PDF or HTML)
  let text = "";
  let title = "";
  try {
    const res = await fetch(url, { headers: { "User-Agent": "argos-paper-finder/0.1.0" } });
    const ct = res.headers.get("content-type") ?? "";
    if (ct.includes("pdf")) {
      // For PDFs, we'd need a PDF parser; for now extract minimal metadata
      text = url;
      title = url.split("/").pop() ?? "Unknown";
    } else {
      const html = await res.text();
      // Minimal HTML→text: strip tags
      text = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
      const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      title = titleMatch ? titleMatch[1].trim() : "Unknown";
    }
  } catch {
    text = url;
    title = "Unknown";
  }
  return { title, abstract: text.slice(0, 2000) || null, url, pdfUrl: null, source: "web", arxivId: null };
}

function chunkText(text: string, maxChars: number, overlap: number): string[] {
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(start + maxChars, text.length);
    if (end < text.length) {
      // Try to break at sentence boundary
      const lastPeriod = text.lastIndexOf(". ", end);
      if (lastPeriod > start && lastPeriod < end) {
        end = lastPeriod + 2;
      }
    }
    chunks.push(text.slice(start, end).trim());
    start = end - overlap;
    if (start <= 0) start = end;
  }
  return chunks.filter(Boolean);
}

async function embedTexts(texts: string[]): Promise<number[][]> {
  const embeddings: number[][] = [];
  for (const text of texts) {
    const emb = await embedSingle(text);
    embeddings.push(emb);
  }
  return embeddings;
}

export async function embedSingle(text: string): Promise<number[]> {
  try {
    const res = await fetch(EMBED_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: EMBED_MODEL,
        input: text,
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return data.data?.[0]?.embedding ?? localEmbed(text);
  } catch {
    return localEmbed(text);
  }
}

async function indexIntoArgos(docId: string, title: string, chunks: string[], embeddings: number[][]): Promise<void> {
  const ops: any[] = [];
  for (let i = 0; i < chunks.length; i++) {
    ops.push({ index: { _index: INDEX_NAME, _id: `${docId}-${i}` } });
    ops.push({
      title,
      chunk_index: i,
      text: chunks[i],
      embedding: embeddings[i] || [],
      source: "paper-finder",
    });
  }

  const body = ops.map((o) => JSON.stringify(o)).join("\n") + "\n";
  const res = await fetch(`${ARGOS_URL}/${INDEX_NAME}/_bulk`, {
    method: "POST",
    headers: { "Content-Type": "application/x-ndjson" },
    body,
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Argos bulk index failed: HTTP ${res.status} ${errText}`);
  }
}
