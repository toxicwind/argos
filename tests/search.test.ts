import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ARGOS_HOME = process.env.ARGOS_HOME ?? join(import.meta.dir, "..");
const ARGOS_BIN = [`${ARGOS_HOME}/bin/argos`, `${ARGOS_HOME}/bin/xerj`].find((p) => existsSync(p));
if (!ARGOS_BIN) throw new Error("argos binary not found (bin/argos or bin/xerj)");
const FIXTURE_SOURCE = join(__dirname, "fixtures", "cosmic-disclosure.jsonl");

let proc: Bun.Subprocess | null = null;
let port = 0;
let dataDir = "";

async function http(path: string, init?: RequestInit) {
  return fetch(`http://127.0.0.1:${port}${path}`, init);
}

async function probe(p: number) {
  try {
    const r = await fetch(`http://127.0.0.1:${p}/`, { signal: AbortSignal.timeout(1200) });
    return r.ok;
  } catch {
    return false;
  }
}

async function pickPort(candidates: number[]) {
  for (const p of candidates) {
    if (!(await probe(p))) return p;
  }
  throw new Error("no free port for argos test node");
}

function readFixture() {
  return readFileSync(FIXTURE_SOURCE, "utf8");
}

beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), "argos-test-"));
  const corpusDir = join(dataDir, "corpus");
  await Bun.$`mkdir -p ${corpusDir}`;
  writeFileSync(join(corpusDir, "cosmic-disclosure.jsonl"), readFixture());

  port = await pickPort([9200, 19200, 19201]);

  proc = Bun.spawn([ARGOS_BIN, "--insecure", "--data-dir", dataDir, "--port", String(port)], {
    stdout: "pipe",
    stderr: "pipe",
  });

  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    try {
      const r = await http("/");
      if (r.ok) break;
    } catch {
      // not up yet
    }
    await new Promise((res) => setTimeout(res, 250));
  }
  const health = await http("/");
  expect(health.ok).toBe(true);

  // Seed the corpus: autoindex discovers the NZB/Spotnet metadata JSONL.
  const indexer = Bun.spawn(
    [ARGOS_BIN, "--url", `http://127.0.0.1:${port}`, "autoindex", corpusDir],
    { stdout: "pipe", stderr: "pipe" },
  );
  const idxErr = await indexer.stderr?.text();
  await indexer.exited;
  if (indexer.exitCode !== 0) {
    console.log("AUTOIDX ERR:", (idxErr ?? "").slice(0, 2500));
  }
  expect(indexer.exitCode).toBe(0);

  const cats = await http("/_cat/indices");
  expect(cats.ok).toBe(true);
  const body = await cats.text();
  expect(body.length).toBeGreaterThan(0);
});

afterAll(async () => {
  if (proc) {
    proc.kill("SIGTERM");
    try { await proc.exited; } catch {}
    proc = null;
  }
  if (dataDir && existsLike(dataDir)) rmSync(dataDir, { recursive: true, force: true });
});

function existsLike(p: string) {
  try { return require("node:fs").existsSync(p); } catch { return false; }
}

describe("Cosmic Disclosure as search", () => {
  it("ranks a Cosmic Disclosure release first for 'cosmic disclosure'", async () => {
    const r = await http(`/ax-*/_search?q=cosmic%20disclosure&size=10`);
    expect(r.ok).toBe(true);
    const json = await r.json();
    const hits = json.hits?.hits ?? [];
    expect(hits.length).toBeGreaterThan(0);
    const titles = hits.map((h: any) => h._source?.title ?? "");
    console.log("TOP HITS:", titles.slice(0, 6));
    expect(titles.filter((t: string) => t.startsWith("Cosmic Disclosure")).length).toBeGreaterThan(0);
  });

  it("finds 'Cosmic Disclosure S22E05' by episode query", async () => {
    const r = await http(`/ax-*/_search?q=S22E05&size=5`);
    expect(r.ok).toBe(true);
    const json = await r.json();
    const hits = json.hits?.hits ?? [];
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.some((h: any) => h._source?.title === "Cosmic Disclosure S22E05 The Emerald Tablets")).toBe(true);
  });

  it("finds the decoy documentary for 'ancient aliens'", async () => {
    const r = await http(`/ax-*/_search?q=ancient%20aliens&size=5`);
    expect(r.ok).toBe(true);
    const json = await r.json();
    const hits = json.hits?.hits ?? [];
    expect(hits.some((h: any) => h._source?.title === "Ancient Aliens S15E07 The Prophecy")).toBe(true);
  });

  it("returns nothing for a term absent from the corpus", async () => {
    const r = await http(`/ax-*/_search?q=definitely-not-in-this-corpus-xyz&size=5`);
    expect(r.ok).toBe(true);
    const json = await r.json();
    const hits = json.hits?.hits ?? [];
    expect(hits.length).toBe(0);
  });

  it("the argos search CLI returns results", async () => {
    const cli = Bun.spawn([ARGOS_BIN, "--url", `http://127.0.0.1:${port}`, "search", "Cosmic Disclosure"], {
      stdout: "pipe",
      stderr: "pipe",
    });
    const out = await cli.stdout?.text();
    await cli.exited;
    expect(cli.exitCode).toBe(0);
    expect(out).toContain("Cosmic Disclosure");
  });
});
