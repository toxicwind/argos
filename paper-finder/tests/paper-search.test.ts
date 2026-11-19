/**
 * paper-finder/tests/paper-search.test.ts — Tests for paper search across sources.
 */

import { describe, it, expect } from "bun:test";
import { searchPapers, type PaperRecord } from "../src/paper-search.ts";

describe("paper search", () => {
  it("searches arXiv for a known paper", async () => {
    const results = await searchPapers("attention is all you need", {
      limit: 5,
      source: "arxiv",
    });
    expect(results.length).toBeGreaterThan(0);
    const transformer = results.find((r) => r.title.toLowerCase().includes("attention"));
    expect(transformer).toBeDefined();
    expect(transformer?.source).toBe("arxiv");
    expect(transformer?.arxivId).toMatch(/\d{4}\.\d{4,5}/);
  });

  it("returns normalized paper records", async () => {
    const results = await searchPapers("machine learning", { limit: 3, source: "arxiv" });
    for (const r of results) {
      expect(typeof r.id).toBe("string");
      expect(typeof r.title).toBe("string");
      expect(Array.isArray(r.authors)).toBe(true);
      expect(typeof r.url).toBe("string");
      expect(typeof r.source).toBe("string");
      expect(Array.isArray(r.categories)).toBe(true);
    }
  });

  it("handles empty query gracefully", async () => {
    const results = await searchPapers("", { limit: 5, source: "arxiv" });
    expect(Array.isArray(results)).toBe(true);
  });

  it("limits results correctly", async () => {
    const results = await searchPapers("physics", { limit: 2, source: "arxiv" });
    expect(results.length).toBeLessThanOrEqual(2);
  });

  it("scores relevance by query match", async () => {
    const results = await searchPapers("quantum computing", {
      limit: 10,
      source: "arxiv",
    });
    // First result should have highest score
    for (let i = 1; i < results.length; i++) {
      expect((results[i - 1].score ?? 0) >= (results[i].score ?? 0)).toBe(true);
    }
  });
});
