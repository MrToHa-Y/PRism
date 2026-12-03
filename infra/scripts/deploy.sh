#!/usr/bin/env bash
set -euo pipefail

tag="${1:?Usage: deploy.sh <tag>}"
cd "$(dirname "$0")/.."

if [ ! -f .env.prod ]; then
  echo "infra/.env.prod not found" >&2
  exit 1
fi

set -a
. ./.env.prod
set +a
export TAG="$tag"

compose="docker compose -f docker-compose.prod.yml"
$compose pull
$compose run --rm migrate
$compose up -d --remove-orphans
./scripts/smoke.sh "https://${DOMAIN}"
