#!/usr/bin/env bash
set -euo pipefail

url="${1:-${SMOKE_URL:-}}"
if [ -z "$url" ]; then
  echo "Usage: smoke.sh https://prism.example.com" >&2
  exit 2
fi

curl -fsS --retry 5 --retry-delay 3 --retry-all-errors "$url/api/ready" > /dev/null
curl -fsS "$url/api/rules" > /dev/null
echo "Smoke OK: $url"
