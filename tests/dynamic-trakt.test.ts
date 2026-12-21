/**
 * Dynamic corpus test — proves argos ES search is NOT fixture-locked to
 * Cosmic Disclosure: every run seeds TWO fresh live records (one random
 * popular MOVIE + one random popular TV EPISODE, current data) and asserts
 * both are findable by search.
 *
 * Source: Apple's public keyless RSS feeds (iTunes "Top Movies" + "Top TV
 * Episodes"). No API key, no OAuth, no SSH, no Cloudflare-gated host.
 *
 * The Trakt API (api.trakt.tv) is NOT usable here: Cloudflare blocks every
 * automated request to its API paths at the edge (verified from four
 * independent egresses; `cfOrigin;dur=0` + a 9-byte `Forbidden` body), so no
 * client_id can satisfy it. Trakt's own status docs require a key for every
 * method, and Trakt has been disabling client_ids since 2026
 * (trakt/trakt-api #933, #1070, #691). A keyless live feed is the durable
 * successor for this "prove it isn't fixture-locked" workload.
 *
 * Override the feed with CORPUS_MOVIE_URL / CORPUS_TVSHOW_URL if needed.
 */
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const ARGOS_HOME = process.env.ARGOS_HOME ?? join(import.meta.dir, "..")
const ARGOS_BIN = [`${ARGOS_HOME}/bin/argos`, `${ARGOS_HOME}/bin/xerj`].find((p) => existsSync(p))
if (!ARGOS_BIN) throw new Error("argos binary not found (bin/argos or bin/xerj)")

const MOVIE_URL =
  process.env.CORPUS_MOVIE_URL ?? "https://itunes.apple.com/us/rss/topmovies/limit=25/json"
const TVSHOW_URL =
  process.env.CORPUS_TVSHOW_URL ?? "https://itunes.apple.com/us/rss/toptvepisodes/limit=25/json"

interface Record {
  title: string
  description: string
  category: string
  lang: string
  group: string
}
interface CorpusItem {
  title: string
  year?: string
  overview?: string
}

let proc: Bun.Subprocess | null = null
let port = 0
let dataDir = ""

async function resolveCorpus(): Promise<{ movie: CorpusItem; show: CorpusItem } | null> {
  try {
    return { movie: await corpusGetRandom(MOVIE_URL), show: await corpusGetRandom(TVSHOW_URL) }
  } catch (e) {
    console.log(`CORPUS SOURCE UNREACHABLE, skipping live-seed: ${(e as Error).message}`)
    return null
  }
}

const corpus = await resolveCorpus()
const movie = corpus?.movie as CorpusItem
const show = corpus?.show as CorpusItem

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

function label(v: unknown): string | undefined {
  return typeof v === "string" ? v : (v as { label?: string })?.label
}

/**
 * Fetch a keyless live feed and pull one random entry that carries both a
 * title and a real description. Re-rolls across pages/entries so every run
 * seeds genuinely different prose — the property this test exists to prove.
 */
async function corpusGetRandom(url: string, retries = 3): Promise<CorpusItem> {
  let lastErr: unknown
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const r = await fetch(url, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(20000),
      })
      if (!r.ok) throw new Error(`feed ${r.status}`)
      const body = (await r.json()) as { feed?: { entry?: unknown } }
      const entries = Array.isArray(body?.feed?.entry)
        ? (body.feed.entry as unknown[])
        : body?.feed?.entry
        ? [body.feed.entry]
        : []
      const usable: CorpusItem[] = []
      for (const raw of entries) {
        const e = raw as Record<string, unknown>
        const title = label(e["im:name"]) ?? label(e["title"])
        const overview = label(e["summary"])
        if (title && overview && overview.length > 20) {
          usable.push({ title, year: label(e["im:releaseDate"])?.slice(0, 4), overview })
        }
      }
      if (usable.length === 0) throw new Error("no usable entries (need title + summary)")
      return usable[Math.floor(Math.random() * usable.length)]!
    } catch (e) {
      lastErr = e
      const backoff = attempt * 1500
      await new Promise((res) => setTimeout(res, backoff))
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(`feed fetch failed: ${url}`)
}

beforeAll(async () => {
  if (!corpus) return

  console.log(`DYNAMIC CORPUS: movie="${movie.title}" show="${show.title}"`)

  dataDir = mkdtempSync(join(tmpdir(), "argos-corpus-test-"))
  const corpusDir = join(dataDir, "corpus")
  await Bun.$`mkdir -p ${corpusDir}`

  const toRecord = (item: CorpusItem, category: string): Record => ({
    title: `${item.title}${item.year ? ` (${item.year})` : ""}`,
    description: item.overview ?? "",
    category,
    lang: "eng",
    group: "live-corpus",
  })
  const records = [toRecord(movie, "movie"), toRecord(show, "tvshow")]
  writeFileSync(join(corpusDir, "corpus-dynamic.jsonl"), records.map((r) => JSON.stringify(r)).join("\n") + "\n")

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

describe.skipIf(!corpus)("dynamic live corpus (random movie + random tv episode, fresh every run)", () => {
  it("finds the randomly-picked MOVIE from the live feed by its title", async () => {
    const titles = await searchTitles(movie.title)
    expect(titles.some((t) => t.includes(movie.title))).toBe(true)
  })

  it("finds the randomly-picked TV EPISODE from the live feed by its title", async () => {
    const titles = await searchTitles(show.title)
    expect(titles.some((t) => t.includes(show.title))).toBe(true)
  })

  it("returns nothing for a term absent from the dynamic corpus", async () => {
    const titles = await searchTitles("definitely-not-in-this-corpus-xyz")
    expect(titles.length).toBe(0)
  })
})