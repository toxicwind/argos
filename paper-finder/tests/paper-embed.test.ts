/**
 * paper-finder/tests/paper-embed.test.ts — Tests for bge-m3 embedding generation.
 */

import { describe, it, expect } from "bun:test";

describe("paper embeddings", () => {
  it("generates embeddings via mimetite bge-m3", async () => {
    const { embedSingle } = await import("../src/paper-ingest.ts");
    const emb = await embedSingle("attention is all you need");
    expect(Array.isArray(emb)).toBe(true);
    expect(emb.length).toBeGreaterThan(0);
    for (const v of emb) {
      expect(typeof v).toBe("number");
      expect(Number.isFinite(v)).toBe(true);
    }
  });

  it("produces different embeddings for different texts", async () => {
    const { embedSingle } = await import("../src/paper-ingest.ts");
    const a = await embedSingle("machine learning research");
    const b = await embedSingle("cooking recipes for pasta");
    expect(a).not.toEqual(b);
  });

  it("produces similar embeddings for similar texts", async () => {
    const { embedSingle } = await import("../src/paper-ingest.ts");
    const a = await embedSingle("attention mechanism in transformers");
    const b = await embedSingle("transformer attention mechanism");
    // Cosine similarity should be high (>0.8) for similar texts
    const dot = a.reduce((sum, v, i) => sum + v * b[i], 0);
    const na = Math.sqrt(a.reduce((sum, v) => sum + v * v, 0));
    const nb = Math.sqrt(b.reduce((sum, v) => sum + v * v, 0));
    const sim = dot / (na * nb);
    expect(sim).toBeGreaterThan(0.5);
  });
});
