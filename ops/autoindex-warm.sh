#!/bin/bash
# Scoped argos autoindex: warm wtf trees under ax prefix (MCP default).
# Cold trees (archive/, vendor/) deliberately excluded — see index_budget.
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
  argos autoindex "/home/toxic/pens/crypt/product/wtf/$d" --prefix ax --yes --url "$URL" </dev/null 2>&1 | tail -3
done
echo "== autoindex kelpie $(date -u +%FT%TZ)"
argos autoindex "/home/toxic/pens/kelpie" --prefix kelpie --plan code-and-docs --yes --url "$URL" </dev/null 2>&1 | tail -3
echo "== done $(date -u +%FT%TZ)"
