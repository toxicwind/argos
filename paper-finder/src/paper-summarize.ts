/**
 * paper-finder/src/paper-summarize.ts — Summarize a paper using an LLM via mimetite.
 *
 * Routes through mimetite (:25193) to the summary model (deepseek-v4-flash via freeinference,
 * or nemotron-3.5-super-vl via mimetite) for a concise summary.
 */

export interface PaperSummary {
  id: string;
  title: string;
  summary: string;
  keyPoints: string[];
}

const SUMMARY_ENDPOINT = process.env.PAPER_FINDER_SUMMARY_ENDPOINT ?? "https://freeinference.org/v1";
const SUMMARY_MODEL = process.env.PAPER_FINDER_SUMMARY_MODEL ?? "deepseek-v4-flash";

export async function summarizePaper(id: string): Promise<PaperSummary> {
  // First try to find the paper by ID (arXiv ID or URL)
  const results = await (await fetch(`http://127.0.0.1:25254/paper-corpus/_search?q=id:${encodeURIComponent(id)}`, {
    headers: { "Content-Type": "application/json" },
  })).json();

  let paperText = "";
  let title = id;

  if (results.hits?.hits?.length) {
    const hit = results.hits.hits[0];
    title = hit._source.title || id;
    paperText = hit._source.text || hit._source.abstract || "";
  } else {
    // Not in argos index; search web sources
    const { searchPapers } = await import("./paper-search.ts");
    const found = await searchPapers(id, { limit: 1, source: "arxiv" });
    if (found.length) {
      title = found[0].title;
      paperText = found[0].abstract ?? "";
    } else {
      throw new Error(`Paper not found: ${id}`);
    }
  }

  if (!paperText) {
    throw new Error(`No text available for paper: ${id}`);
  }

  const prompt = `Summarize the following research paper in 3-5 sentences, then list 3-5 key points as bullet items.

TITLE: ${title}

TEXT:
${paperText.slice(0, 8000)}

Provide a concise summary and key points.`;

  const summary = await llmComplete(prompt);
  const keyPoints = extractKeyPoints(summary);

  return {
    id,
    title,
    summary: summary.split("\n\n")[0] || summary,
    keyPoints,
  };
}

async function llmComplete(prompt: string): Promise<string> {
  const res = await fetch(`${SUMMARY_ENDPOINT}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: SUMMARY_MODEL,
      messages: [
        { role: "system", content: "You are a research paper summarizer. Be concise and accurate." },
        { role: "user", content: prompt },
      ],
      temperature: 0.3,
      max_tokens: 1000,
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`LLM summary failed: HTTP ${res.status} ${errText}`);
  }
  const data = await res.json();
  return data.choices?.[0]?.message?.content || "Summary unavailable.";
}

function extractKeyPoints(summary: string): string[] {
  const lines = summary.split("\n");
  const points: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("- ") || trimmed.startsWith("• ") || /^\d+\./.test(trimmed)) {
      points.push(trimmed.replace(/^[-•]\s*/, "").replace(/^\d+\.\s*/, ""));
    }
  }
  return points.slice(0, 5);
}
