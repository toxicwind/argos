#!/usr/bin/env bun
// seed-judgements.ts — (re)seed the labelled judgement-history index the
// System One decide ladder reads.
//
// ops/argos-node.toml: [decisions] index = "judgements", text_field = "text",
// label_field = "label", positive_label = "true". The ladder answers
// /_decide and /v1/systemone from the labelled neighbours in this index
// (no LLM, no network) — so an empty index means a 503 "no decisions index".
//
// The labels below are ground truth taken from the verified identity audit
// (product/audit/docs/argos-xerj-identity-audit-2026-11-08.md) and from the
// shipped defaults (engine/engine/argos.default.toml).
//
// Usage: ops/seed-judgements.ts   (ARGOS_HOST / ARGOS_API_KEY as usual)

import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const HOST = process.env.ARGOS_HOST ?? "http://127.0.0.1:25254";
const INDEX = process.env.ARGOS_DECISIONS_INDEX ?? "judgements";
const ADMIN_KEY_PATH = process.env.ARGOS_ADMIN_KEY ?? join(homedir(), ".argos-data", "admin.key");

function apiKey(): string | null {
	if (process.env.ARGOS_API_KEY) return process.env.ARGOS_API_KEY.trim();
	try {
		if (existsSync(ADMIN_KEY_PATH)) return readFileSync(ADMIN_KEY_PATH, "utf8").trim();
	} catch {
		return null;
	}
	return null;
}

const KEY = apiKey();
const authHeaders: Record<string, string> = KEY ? { Authorization: `ApiKey ${KEY}` } : {};

const PAIRS: Array<[string, boolean]> = [
	["argos is a fork rename of xerj, not Elasticsearch", true],
	["argos speaks the Elasticsearch 8.13 wire protocol without a JVM", true],
	["argos exposes the System One decide ladder at /v1/systemone and /_decide", true],
	["argos v1.0.0-rc.100 has no /_facts endpoint", true],
	["argos is Elasticsearch running on a JVM", false],
	["argos is a fork of xerj that shares code with Elasticsearch", false],
	["argos ships with auth enabled and a single admin API key", true],
	["argos binds loopback only by default and refuses a network bind with TLS off", true],
	["argos embeds semantic_text fields with a built-in 384-dim lexical feature-hash embedder by default", true],
	["argos can embed through an external OpenAI-compatible endpoint with embedding mode proxy", true],
	["argos changes the vectors already stored in an index when the embedder changes", false],
	["argos autoindex can discover and index a folder of code and documents", true],
];

await fetch(`${HOST}/${INDEX}`, {
	method: "PUT",
	headers: { "Content-Type": "application/json", ...authHeaders },
	body: JSON.stringify({
		mappings: { properties: { text: { type: "text" }, label: { type: "keyword" } } },
	}),
}).catch(() => undefined);

const lines: string[] = [];
for (const [text, label] of PAIRS) {
	lines.push(JSON.stringify({ index: { _index: INDEX, _id: `judgement:${lines.length}` } }));
	lines.push(JSON.stringify({ text, label: label ? "true" : "false" }));
}

const res = await fetch(`${HOST}/_bulk`, {
	method: "POST",
	headers: { "Content-Type": "application/x-ndjson", ...authHeaders },
	body: `${lines.join("\n")}\n`,
});
const body = (await res.json().catch(() => ({}))) as { errors?: boolean; items?: unknown[] };
await fetch(`${HOST}/${INDEX}/_refresh`, { method: "POST", headers: authHeaders });
const count = await fetch(`${HOST}/${INDEX}/_count`, { headers: authHeaders });
const countBody = (await count.json().catch(() => ({}))) as { count?: number };

console.log(
	`[seed-judgements] index=${INDEX} seeded=${PAIRS.length} bulkErrors=${body.errors === true ? "yes" : "no"} docs=${countBody.count ?? "?"} status=${res.status}`,
);
if (!res.ok) {
	console.error(await res.text());
	process.exit(1);
}
