#!/usr/bin/env bun
/**
 * prune-target.ts -- bun TS port of prune-target.py
 * (Chris 2026-12-21: why .py, port ts and benchmark; wq-20261221-143104-55271).
 *
 * Bound argos cargo target growth (2026-12-21: debug/build hit 65G).
 * Prunes only rebuildable cargo artifacts: <profile>/build/<crate>/<hash>
 * and <profile>/incremental/<crate>/<session>. Never touches profile-root
 * binaries, source, or anything outside the target dir. Skips entirely
 * while cargo/rustc is running.
 *
 * Rules: incremental dirs older than --incremental-days (default 7),
 * build dirs older than --build-days (default 14); plus a hard size cap:
 * if the target exceeds --max-gb (default 20), oldest build/incremental
 * dirs (age > 1d) go until it is at or under --target-gb (default 15).
 * Output format byte-compatible with the .py; .py stays as fallback.
 */
import { existsSync, lstatSync, readdirSync, rmSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

function dirSize(path: string): number {
  let total = 0;
  const stack = [path];
  while (stack.length) {
    const dir = stack.pop()!;
    let entries: string[];
    try {
      entries = readdirSync(dir);
    } catch {
      continue;
    }
    for (const name of entries) {
      const p = join(dir, name);
      try {
        const st = lstatSync(p);
        if (st.isDirectory()) stack.push(p);
        else total += st.size;
      } catch {
        // vanished mid-walk: same tolerance as the .py
      }
    }
  }
  return total;
}

type Cand = { mtime: number; size: number; kind: string; path: string };

function candidates(target: string): Cand[] {
  const out: Cand[] = [];
  for (const prof of ["debug", "release"]) {
    for (const kind of ["build", "incremental"]) {
      const base = join(target, prof, kind);
      if (!existsSync(base) || !statSync(base).isDirectory()) continue;
      for (const crate of readdirSync(base)) {
        const cpath = join(base, crate);
        if (!statSync(cpath).isDirectory()) continue;
        const subs = readdirSync(cpath).map((s) => join(cpath, s));
        for (const s of subs.length ? subs : [cpath]) {
          if (statSync(s).isDirectory()) {
            out.push({
              mtime: lstatSync(s).mtimeMs / 1000,
              size: dirSize(s),
              kind,
              path: s,
            });
          }
        }
      }
    }
  }
  return out;
}

function main(argv: string[]): number {
  let target = join(
    homedir(), "pens/agentic-moment/product/argos/engine/engine/target");
  let incrementalDays = 7;
  let buildDays = 14;
  let maxGb = 20;
  let targetGb = 15;
  let dryRun = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--target") target = argv[++i]!;
    else if (a === "--incremental-days") incrementalDays = Number(argv[++i]);
    else if (a === "--build-days") buildDays = Number(argv[++i]);
    else if (a === "--max-gb") maxGb = Number(argv[++i]);
    else if (a === "--target-gb") targetGb = Number(argv[++i]);
    else if (a === "--dry-run") dryRun = true;
    else {
      console.error(`unknown argument: ${a}`);
      return 2;
    }
  }
  if (!existsSync(target) || !statSync(target).isDirectory()) {
    console.log(`no target dir: ${target}`);
    return 0;
  }
  const busy = spawnSync("pgrep", ["-x", "cargo|rustc"], {
    encoding: "utf8",
  }).stdout.trim();
  if (busy && !dryRun) {
    console.log(
      `skip: cargo/rustc running pids=[${busy.split(/\s+/).map((p) => `'${p}'`).join(", ")}]`);
    return 0;
  }
  const now = Date.now() / 1000;
  const cands = candidates(target).sort((x, y) =>
    x.mtime - y.mtime || x.size - y.size ||
    (x.kind < y.kind ? -1 : x.kind > y.kind ? 1 : 0) ||
    (x.path < y.path ? -1 : x.path > y.path ? 1 : 0));
  const total = dirSize(target);
  const doomed: Cand[] = [];
  for (const c of cands) {
    const limit = c.kind === "incremental" ? incrementalDays : buildDays;
    if (now - c.mtime > limit * 86400) doomed.push(c);
  }
  let remaining = total - doomed.reduce((s, d) => s + d.size, 0);
  if (remaining > maxGb * 1e9) {
    const chosen = new Set(doomed.map((d) => d.path));
    for (const c of cands) {
      // oldest first
      if (remaining <= targetGb * 1e9) break;
      if (chosen.has(c.path) || now - c.mtime < 86400) continue;
      doomed.push(c);
      remaining -= c.size;
    }
  }
  const freed = doomed.reduce((s, d) => s + d.size, 0);
  for (const d of doomed) {
    console.log(
      `${dryRun ? "would remove" : "remove"} ${(d.size / 1e6).toFixed(1)}MB ${d.kind} ${d.path}`);
    if (!dryRun) rmSync(d.path, { recursive: true, force: true });
  }
  console.log(
    `target ${target}: ${(total / 1e9).toFixed(2)}G -> ` +
    `${((total - freed) / 1e9).toFixed(2)}G, ${doomed.length} dirs, ` +
    `freed ${(freed / 1e9).toFixed(2)}G${dryRun ? " (dry-run)" : ""}`);
  return 0;
}

if (import.meta.main) {
  process.exit(main(process.argv.slice(2)));
}
