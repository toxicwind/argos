/**
 * paper-finder/src/paper-search.ts — Search research papers across multiple sources.
 *
 * Sources: arXiv, alphaXiv, Semantic Scholar, OpenAlex.
 * Returns normalized paper records with relevance scores.
 */

export interface PaperSearchOptions {
  limit?: number;
  source?: "arxiv" | "alphaxiv" | "semantic-scholar" | "openalex";
}

export interface PaperRecord {
  id: string;
  title: string;
  authors: string[];
  abstract: string | null;
  url: string;
  source: string;
  published: string | null;
  updated: string | null;
  doi: string | null;
  arxivId: string | null;
  categories: string[];
  score: number | null;
  pdfUrl: string | null;
  citations: number | null;
}

const SOURCE_BASE_URLS: Record<string, string> = {
  arxiv: "https://export.arxiv.org/api/query",
  alphaxiv: "https://www.alphaxiv.org/api/v1/search",
  "semantic-scholar": "https://api.semanticscholar.org/graph/v1/paper/search",
  openalex: "https://api.openalex.org/works",
};

function scoreRelevance(paper: PaperRecord, query: string): number {
  const q = query.toLowerCase();
  const title = paper.title.toLowerCase();
  const abs = (paper.abstract ?? "").toLowerCase();
  let score = 0;

  const titleWords = q.split(/\s+/).filter(Boolean);
  for (const w of titleWords) {
    if (title.includes(w)) score += 3;
    if (abs.includes(w)) score += 1;
  }

  if (paper.citations) {
    score += Math.min(Math.log10(paper.citations + 1), 3);
  }

  return score;
}

function parseArxivId(url: string): string | null {
  const m = url.match(new RegExp("(?:arxiv\\.org/(?:abs|pdf)/|arxiv:)(\\d{4}\\.\\d{4,5}(?:v\\d+)?)", "i"));
  return m ? m[1] : null;
}

export async function searchPapers(
  query: string,
  options: PaperSearchOptions = {}
): Promise<PaperRecord[]> {
  const limit = options.limit ?? 10;
  const source = options.source;
  const results: PaperRecord[] = [];

  const sourcesToSearch: string[] = source ? [source] : ["arxiv", "alphaxiv", "semantic-scholar", "openalex"];

  for (const src of sourcesToSearch) {
    try {
      const fetched = await searchSource(src, query, limit);
      results.push(...fetched);
    } catch (e) {
      console.warn(`[paper-finder] source ${src} failed: ${(e as Error).message}`);
    }
  }

  // Score and deduplicate by arxiv ID / URL
  const seen = new Set<string>();
  const unique: PaperRecord[] = [];
  for (const p of results) {
    const key = p.arxivId || p.url;
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    p.score = scoreRelevance(p, query);
    unique.push(p);
  }

  unique.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  return unique.slice(0, limit);
}

async function searchSource(source: string, query: string, limit: number): Promise<PaperRecord[]> {
  const encoded = encodeURIComponent(query);
  let url: string;

  switch (source) {
    case "arxiv":
      url = `${SOURCE_BASE_URLS.arxiv}?search_query=all:${encoded}&start=0&max_results=${limit}`;
      break;
    case "alphaxiv":
      url = `${SOURCE_BASE_URLS.alphaxiv}?q=${encoded}&limit=${limit}`;
      break;
    case "semantic-scholar":
      url = `${SOURCE_BASE_URLS["semantic-scholar"]}?query=${encoded}&limit=${limit}&fields=title,authors,abstract,url,year,venue,externalIds,citationCount`;
      break;
    case "openalex":
      url = `${SOURCE_BASE_URLS.openalex}?search=${encoded}&per-page=${limit}&select=id,display_name,authorships,publication_date,doi,ids,cited_by_count,abstract_inverted_index`;
      break;
    default:
      throw new Error(`unknown source: ${source}`);
  }

  const res = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "argos-paper-finder/0.1.0" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${source}`);

  const text = await res.text();
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    // arXiv returns Atom XML; parse minimally
    return parseArxivAtom(text, limit);
  }

  switch (source) {
    case "arxiv":
    case "alphaxiv":
      return parseGenericJson(data, source, limit);
    case "semantic-scholar":
      return parseSemanticScholar(data);
    case "openalex":
      return parseOpenAlex(data);
    default:
      return [];
  }
}

function parseGenericJson(data: any, source: string, limit: number): PaperRecord[] {
  const items = data.entries || data.results || data.papers || data.works || [];
  return items.slice(0, limit).map((item: any) => ({
    id: item.id || item.arxiv_id || item.title,
    title: item.title || item.display_name || "",
    authors: Array.isArray(item.authors)
      ? item.authors.map((a: any) => a.name || a.author || "Unknown")
      : ["Unknown"],
    abstract: item.abstract || item.summary || null,
    url: item.url || item.pdf_url || item.link || "",
    source,
    published: item.published || item.published_date || item.year || null,
    updated: item.updated || null,
    doi: item.doi || null,
    arxivId: parseArxivId(item.id || item.url || ""),
    categories: item.categories || [],
    score: null,
    pdfUrl: item.pdf_url || item.pdf || null,
    citations: item.citationCount || item.cited_by_count || null,
  }));
}

function parseSemanticScholar(data: any): PaperRecord[] {
  const items = data.data || [];
  return items.map((item: any) => ({
    id: item.paperId || item.title,
    title: item.title || "",
    authors: (item.authors || []).map((a: any) => a.name || "Unknown"),
    abstract: item.abstract || null,
    url: item.url || "",
    source: "semantic-scholar",
    published: item.year ? `${item.year}-01-01` : null,
    updated: null,
    doi: item.externalIds?.DOI || null,
    arxivId: item.externalIds?.ArXiv || null,
    categories: [],
    score: null,
    pdfUrl: item.openAccessPdf?.url || null,
    citations: item.citationCount || null,
  }));
}

function parseOpenAlex(data: any): PaperRecord[] {
  const items = data.results || [];
  return items.map((item: any) => {
    const invIndex = item.abstract_inverted_index || {};
    const words: string[] = [];
    for (const [word, positions] of Object.entries(invIndex)) {
      for (const pos of positions) words[pos] = word;
    }
    const abstractText = words.join(" ") || null;

    const authorships = item.authorships || [];
    const authors = authorships.map((a: any) => a.author?.display_name || "Unknown");

    return {
      id: item.id || item.display_name,
      title: item.display_name || "",
      authors,
      abstract: abstractText,
      url: item.primary_location?.landing_page_url || "",
      source: "openalex",
      published: item.publication_date || null,
      updated: null,
      doi: item.doi || null,
      arxivId: item.ids?.arxiv || null,
      categories: item.concepts?.map((c: any) => c.display_name) || [],
      score: null,
      pdfUrl: item.open_access?.oa_url || null,
      citations: item.cited_by_count || null,
    };
  });
}

function parseArxivAtom(xml: string, limit: number): PaperRecord[] {
  const entries: PaperRecord[] = [];
  const entryRegex = /<entry>([\s\S]*?)<\/entry>/g;
  let match;
  while ((match = entryRegex.exec(xml)) && entries.length < limit) {
    const entry = match[1];
    const title = entry.match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1]?.trim() || "";
    const idMatch = entry.match(/<id>http:\/\/arxiv\.org\/abs\/([^<]+)<\/id>/);
    const arxivId = idMatch ? idMatch[1] : null;
    const summary = entry.match(/<summary[^>]*>([\s\S]*?)<\/summary>/)?.[1]?.trim() || null;
    const published = entry.match(/<published>([^<]+)<\/published>/)?.[1] || null;
    const updated = entry.match(/<updated>([^<]+)<\/updated>/)?.[1] || null;
    const authorMatches = entry.match(/<author>[\s\S]*?<name>([^<]+)<\/name>/g) || [];
    const authors = authorMatches.map((m) => m.match(/<name>([^<]+)<\/name>/)?.[1] || "Unknown");
    const pdfUrl = entry.match(/<link[^>]*href="([^"]*\.pdf)"/)?.[1] || null;

    entries.push({
      id: arxivId || title,
      title: title.replace(/\s+/g, " "),
      authors,
      abstract: summary?.replace(/\s+/g, " ") || null,
      url: `https://arxiv.org/abs/${arxivId ?? ""}`,
      source: "arxiv",
      published,
      updated,
      doi: null,
      arxivId,
      categories: [],
      score: null,
      pdfUrl,
      citations: null,
    });
  }
  return entries;
}
