#!/usr/bin/env bun
// embed-vendor.ts — first-class argos embedding builder for the LG webOS vendor
// corpus (fleet/devices/lg-fleet/vendor/*). Shapes record-corpora per the
// argos skill: {id, ax_path, kind, pen, product, title, text} → _bulk.
// Avoids autoindex (record-shaped corpora contract).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

// Canonical argos ports (2026-12-17): ES-compat 25254, REST 25255, gRPC 25256,
// hub (`argos ask`) 25330. :9200 is stale — nothing listens there.
const HOST = process.env.ARGOS_HOST ?? "http://127.0.0.1:25254";
const INDEX = "lg-webos-vendor";
const VENDOR = process.env.VENDOR_ROOT ?? path.join(homedir(), "pens", "fleet", "devices", "lg-fleet", "vendor");
const EXTS = new Set([".md", ".ts", ".js", ".py", ".sh", ".json", ".qml", ".html", ".css", ".txt"]);
const SKIP_DIRS = new Set([".git", "node_modules", "target", "dist", "build", "__pycache__", ".cache"]);
const TEXT_CAP = 16_384; // per-chunk text cap (argos neural lane trims anyway)

function* walk(dir: string): Generator<string> {
	let entries;
	try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
	for (const e of entries) {
		const full = path.join(dir, e.name);
		if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) yield* walk(full); }
		else if (EXTS.has(path.extname(e.name).toLowerCase())) yield full;
	}
}

function chunk(text: string, size = 3000): string[] {
	const paras = text.split(/\n{2,}/);
	const out: string[] = [];
	let cur = "";
	for (const p of paras) {
		if ((cur + "\n\n" + p).length > size && cur) { out.push(cur); cur = p; }
		else cur = cur ? cur + "\n\n" + p : p;
	}
	if (cur) out.push(cur);
	return out;
}

const docs: Array<Record<string, string>> = [];
for (const file of walk(VENDOR)) {
	let text: string;
	try { text = readFileSync(file, "utf8"); } catch { continue; }
	const rel = path.relative(VENDOR, file);
	const product = rel.split(path.sep)[0] ?? "unknown";
	const parts = chunk(text);
	parts.forEach((part, i) => {
		const title = (text.split("\n").find((l) => l.trim()) ?? rel).replace(/^#+\s*/, "").slice(0, 120);
		docs.push({
			id: `${INDEX}:${rel}:${i}`,
			ax_path: rel,
			kind: path.extname(file).slice(1) || "txt",
			pen: "fleet",
			product,
			title: parts.length > 1 ? `${title} [${i + 1}/${parts.length}]` : title,
			text: part.slice(0, TEXT_CAP),
		});
	});
}

const t0 = Date.now();
const lines: string[] = [];
for (const d of docs) {
	lines.push(JSON.stringify({ index: { _index: INDEX, _id: d.id } }));
	lines.push(JSON.stringify({ ax_path: d.ax_path, kind: d.kind, pen: d.pen, product: d.product, title: d.title, text: d.text }));
}
const res = await fetch(`${HOST}/_bulk`, {
	method: "POST", headers: { "content-type": "application/x-ndjson" },
	body: lines.join("\n") + "\n",
});
const j = await res.json().catch(() => ({} as Record<string, unknown>));
console.log(`[embed-vendor] products=${new Set(docs.map((d) => d.product)).size} chunks=${docs.length} ok=${res.ok} errors=${(j as { errors?: number }).errors ?? 0} tookMs=${Date.now() - t0}`);
if (!res.ok) { console.error(JSON.stringify(j).slice(0, 400)); process.exit(1); }
