#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
mkdir -p backups

if [ -f .env.prod ]; then
  set -a
  . ./.env.prod
  set +a
fi

user="${POSTGRES_USER:-prism}"
db="${POSTGRES_DB:-prism}"
file="backups/prism-$(date +%F).sql.gz"

docker compose -f docker-compose.prod.yml exec -T postgres pg_dump -U "$user" "$db" | gzip > "$file.tmp"
mv "$file.tmp" "$file"

ls -1t backups/prism-*.sql.gz | tail -n +8 | xargs -r rm --
echo "Backup: $file"
