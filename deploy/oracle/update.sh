#!/usr/bin/env bash
# Redeploy when main has new commits (run every 10 minutes by cron; see setup.sh).
set -euo pipefail
DIR="${DIR:-/opt/pickmemate}"
cd "$DIR"
git fetch -q origin main
if [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] && [ "${1:-}" != "--force" ]; then exit 0; fi
echo "$(date -Is) updating $(git rev-parse --short HEAD) -> $(git rev-parse --short origin/main)"
git reset -q --hard origin/main
docker compose -f deploy/oracle/docker-compose.yml --env-file deploy/oracle/.env up -d --build --remove-orphans
docker image prune -f >/dev/null
