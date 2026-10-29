#!/usr/bin/env bash
# Indexer endpoint health probe — parameterized, secret-free.
# Usage: QUERY="Cosmic+Disclosure" ops/probe-indexers.sh [outdir]
# Evidence convention: results written to <outdir>/results-<ts>.txt, never stdout-only.
set -u
Q="${QUERY:-Cosmic+Disclosure}"
OUT="${1:-/tmp/indexer-audit}"
mkdir -p "$OUT"; : > "$OUT/results.txt"
UA="Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0"
probe() {
  local name="$1" url="$2"
  { printf '== %s ==\nURL: %s\n' "$name" "$url"
    curl -sS -m 10 -A "$UA" -o /tmp/ia_body -w 'HTTP %{http_code} | %{time_total}s | %{size_download}B | redirect=%{redirect_url}\n' "$url" 2>&1
    head -c 600 /tmp/ia_body 2>/dev/null | tr '\n' ' ' | head -c 500
    printf '\n\n'; } >> "$OUT/results.txt" 2>&1
}
probe nzbindex "https://www.nzbindex.com/search?q=Cosmic+Disclosure&max=25&sort=agedesc&minsize=10" &
probe nzbking "https://nzbking.com/search/?q=Cosmic+Disclosure" &
probe digitalcarnage "https://digitalcarnage.info/api?t=caps" &
probe gingadaddy "https://www.gingadaddy.com/api?t=caps" &
probe althub "https://althub.co.za/api?t=caps" &
probe usenetcrawler "https://www.usenet-crawler.com/api?t=caps" &
wait
printf '== nntp-tls ==\n' >> "$OUT/results.txt"
timeout 8 openssl s_client -connect "${NNTP_HOST:-nntp.torbox.app}:${NNTP_PORT:-563}" -brief </dev/null 2>&1 | head -4 >> "$OUT/results.txt"
echo "results: $OUT/results.txt"
