// TDD: cosmic-disclosure search index in argos (BM25+vector hybrid).
// RED: index "cosmic_disclosure" does not exist yet / not searchable.
// GREEN after: ingest fixtures -> search "Cosmic Disclosure" returns them.
//
// Run: bun test tests/cosmic-disclosure-search.test.ts
// Contract: argos ES-wire API on :9200 (booted insecure dev) or argos CLI.

import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const ARGOS = process.env.ARGOS_URL ?? "http://127.0.0.1:9200";
const INDEX = "cosmic_disclosure";

function apiKey(): string | null {
	if (process.env.ARGOS_API_KEY) return process.env.ARGOS_API_KEY.trim();
	const path = process.env.ARGOS_ADMIN_KEY ?? join(homedir(), ".argos-data", "admin.key");
	try {
		if (existsSync(path)) return readFileSync(path, "utf8").trim();
	} catch {
		return null;
	}
	return null;
}

const KEY = apiKey();

type Hit = { _id?: string; _source?: Record<string, unknown> };

async function es(method: string, path: string, body?: unknown): Promise<Record<string, unknown>> {
	const res = await fetch(`${ARGOS}${path}`, {
		method,
		headers: {
			"content-type": "application/json",
			...(KEY ? { authorization: `ApiKey ${KEY}` } : {}),
		},
		body: body === undefined ? undefined : JSON.stringify(body),
	});
	return (await res.json().catch(() => ({}))) as Record<string, unknown>;
}

const FIXTURES = [
	{ id: "cd-s01e01", title: "Cosmic Disclosure S01E01", meta: { season: 1, episode: 1, release: "Cosmic.Disclosure.S01E01.1080p.WEB-DL" } },
	{ id: "cd-s02e05", title: "Cosmic Disclosure S02E05", meta: { season: 2, episode: 5, release: "Cosmic.Disclosure.S02E05.720p" } },
	{ id: "cd-zh", title: "揭露宇宙 第三季", meta: { season: 3, lang: "zh", release: "Gaia.Cosmic.Disclosure.S03.1080p" } },
];

describe("cosmic disclosure search (argos hybrid)", () => {
	test("index health", async () => {
		const res = await fetch(`${ARGOS}/`).catch(() => null);
		expect(res).not.toBeNull();
	});

	test("fixtures are indexed and searchable by title", async () => {
		// Ingest if index empty (idempotent)
		const count = await es("GET", `/${INDEX}/_count`);
		if (Number(count.count ?? 0) === 0) {
			for (const f of FIXTURES) {
				await es("PUT", `/${INDEX}/_doc/${f.id}`, { title: f.title, ...f.meta });
			}
		}
		const hits = (await es("GET", `/${INDEX}/_search?q=Cosmic+Disclosure`)) as { hits?: { hits?: Hit[] } };
		const found = (hits.hits?.hits ?? []).map(h => String(h._source?.title ?? ""));
		expect(found.some(t => t.includes("Cosmic Disclosure"))).toBe(true);
	});

	test("hybrid search: zh title reachable via variant query", async () => {
		const hits = (await es("GET", `/${INDEX}/_search?q=${encodeURIComponent("揭露宇宙")}`)) as { hits?: { hits?: Hit[] } };
		const found = (hits.hits?.hits ?? []).map(h => String(h._source?.title ?? ""));
		expect(found.some(t => t.includes("揭露宇宙"))).toBe(true);
	});

	test("release-name search matches fixture", async () => {
		const hits = (await es("GET", `/${INDEX}/_search?q=${encodeURIComponent("Cosmic.Disclosure.S02E05")}`)) as { hits?: { hits?: Hit[] } };
		const found = (hits.hits?.hits ?? []).map(h => String(h._source?.release ?? ""));
		expect(found.some(r => r.includes("S02E05"))).toBe(true);
	});
});
