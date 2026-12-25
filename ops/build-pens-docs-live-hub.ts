#!/usr/bin/env bun
// build-pens-docs-live-hub.ts — make `argos ask` work OFFLINE on this box.
//
// Why: `argos ask` routes over the signed hub catalogue
// (~/.argos/hub/catalogue.json) and answers from a pulled hub pack. The
// public hub (hub.argos.org) is unreachable from pens, so ask exited 6
// ("offline and no usable cached catalogue"). The fix uses the hub's own
// local machinery end to end — no hand-written catalogue, no shims:
//
//   1. Export the live `pens-docs-live-docs` index (chunk docs with a body)
//      to flat JSONL records.
//   2. `argos corpus build` turns them into a signed-checksum record pack
//      (recipe below; dir source, flat format).
//   3. `argos corpus keygen` mints a LOCAL hub keypair once (the public
//      hub's seed is a CI secret nobody here has; ARGOS_HUB_PUBKEY is the
//      supported override — see argos-common hub_pubkey()).
//   4. `argos hub build-pack --from-pack` indexes the records on a
//      throwaway lexical builder node (NOT :25254: its proxy embedder's
//      content screening rejects some records and aborts the bulk; the
//      live index itself was built --no-semantic, and ask's How mode is
//      BM25), snapshots the indices and writes a signed pack archive
//      under ~/.argos/hub/packs.
//   5. `argos hub build-catalogue` (lane B backlog row) verifies the pack
//      and writes the signed catalogue to ~/.argos/hub/catalogue.json —
//      the exact cache path `argos ask --offline` reads. Pack URLs point
//      at a file:// release layout, which `hub pull` fetch_to supports.
//   6. `argos hub pull pens-docs-live` (ARGOS_HUB_PUBKEY=<local pub>)
//      verifies + extracts the pack and restores its snapshot into the
//      automatic hub node — the node a bare `argos ask` resolves.
//   7. Verify with plain `argos ask ... --offline` (no env): the cached
//      catalogue loads without a signature check (read_cached), the pack
//      is local, and the automatic node is reused from the pull record.
//
// Re-running is safe: the keypair is kept, the record-pack pin is a
// content hash of the exported records, and pull is idempotent per pin.
//
// Usage: bun ops/build-pens-docs-live-hub.ts
// Env:
//   ARGOS_HOST       live node base URL (default http://127.0.0.1:25254)
//   ARGOS_ADMIN_KEY  admin key file (default ~/.argos-data/admin.key)
//   HUB_LOCAL        scratch root for recipe/backlog/releases
//                    (default ~/.argos/hub-local)
//   SOURCE_INDEX     index to export (default pens-docs-live-docs)
//   SKIP_VERIFY=1    stop after pull, do not run the ask checks

import { closeSync, existsSync, openSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const SLUG = "pens-docs-live";
const SOURCE_SLUG = "pens-docs";
const HOST = process.env.ARGOS_HOST ?? "http://127.0.0.1:25254";
const SOURCE_INDEX = process.env.SOURCE_INDEX ?? "pens-docs-live-docs";
const HUB_LOCAL = process.env.HUB_LOCAL ?? join(homedir(), ".argos", "hub-local");
const HUB_HOME = join(homedir(), ".argos", "hub");
const CODE_HOME = process.env.ARGOS_CODE_HOME ?? join(homedir(), ".argos-code");
const KEY_PREFIX = join(HUB_LOCAL, "key", "hub");

const keyFile = process.env.ARGOS_ADMIN_KEY ?? join(homedir(), ".argos-data", "admin.key");
const apiKey = (await Bun.file(keyFile).text()).trim();
const auth = { Authorization: `ApiKey ${apiKey}` };

function msSince(t0: bigint): string {
	return `${(Number(Bun.nanoseconds() - t0) / 1e6).toFixed(1)}ms`;
}

async function run(label: string, cmd: string[], env: Record<string, string> = {}): Promise<void> {
	const t0 = Bun.nanoseconds();
	console.log(`[hub-local] ${label}: ${cmd.join(" ")}`);
	const proc = Bun.spawn(cmd, {
		stdout: "inherit",
		stderr: "inherit",
		env: { ...process.env, ...env },
	});
	const code = await proc.exited;
	console.log(`[hub-local] ${label} exit=${code} ${msSince(t0)}`);
	if (code !== 0) throw new Error(`${label} failed with exit ${code}`);
}

// ── 1. export the live index ────────────────────────────────────────────────
const tExport = Bun.nanoseconds();
type Rec = {
	id: string;
	title: string;
	body: string;
	path: string;
	ax_path: string;
	start_line?: number;
	end_line?: number;
};
const records: Rec[] = [];
const PAGE = 500;
for (let from = 0; ; from += PAGE) {
	const res = await fetch(`${HOST}/${SOURCE_INDEX}/_search`, {
		method: "POST",
		headers: { "Content-Type": "application/json", ...auth },
		body: JSON.stringify({
			size: PAGE,
			from,
			track_total_hits: true,
			query: { exists: { field: "body" } },
		}),
	});
	if (!res.ok) throw new Error(`export search failed: ${res.status} ${await res.text()}`);
	const j = (await res.json()) as {
		hits: { total: { value: number }; hits: Array<{ _id: string; _source: Record<string, unknown> }> };
	};
	for (const h of j.hits.hits) {
		const s = h._source;
		const path = String(s.path ?? s.ax_path ?? "");
		const rec: Rec = {
			id: h._id,
			title: String(s.title ?? path),
			body: String(s.body),
			path,
			ax_path: String(s.ax_path ?? path),
		};
		if (typeof s.start_line === "number") rec.start_line = s.start_line;
		if (typeof s.end_line === "number") rec.end_line = s.end_line;
		records.push(rec);
	}
	if (from + PAGE >= j.hits.total.value) break;
}
if (records.length === 0) throw new Error(`no body-bearing docs in ${SOURCE_INDEX}`);
const srcDir = join(HUB_LOCAL, "src", SLUG);
const recordsDir = join(srcDir, "records");
await Bun.write(join(recordsDir, "records.jsonl"), records.map((r) => JSON.stringify(r)).join("\n") + "\n");
console.log(`[hub-local] exported ${records.length} records from ${SOURCE_INDEX} ${msSince(tExport)}`);

// ── 2. recipe + record pack ─────────────────────────────────────────────────
const recipePath = join(srcDir, "recipe.toml");
await Bun.write(
	recipePath,
	`[recipe]
format = 1
name = "${SLUG}"
description = "Pens live documentation, exported from the ${SOURCE_INDEX} index on the local node"

[[sources]]
slug = "${SOURCE_SLUG}"
kind = "dir"
path = "records"
glob = "**/*.jsonl"
format = "flat"
licence = "NONE-FOUND"

[envelope]
id_from = ["id"]
title_from = ["title", "id"]
body_join = ["body"]
passthrough = true

[identity]
edges = [{ field = "id" }]
canonical_source_order = ["${SOURCE_SLUG}"]

[merge]
precedence = ["${SOURCE_SLUG}"]

[emit]
shards = 4
`,
);
await run("corpus build", ["argos", "corpus", "build", SLUG, "--recipe", recipePath, "--fresh"]);
const packDir = join(CODE_HOME, "builds", SLUG, "pack", SLUG);
if (!existsSync(join(packDir, "manifest.json"))) throw new Error(`record pack missing at ${packDir}`);

// ── 3. local hub keypair (once) ─────────────────────────────────────────────
if (!existsSync(`${KEY_PREFIX}.pub`)) {
	await run("keygen", ["argos", "corpus", "keygen", "--out", KEY_PREFIX]);
}
const pubkey = (await Bun.file(`${KEY_PREFIX}.pub`).text()).trim();
const signKey = `${KEY_PREFIX}.key`;
const hubEnv = { ARGOS_HUB_PUBKEY: pubkey };

// ── 4. build the signed hub pack ────────────────────────────────────────────
// Indexed on a throwaway LEXICAL node, not the live :25254 node: :25254
// embeds via the mimetite proxy (nemotron-3.5-embed-8b) and its content
// screening rejected 2 of 649 records (422), aborting the whole bulk.
// pens-docs-live itself was indexed --no-semantic, and ask's How mode is
// BM25, so lexical vectors lose nothing the ask path uses.
const packsDir = join(HUB_HOME, "packs");
const BUILD_PORT = 9399;
const buildNodeDir = join(HUB_LOCAL, "build-node");
const buildNodeUrl = `http://127.0.0.1:${BUILD_PORT}`;
await Bun.write(
	join(buildNodeDir, "node.toml"),
	`[limits]\nsnapshot_repo_allowlist = [${JSON.stringify(packsDir)}]\n`,
);
const buildLogFd = openSync(join(buildNodeDir, "build-node.log"), "a");
const builder = Bun.spawn(
	[
		"argos",
		"--insecure",
		"--bind",
		"127.0.0.1",
		"--port",
		String(BUILD_PORT),
		"--embed-mode",
		"lexical",
		"--data-dir",
		join(buildNodeDir, "data"),
		"--config",
		join(buildNodeDir, "node.toml"),
	],
	{ stdout: buildLogFd, stderr: buildLogFd, detached: true },
);
try {
	const t0 = Bun.nanoseconds();
	for (;;) {
		try {
			const r = await fetch(`${buildNodeUrl}/`);
			if (r.ok) break;
		} catch {}
		if (Number(Bun.nanoseconds() - t0) / 1e9 > 60) throw new Error("builder node did not come up in 60s");
		await Bun.sleep(250);
	}
	await run(
		"build-pack",
		["argos", "hub", "build-pack", SLUG, "--from-pack", packDir, "--out", packsDir, "--url", buildNodeUrl, "--sign-key", signKey],
		hubEnv,
	);
} finally {
	builder.kill("SIGTERM");
	await builder.exited.catch(() => {});
	closeSync(buildLogFd);
}
const archiveName = (await Array.fromAsync(new Bun.Glob(`${SLUG}-*.hubpack.tar.zst`).scan({ cwd: packsDir }))).sort().at(-1);
if (!archiveName) throw new Error(`no pack archive in ${packsDir}`);
const pin8 = archiveName.slice(SLUG.length + 1, SLUG.length + 9);
console.log(`[hub-local] pack archive ${archiveName} pin8=${pin8}`);

// ── 5. lane-B backlog + signed catalogue ────────────────────────────────────
const registryDir = join(HUB_LOCAL, "registry");
await Bun.write(
	join(registryDir, "backlog", "backlog-100.json"),
	JSON.stringify(
		{
			corpora: [
				{
					slug: SLUG,
					status: "live",
					lane: "B",
					cat: "DOCS",
					domain:
						"Pens live documentation: what is a bun worker, Bun workers and eval, provider gateway and model routing, omp configuration audit, fork audits",
					refresh: "weekly",
					tags: {
						topics: [
							"bun",
							"worker",
							"bun worker",
							"provider gateway",
							"gateway",
							"model routing",
							"pens docs",
							"omp config",
							"fork audit",
							"eval",
						],
					},
				},
			],
		},
		null,
		2,
	) + "\n",
);
const releaseDir = join(HUB_LOCAL, "releases", `pack-${SLUG}-${pin8}`);
await Bun.write(join(releaseDir, archiveName), Bun.file(join(packsDir, archiveName)));
await Bun.write(join(releaseDir, `${archiveName}.sig`), Bun.file(join(packsDir, `${archiveName}.sig`)));
await run(
	"build-catalogue",
	[
		"argos",
		"hub",
		"build-catalogue",
		"--registry",
		registryDir,
		"--packs",
		packsDir,
		"--out",
		join(HUB_HOME, "catalogue.json"),
		"--sign-key",
		signKey,
		"--release-base",
		`file://${join(HUB_LOCAL, "releases")}`,
	],
	hubEnv,
);

// ── 6. pull into the automatic hub node ─────────────────────────────────────
await run("hub pull", ["argos", "hub", "pull", SLUG], hubEnv);

// ── 7. verify plain offline ask ─────────────────────────────────────────────
if (process.env.SKIP_VERIFY !== "1") {
	for (const q of ["what is a bun worker", "how does the provider gateway work on pens"]) {
		const t0 = Bun.nanoseconds();
		console.log(`[hub-local] ask --offline: ${q}`);
		const proc = Bun.spawn(["argos", "ask", q, "--offline"], { stdout: "inherit", stderr: "inherit" });
		const code = await proc.exited;
		console.log(`[hub-local] ask exit=${code} ${msSince(t0)}`);
		if (code !== 0) throw new Error(`offline ask failed for "${q}" (exit ${code})`);
	}
}
console.log(`[hub-local] done records=${records.length} pin8=${pin8} catalogue=${join(HUB_HOME, "catalogue.json")}`);
