#!/usr/bin/env bash
# Scoped argos autoindex: warm wtf trees under the `ax` prefix (MCP default),
# plus kelpie, geode/mimetite (incl. nim-gen, router nvext), kilo, tau, and flux docs.
# Cold trees (archive/, vendor/) are deliberately excluded — see index_budget.
#
# Modes:
# - Default flags use --no-semantic (pure BM25+keyword) to avoid proxy-embedder
#   content-screening 422 aborts on bulk ingest.
# - NOTE: If an existing index (e.g. legacy `ax-docs` recreated 2026-12-11 with
#   semantic_text dimensions=4096) already maps `body`/`text` as `semantic_text`,
#   argos autoindex with --no-semantic will receive HTTP 400 on PUT /_mapping
#   because field types cannot change from semantic_text -> text in place.
#   Check non-zero exit codes logged below (exit 0 and exit 3 = ok / completed-with-junk).
#
# Canonical copy: agentic-moment/product/argos/ops/autoindex-warm.sh
# Refresh daemon: pitchfork `agentic-moment/argos-autoindex` runs this script daily.

set -uo pipefail

URL="${ARGOS_URL:-http://127.0.0.1:25254}"
HUB_URL="${ARGOS_HUB_URL:-http://127.0.0.1:25330}"
KEY_FILE="${ARGOS_KEY_FILE:-${HOME}/.argos-data/admin.key}"
WTF_ROOT="${WTF_ROOT:-/home/toxic/pens/crypt/product/wtf}"
PENS_ROOT="${PENS_ROOT:-/home/toxic/pens}"
MAX_WAIT_ITERS="${ARGOS_WAIT_ITERS:-120}"
WAIT_INTERVAL_SECS="${ARGOS_WAIT_INTERVAL_SECS:-5}"

if [[ -z "${ARGOS_API_KEY:-}" ]]; then
  if [[ ! -r "$KEY_FILE" ]]; then
    echo "== ERROR: ARGOS_API_KEY unset and key file unreadable: $KEY_FILE" >&2
    exit 1
  fi
  ARGOS_API_KEY="$(<"$KEY_FILE")"
  export ARGOS_API_KEY
fi

if [[ -z "$ARGOS_API_KEY" ]]; then
  echo "== ERROR: ARGOS_API_KEY is empty (source: $KEY_FILE)" >&2
  exit 1
fi

wait_for_node() {
  local target_url="$1"
  local i code
  echo "== waiting for argos node at $target_url $(date -u +%FT%TZ)"
  for ((i = 1; i <= MAX_WAIT_ITERS; i++)); do
    code="$(curl -s -o /dev/null -w "%{http_code}" \
      -H "Authorization: ApiKey $ARGOS_API_KEY" \
      --max-time 5 "$target_url/" 2>/dev/null || echo "000")"
    if [[ "$code" != "000" ]]; then
      echo "== node reachable HTTP $code after $((i * WAIT_INTERVAL_SECS))s $(date -u +%FT%TZ)"
      return 0
    fi
    sleep "$WAIT_INTERVAL_SECS"
  done
  echo "== ERROR: node NOT reachable at $target_url after $((MAX_WAIT_ITERS * WAIT_INTERVAL_SECS))s $(date -u +%FT%TZ)" >&2
  return 1
}

FAILURES=0

run_autoindex() {
  local label="$1"
  shift
  local out rc
  echo "== autoindex $label $(date -u +%FT%TZ)"
  out="$(argos autoindex "$@" </dev/null 2>&1)"
  rc=$?
  printf '%s\n' "$out" | tail -n 3
  # Exit 0 = completed cleanly; exit 3 = completed-with-junk (expected on mixed trees).
  if [[ "$rc" -ne 0 && "$rc" -ne 3 ]]; then
    echo "== WARN: autoindex $label failed (exit=$rc) $(date -u +%FT%TZ)" >&2
    FAILURES=$((FAILURES + 1))
  fi
}

warm_both() {
  local folder="$1"
  local prefix="$2"
  local hub_code

  run_autoindex "$prefix $folder -> $URL" \
    "$folder" --prefix "$prefix" --plan code-and-docs --no-semantic --yes --url "$URL"

  hub_code="$(curl -s -o /dev/null -w "%{http_code}" \
    -H "Authorization: ApiKey $ARGOS_API_KEY" \
    --max-time 5 "$HUB_URL/" 2>/dev/null || echo "000")"
  if [[ "$hub_code" == "000" ]]; then
    echo "== hub node $HUB_URL unreachable, skipping $prefix mirror (main node indexed)"
  else
    run_autoindex "$prefix $folder -> $HUB_URL" \
      "$folder" --prefix "$prefix" --plan code-and-docs --no-semantic --yes --url "$HUB_URL"
  fi
}

wait_for_node "$URL" || exit 1

for d in docs registers products/oh-my-pi-wtf/docs products/oh-my-pi-wtf/src bin src; do
  target="$WTF_ROOT/$d"
  if [[ ! -d "$target" ]]; then
    echo "== WARN: skipping missing wtf directory $target $(date -u +%FT%TZ)" >&2
    continue
  fi
  run_autoindex "ax $d" \
    "$target" --prefix ax --no-semantic --yes --url "$URL"
done

run_autoindex "kelpie" \
  "$PENS_ROOT/kelpie" --prefix kelpie --plan code-and-docs --yes --url "$URL"

warm_both "$PENS_ROOT/geode/docs" geode
warm_both "$PENS_ROOT/geode/product/mimetite" mimetite
warm_both "$PENS_ROOT/olympus/product/kilo/docs" kilodocs
warm_both "$PENS_ROOT/olympus/product/kilo/specs" kilospecs
warm_both "$PENS_ROOT/olympus/product/kilo/plans" kiloplans
warm_both "$PENS_ROOT/olympus/product/tau/docs" taudocs
warm_both "$PENS_ROOT/flux/docs" fluxdocs

echo "== done failures=$FAILURES $(date -u +%FT%TZ)"
if [[ "$FAILURES" -gt 0 ]]; then
  exit 1
fi
