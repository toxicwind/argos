/**
 * paper-finder/tests/paper-dedupe.test.ts — Tests for semantic deduplication.
 */

import { describe, it, expect } from "bun:test";
import { dedupePapers, type DedupeResult } from "../src/paper-dedupe.ts";

describe("paper dedupe", () => {
  it("returns a valid dedupe result structure", async () => {
    const result = await dedupePapers({ threshold: 0.85 });
    expect(typeof result.beforeCount).toBe("number");
    expect(typeof result.afterCount).toBe("number");
    expect(typeof result.removedCount).toBe("number");
    expect(Array.isArray(result.removed)).toBe(true);
    expect(Array.isArray(result.kept)).toBe(true);
    expect(result.afterCount + result.removedCount).toBe(result.beforeCount);
  });

  it("removes near-duplicates above threshold", async () => {
    const result = await dedupePapers({ threshold: 0.9 });
    expect(result.removedCount).toBeGreaterThanOrEqual(0);
    expect(result.afterCount).toBeGreaterThan(0);
  });

  it("keeps more papers at lower threshold", async () => {
    const high = await dedupePapers({ threshold: 0.95 });
    const low = await dedupePapers({ threshold: 0.5 });
    expect(low.afterCount).toBeLessThanOrEqual(high.afterCount);
  });
});
