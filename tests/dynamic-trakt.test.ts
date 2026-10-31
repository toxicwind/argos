/**
 * Dynamic Trakt corpus test — proves argos ES search is NOT fixture-locked to
 * Cosmic Disclosure: every run seeds TWO fresh records pulled live from Trakt
 * (one random popular MOVIE + one random popular TV SHOW, current data) and
 * asserts both are findable by search.
 *
 * Trakt auth: client_id from TRAKT_CLIENT_ID env, falling back to the box's
 * redlight settings.db (same SSOT as coreelec-mcp).
 */
import { afterAll, beforeAll, describe, expect, it } from "bun:test"
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const ARGOS_HOME = "/home/toxic/pens/agentic-moment/products/argos"
const ARGOS_BIN = [`${ARGOS_HOME}/bin/argos`, `${ARGOS_HOME}/bin/xerj`].find((p) => existsSync(p))
if (!ARGOS_BIN) throw new Error("argos binary not found (bin/argos or bin/xerj)")

interface Record {
  title: string
  description: string
  category: string
  lang: string
  group: string
}
interface TraktItem {
  title: string
  year?: number
  overview?: string
}

let proc: Bun.Subprocess | null = null
let port = 0
let dataDir = ""
let movie: TraktItem
let show: TraktItem

async function http(path: string, init?: RequestInit) {
  return fetch(`http://127.0.0.1:${port}${path}`, init)
}

async function probe(p: number) {
  try {
    const r = await fetch(`http://127.0.0.1:${p}/`, { signal: AbortSignal.timeout(1200) })
    return r.ok
  } catch {
    return false
  }
}

async function pickPort(candidates: number[]) {
  for (const p of candidates) {
    if (!(await probe(p))) return p
  }
  throw new Error("no free port for argos test node")
}

async function traktClientId(): Promise<string> {
  if (process.env.TRAKT_CLIENT_ID) return process.env.TRAKT_CLIENT_ID
  const proc = Bun.spawn(
    ["sshpass", "-p", "coreelec", "ssh", "-o", "StrictHostKeyChecking=no", "-o", "UserKnownHostsFile=/dev/null", "root@10.0.0.246",
      "python3 -c \"import sqlite3,json;c=sqlite3.connect('file:/storage/.kodi/userdata/addon_data/plugin.video.redlight/databases/settings.db?ro=1',uri=True);print(json.dumps(dict(c.execute(\\\"SELECT setting_id, setting_value FROM settings WHERE setting_id='trakt.client'\\\"))))\""],
    { stdout: "pipe", stderr: "pipe" },
  )
  const out = await new Response(proc.stdout).text()
  await proc.exited
  const j = JSON.parse(out.trim().split("\n").filter((l) => l.startsWith("{")).pop() ?? "{}") as Record<string, string>
  if (!j["trakt.client"]) throw new Error("no TRAKT_CLIENT_ID env and box settings.db has no trakt.client")
  return j["trakt.client"]
}

async function traktGetRandom(path: string, clientId: string, perPage = 20): Promise<TraktItem> {
  const page = 1 + Math.floor(Math.random() * 20)
  const r = await fetch(`https://api.trakt.tv${path}?extended=full&page=${page}&limit=${perPage}`, {
    headers: { "trakt-api-version": "2", "trakt-api-key": clientId },
    signal: AbortSignal.timeout(20000),
  })
  if (!r.ok) throw new Error(`trakt ${r.status} on ${path}`)
  const items = (await r.json()) as unknown as TraktItem[]
  const withOverview = items.filter((i) => i.overview && i.title)
  if (withOverview.length === 0) throw new Error(`no usable items on ${path} page ${page}`)
  return withOverview[Math.floor(Math.random() * withOverview.length)]
}

beforeAll(async () => {
  const clientId = await traktClientId()
  movie = await traktGetRandom("/movies/popular", clientId)
  show = await traktGetRandom("/shows/popular", clientId)
  console.log(`DYNAMIC CORPUS: movie="${movie.title} (${movie.year})" show="${show.title} (${show.year})"`)

  dataDir = mkdtempSync(join(tmpdir(), "argos-trakt-test-"))
  const corpusDir = join(dataDir, "corpus")
  await Bun.$`mkdir -p ${corpusDir}`

  const toRecord = (item: TraktItem, category: string): Record => ({
    title: `${item.title} (${item.year ?? ""})`.trim(),
    description: item.overview ?? "",
    category,
    lang: "eng",
    group: "trakt",
  })
  const records = [toRecord(movie, "movie"), toRecord(show, "tvshow")]
  writeFileSync(join(corpusDir, "trakt-dynamic.jsonl"), records.map((r) => JSON.stringify(r)).join("\n") + "\n")

  port = await pickPort([19202, 19203, 19204])

  proc = Bun.spawn([ARGOS_BIN, "--insecure", "--data-dir", dataDir, "--port", String(port)], {
    stdout: "pipe",
    stderr: "pipe",
  })

  const deadline = Date.now() + 30000
  while (Date.now() < deadline) {
    try {
      const r = await http("/")
      if (r.ok) break
    } catch { /* not up yet */ }
    await new Promise((res) => setTimeout(res, 250))
  }
  const health = await http("/")
  expect(health.ok).toBe(true)

  const indexer = Bun.spawn(
    [ARGOS_BIN, "--url", `http://127.0.0.1:${port}`, "autoindex", corpusDir],
    { stdout: "pipe", stderr: "pipe" },
  )
  const idxErr = await indexer.stderr?.text()
  await indexer.exited
  if (indexer.exitCode !== 0) {
    console.log("AUTOIDX ERR:", (idxErr ?? "").slice(0, 2500))
  }
  expect(indexer.exitCode).toBe(0)
})

afterAll(async () => {
  if (proc) {
    proc.kill("SIGTERM")
    try { await proc.exited } catch { /* already dead */ }
    proc = null
  }
  if (dataDir && existsSync(dataDir)) rmSync(dataDir, { recursive: true, force: true })
})

async function searchTitles(q: string): Promise<string[]> {
  const r = await http(`/ax-*/_search?q=${encodeURIComponent(q)}&size=10`)
  expect(r.ok).toBe(true)
  const json = (await r.json()) as unknown as { hits?: { hits?: Array<{ _source?: { title?: string } }> } }
  return (json.hits?.hits ?? []).map((h) => h._source?.title ?? "")
}

describe("dynamic Trakt corpus (random movie + random tv show, fresh every run)", () => {
  it("finds the randomly-picked MOVIE from Trakt by its title", async () => {
    const titles = await searchTitles(movie.title)
    expect(titles.some((t) => t.includes(movie.title))).toBe(true)
  })

  it("finds the randomly-picked TV SHOW from Trakt by its title", async () => {
    const titles = await searchTitles(show.title)
    expect(titles.some((t) => t.includes(show.title))).toBe(true)
  })

  it("returns nothing for a term absent from the dynamic corpus", async () => {
    const titles = await searchTitles("definitely-not-in-this-corpus-xyz")
    expect(titles.length).toBe(0)
  })
})
