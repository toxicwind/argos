#!/usr/bin/env python3
"""Bound argos cargo target growth (2026-12-21: debug/build hit 65G).

Prunes only rebuildable cargo artifacts: <profile>/build/<crate>/<hash>
and <profile>/incremental/<crate>/<session>. Never touches profile-root
binaries, source, or anything outside the target dir. Skips entirely
while cargo/rustc is running.

Rules: incremental dirs older than --incremental-days (default 7),
build dirs older than --build-days (default 14); plus a hard size cap:
if the target exceeds --max-gb (default 20), oldest build/incremental
dirs (age > 1d) go until it is at or under --target-gb (default 15).
"""
import argparse, os, shutil, subprocess, sys, time

def dir_size(path):
    total = 0
    for root, _dirs, files in os.walk(path):
        for f in files:
            try:
                total += os.lstat(os.path.join(root, f)).st_size
            except OSError:
                pass
    return total

def candidates(target):
    out = []  # (mtime, size, kind, path)
    # Profile roots: target itself plus target-triple subdirs
    # (e.g. x86_64-pc-windows-gnu/release/build, 1.8G on rig 2026-12-21
    # was never scanned, so it could never be pruned).
    roots = [target] + [os.path.join(target, d) for d in sorted(os.listdir(target))
                        if d not in ("debug", "release")
                        and os.path.isdir(os.path.join(target, d))]
    for root in roots:
     for prof in ("debug", "release"):
        for kind in ("build", "incremental"):
            base = os.path.join(root, prof, kind)
            if not os.path.isdir(base):
                continue
            for crate in os.listdir(base):
                cpath = os.path.join(base, crate)
                if not os.path.isdir(cpath):
                    continue
                subs = [os.path.join(cpath, s) for s in os.listdir(cpath)]
                for s in subs or [cpath]:
                    if os.path.isdir(s):
                        out.append((os.lstat(s).st_mtime, dir_size(s), kind, s))
    return out

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--target", default=os.path.expanduser(
        "~/pens/agentic-moment/product/argos/engine/engine/target"))
    ap.add_argument("--incremental-days", type=float, default=7)
    ap.add_argument("--build-days", type=float, default=14)
    ap.add_argument("--max-gb", type=float, default=20)
    ap.add_argument("--target-gb", type=float, default=15)
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    if not os.path.isdir(a.target):
        print(f"no target dir: {a.target}"); return 0
    busy = subprocess.run(["pgrep", "-x", "cargo|rustc"],
                          capture_output=True, text=True).stdout.strip()
    if busy and not a.dry_run:
        print(f"skip: cargo/rustc running pids={busy.split()}"); return 0
    now = time.time()
    cands = sorted(candidates(a.target))
    total = dir_size(a.target)
    doomed = []
    for mtime, size, kind, path in cands:
        limit = a.incremental_days if kind == "incremental" else a.build_days
        if now - mtime > limit * 86400:
            doomed.append((mtime, size, kind, path))
    remaining = total - sum(d[1] for d in doomed)
    if remaining > a.max_gb * 1e9:
        chosen = {d[3] for d in doomed}
        for mtime, size, kind, path in cands:  # oldest first
            if remaining <= a.target_gb * 1e9:
                break
            if path in chosen or now - mtime < 86400:
                continue
            doomed.append((mtime, size, kind, path)); remaining -= size
    freed = sum(d[1] for d in doomed)
    for _m, size, kind, path in doomed:
        print(f"{'would remove' if a.dry_run else 'remove'} "
              f"{size/1e6:.1f}MB {kind} {path}")
        if not a.dry_run:
            shutil.rmtree(path, ignore_errors=True)
    print(f"target {a.target}: {total/1e9:.2f}G -> "
          f"{(total-freed)/1e9:.2f}G, {len(doomed)} dirs, "
          f"freed {freed/1e9:.2f}G{' (dry-run)' if a.dry_run else ''}")
    return 0

if __name__ == "__main__":
    sys.exit(main())
