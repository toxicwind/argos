#!/bin/bash
# Scoped argos autoindex: warm wtf trees under ax prefix (MCP default),
# plus geode/mimetite (incl. nim-gen, router nvext) and kilo docs trees.
# Cold trees (archive/, vendor/) deliberately excluded — see index_budget.
# 2026-12-17: geode/mimetite/nim-gen/kilo were absent from this list, so
# nvext/nim-gen returned 0 hits. They are now warmed on BOTH nodes: the
# supervised main node (:25254) and the `argos ask` hub node (:25330, which
# otherwise only holds the pens-docs-live snapshot pack, 649 docs).
# New trees use --no-semantic: BM25 code/docs search (ask How mode is BM25)
# and no proxy-embedder content-screening abort risk on bulk ingest.
# Canonical copy: agentic-moment/product/argos/ops/autoindex-warm.sh
# Refresh daemon: argos-autoindex pitchfork loop (daily) calls this script.
# Semantic re-enabled 2026-12-11 (step2): autoindex detects proxy backend
# (4096d) from server identity and declares semantic_text dimensions=4096
# on NEW indices (tipgate-sem2 proof). Legacy ax-docs mapping (semantic_text
# without dims, text-type conflict) was recreated 2026-12-11.
export ARGOS_API_KEY="$(cat ~/.argos-data/admin.key)"
URL=http://127.0.0.1:25254
# Wait-for-ready (2026-12-11 fix): node startup races this loop on boot;
# connection-refused used to abort all trees then sleep 86400 (#142).
echo "== waiting for argos node at $URL $(date -u +%FT%TZ)"
for i in $(seq 1 120); do
  code=$(curl -s -o /dev/null -w "%{http_code}" -H "Authorization: Bearer $ARGOS_API_KEY" --max-time 5 "$URL/" 2>/dev/null)
  if [ "$code" != "000" ]; then echo "== node reachable HTTP $code after $((i*5))s $(date -u +%FT%TZ)"; break; fi
  if [ "$i" = "120" ]; then echo "== node NOT reachable after 600s, exiting 1 $(date -u +%FT%TZ)"; exit 1; fi
  sleep 5
done
for d in docs registers products/oh-my-pi-wtf/docs products/oh-my-pi-wtf/src bin src; do
  echo "== autoindex $d $(date -u +%FT%TZ)"
  argos autoindex "/home/toxic/pens/crypt/product/wtf/$d" --prefix ax --no-semantic --yes --url "$URL" </dev/null 2>&1 | tail -3
done
echo "== autoindex kelpie $(date -u +%FT%TZ)"
argos autoindex "/home/toxic/pens/kelpie" --prefix kelpie --plan code-and-docs --yes --url "$URL" </dev/null 2>&1 | tail -3
HUB_URL=http://127.0.0.1:25330
warm_both() {
  folder="$1"; prefix="$2"
  echo "== autoindex $prefix $folder -> $URL $(date -u +%FT%TZ)"
  argos autoindex "$folder" --prefix "$prefix" --plan code-and-docs --no-semantic --yes --url "$URL" </dev/null 2>&1 | tail -3
  hub_code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 5 "$HUB_URL/" 2>/dev/null)
  if [ "$hub_code" = "000" ]; then
    echo "== hub node $HUB_URL unreachable, skipping $prefix mirror (main node indexed)"
  else
    echo "== autoindex $prefix $folder -> $HUB_URL $(date -u +%FT%TZ)"
    argos autoindex "$folder" --prefix "$prefix" --plan code-and-docs --no-semantic --yes --url "$HUB_URL" </dev/null 2>&1 | tail -3
  fi
}
warm_both "/home/toxic/pens/geode/docs" geode
warm_both "/home/toxic/pens/geode/product/mimetite" mimetite
warm_both "/home/toxic/pens/olympus/product/kilo/docs" kilodocs
warm_both "/home/toxic/pens/olympus/product/kilo/specs" kilospecs
warm_both "/home/toxic/pens/olympus/product/kilo/plans" kiloplans
warm_both "/home/toxic/pens/olympus/product/tau/docs" taudocs
warm_both "/home/toxic/pens/flux/docs" fluxdocs
echo "== done $(date -u +%FT%TZ)"
