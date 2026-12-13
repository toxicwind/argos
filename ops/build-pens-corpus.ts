#!/usr/bin/env bun
// build-pens-corpus.ts — build the shared `pens-corpus` index on a running
// argos node from a corpus folder, through the node's own embedder.
//
// Why this shape (and not autoindex): the corpus is record-shaped
// ({ax_path, kind, pen, product, title, text}), so it goes through _bulk.
// `text` is mapped `semantic_text`, so the SERVER embeds it with the node's
// configured embedder. The live node runs embedding.mode=proxy against
// mimetite :25193 -> nvidia/nemotron-3.5-embed-8b -> 4096 dims (verified:
// GET :25254/v1/embedding/identity -> backend=proxy dimensions=4096).
// A collection's vector width is fixed at creation, so an index is built once
// at 4096; re-embedding a 384-dim (lexical) corpus in place is not possible.
//
// Usage:
//   ARGOS_CORPUS_ROOT=/home/toxic/pens/data/managed-skills \
//   ARGOS_CORPUS_INDEX=pens-corpus \
//   ARGOS_HOST=http://127.0.0.1:25254 \
//   ops/build-pens-corpus.ts
//
// Env:
//   ARGOS_HOST        node ES-compat base URL (default http://127.0.0.1:25254)
//   ARGOS_API_KEY     admin key (default: read ~/.argos-data/admin.key)
//   ARGOS_ADMIN_KEY   path to the admin key file
//   ARGOS_CORPUS_ROOT corpus folder to index (default /home/toxic/pens/data/managed-skills)
//   ARGOS_CORPUS_INDEX index name (default pens-corpus)
//   ARGOS_CORPUS_PEN  pen label stamped on every doc (default pens)
//   ARGOS_BULK_BYTES  bulk window in bytes (default 8388608)

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, relative } from "node:path";

const HOST = process.env.ARGOS_HOST ?? "http://127.0.0.1:25254";
const INDEX = process.env.ARGOS_CORPUS_INDEX ?? "pens-corpus";
const ROOT = process.env.ARGOS_CORPUS_ROOT ?? "/home/toxic/pens/data/managed-skills";
const PEN = process.env.ARGOS_CORPUS_PEN ?? "pens";
const BULK_BYTES = Number(process.env.ARGOS_BULK_BYTES ?? 8_388_608);
const ADMIN_KEY_PATH = process.env.ARGOS_ADMIN_KEY ?? join(homedir(), ".argos-data", "admin.key");
const EXTS = new Set([".md", ".ts", ".js", ".py", ".sh", ".json", ".yaml", ".yml", ".toml", ".txt", ".qml", ".html", ".css"]);
const SKIP_DIRS = new Set([".git", "node_modules", "target", "dist", "build", "__pycache__", ".cache", ".venv"]);
const CHUNK_CHARS = 3000;
const TEXT_CAP = 16_384;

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

function* walk(dir: string): Generator<string> {
	let entries;
	try {
		entries = readdirSync(dir, { withFileTypes: true });
	} catch {
		return;
	}
	for (const e of entries) {
		const full = join(dir, e.name);
		if (e.isDirectory()) {
			if (!SKIP_DIRS.has(e.name)) yield* walk(full);
		} else if (EXTS.has(full.slice(full.lastIndexOf(".")).toLowerCase())) {
			yield full;
		}
	}
}

function chunk(text: string, size = CHUNK_CHARS): string[] {
	const paras = text.split(/\n{2,}/);
	const out: string[] = [];
	let cur = "";
	for (const p of paras) {
		if ((cur + "\n\n" + p).length > size && cur) {
			out.push(cur);
			cur = p;
		} else {
			cur = cur ? `${cur}\n\n${p}` : p;
		}
	}
	if (cur) out.push(cur);
	return out;
}

type Doc = Record<string, string>;

const docs: Doc[] = [];
let files = 0;
for (const file of walk(ROOT)) {
	let text: string;
	try {
		if (statSync(file).size > 4_000_000) continue;
		text = readFileSync(file, "utf8");
	} catch {
		continue;
	}
	files += 1;
	const rel = relative(ROOT, file);
	const product = rel.split("/")[0] ?? "unknown";
	const heading = text.split("\n").find((l) => l.trim()) ?? rel;
	const title = heading.replace(/^#+\s*/, "").slice(0, 120);
	const parts = chunk(text);
	parts.forEach((part, i) => {
		docs.push({
			ax_path: rel,
			kind: (file.slice(file.lastIndexOf(".")) + 1).slice(1) || "txt",
			pen: PEN,
			product,
			title: parts.length > 1 ? `${title} [${i + 1}/${parts.length}]` : title,
			text: part.slice(0, TEXT_CAP),
		});
	});
}

// The semantic_text field's vector width is fixed at mapping creation, and the
// node's embedder has one width. Ask the node which width it is right now —
// never assume it.
const identityRes = await fetch(`${HOST}/v1/embedding/identity`, { headers: authHeaders });
const identity = (await identityRes.json().catch(() => ({}))) as {
	data?: { backend?: string; dimensions?: number; identity_sha256?: string };
};
const backend = identity.data?.backend ?? "unknown";
const dimensions = identity.data?.dimensions ?? 0;
if (!dimensions) {
	console.error(
		`[build-pens-corpus] GET ${HOST}/v1/embedding/identity did not report a vector width ` +
			`(backend=${backend}); the mapping cannot be built without it`,
	);
	process.exit(1);
}

const mapping = {
	mappings: {
		properties: {
			ax_path: { type: "keyword" },
			kind: { type: "keyword" },
			pen: { type: "keyword" },
			product: { type: "keyword" },
			title: { type: "text" },
			text: { type: "semantic_text", dimensions },
		},
	},
};

const created = await fetch(`${HOST}/${INDEX}`, {
	method: "PUT",
	headers: { "Content-Type": "application/json", ...authHeaders },
	body: JSON.stringify(mapping),
});
if (!created.ok && created.status !== 400) {
	console.error(`[build-pens-corpus] create index failed: ${created.status} ${await created.text()}`);
	process.exit(1);
}
if (created.status === 400) {
	console.log(
		`[build-pens-corpus] index ${INDEX} already exists — reusing it. Its mapping width must ` +
			`already be ${dimensions} (backend ${backend}), otherwise the ingest is refused.`,
	);
}

const t0 = Date.now();
let sent = 0;
let errors = 0;
let window: string[] = [];
let windowBytes = 0;

async function flush() {
	if (window.length === 0) return;
	const res = await fetch(`${HOST}/_bulk`, {
		method: "POST",
		headers: { "Content-Type": "application/x-ndjson", ...authHeaders },
		body: `${window.join("\n")}\n`,
	});
	const j = (await res.json().catch(() => ({}))) as {
		errors?: boolean;
		items?: Array<{ index?: { status?: number; error?: { reason?: string } } }>;
	};
	const failed = (j.items ?? []).filter((it) => it.index?.status && it.index.status >= 300);
	errors += failed.length;
	sent += window.length / 2 - failed.length;
	if (failed.length > 0) {
		console.error(
			`[build-pens-corpus] ${failed.length} bulk item(s) rejected; first reason: ` +
				`${failed[0]?.index?.error?.reason ?? "unknown"}`,
		);
	}
	window = [];
	windowBytes = 0;
	if (!res.ok) {
		console.error(`[build-pens-corpus] bulk failed: ${res.status} ${JSON.stringify(j).slice(0, 400)}`);
		process.exit(1);
	}
}

for (const doc of docs) {
	const id = `${INDEX}:${doc.ax_path}:${doc.title}`;
	const action = JSON.stringify({ index: { _index: INDEX, _id: id } });
	const body = JSON.stringify(doc);
	window.push(action, body);
	windowBytes += action.length + body.length;
	if (windowBytes >= BULK_BYTES) await flush();
}
await flush();

await fetch(`${HOST}/${INDEX}/_refresh`, { method: "POST", headers: authHeaders });
const count = await fetch(`${HOST}/${INDEX}/_count`, { headers: authHeaders });
const countBody = (await count.json().catch(() => ({}))) as { count?: number };

console.log(
	`[build-pens-corpus] root=${ROOT} index=${INDEX} backend=${backend} dimensions=${dimensions} ` +
		`files=${files} chunks=${docs.length} indexed=${sent} errors=${errors} docs=${countBody.count ?? "?"} tookMs=${Date.now() - t0}`,
);
if (errors > 0) process.exit(1);
