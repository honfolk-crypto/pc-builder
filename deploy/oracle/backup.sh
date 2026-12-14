#!/usr/bin/env bash
# Nightly database backup to /opt/pickmemate-backups, keeping the last 14 (run by cron; see setup.sh).
set -euo pipefail
DIR="${DIR:-/opt/pickmemate}"
OUT="${OUT:-/opt/pickmemate-backups}"
mkdir -p "$OUT"
docker compose -f "$DIR/deploy/oracle/docker-compose.yml" --env-file "$DIR/deploy/oracle/.env" exec -T db \
  pg_dump -U pickmemate pickmemate | gzip > "$OUT/pickmemate-$(date +%F).sql.gz"
ls -1t "$OUT"/pickmemate-*.sql.gz | tail -n +15 | xargs -r rm -f
echo "$(date -Is) backed up to $OUT"
