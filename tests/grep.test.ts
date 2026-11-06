import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";

const BIN = new URL("../bin/argos-grep", import.meta.url).pathname;

function run(args: string[]) {
  const res = spawnSync("bun", [BIN, ...args], {
    encoding: "utf8",
    timeout: 30000,
    env: { ...process.env, ARGOS_URL: process.env.ARGOS_URL ?? "http://127.0.0.1:25254" },
  });
  return { out: res.stdout ?? "", err: res.stderr ?? "", exit: res.status ?? -1 };
}

describe("argos-grep (grep-shaped entry into argos corpora)", () => {
  it("prints usage and exits 2 with no pattern", () => {
    const { out, exit } = run([]);
    expect(exit).toBe(2);
    expect(out).toContain("usage: argos-grep");
  });

  it("finds a known phrase in pens-corpus with ax_path hits", () => {
    const { out, exit } = run(["GraalVM"]);
    expect(exit).toBe(0);
    expect(out).toContain("SKILL.md");
    expect(out).toContain("score");
    expect(out).toContain("GraalVM");
  });

  it("--json emits parseable JSON with path + snippet fields", () => {
    const { out, exit } = run(["--json", "GraalVM"]);
    expect(exit).toBe(0);
    const rows = JSON.parse(out);
    expect(Array.isArray(rows)).toBe(true);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(typeof r.path).toBe("string");
      expect(typeof r.snippet).toBe("string");
    }
  });

  it("returns exit 1 with a clear message on zero hits (grep semantics)", () => {
    const { out, exit } = run(["--corpus", "pens-corpus", "qxzzyxwvu424242"]);
    expect(exit).toBe(1);
    expect(out).toContain("no hits");
  });
});
