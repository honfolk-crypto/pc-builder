#!/usr/bin/env bash
# One-command setup for Pick Me Mate on a fresh Ubuntu server (Oracle Cloud "Always Free", Ampere A1).
#
#   curl -fsSL https://raw.githubusercontent.com/honfolk-crypto/pick-me-mate/main/deploy/oracle/setup.sh | bash
#
# Safe to run again: it keeps the existing .env (passwords and keys) and database.
set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/honfolk-crypto/pick-me-mate.git}"
DIR="${DIR:-/opt/pickmemate}"
ENV_FILE="$DIR/deploy/oracle/.env"
COMPOSE=(docker compose -f "$DIR/deploy/oracle/docker-compose.yml" --env-file "$ENV_FILE")

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
# Answers can be given up front (DOMAIN=... SITE_PASSWORD=... bash setup.sh), as the cloud-init script does;
# otherwise the script asks.
ask() { local var="$1" q="$2" v; if [ -n "${!var+x}" ]; then printf '%s' "${!var}"; return; fi; read -r -p "$q" v </dev/tty; printf '%s' "$v"; }

say "1/6 Installing Docker and git"
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sudo sh
fi
command -v sudo >/dev/null || { apt-get update -qq && apt-get install -y -qq sudo; }
sudo apt-get update -qq
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq git iptables-persistent >/dev/null
[ -n "${SUDO_USER:-${USER:-}}" ] && [ "${SUDO_USER:-${USER:-}}" != root ] && sudo usermod -aG docker "${SUDO_USER:-$USER}" || true

say "2/6 Opening web ports 80 and 443 in the server's firewall"
# Oracle's Ubuntu images reject everything except SSH by default.
for port in 80 443; do
  sudo iptables -C INPUT -p tcp --dport "$port" -j ACCEPT 2>/dev/null || sudo iptables -I INPUT 5 -p tcp --dport "$port" -j ACCEPT
done
sudo iptables -C INPUT -p udp --dport 443 -j ACCEPT 2>/dev/null || sudo iptables -I INPUT 5 -p udp --dport 443 -j ACCEPT
sudo netfilter-persistent save >/dev/null

say "3/6 Downloading the site"
if [ -d "$DIR/.git" ]; then
  sudo git -C "$DIR" fetch -q origin main && sudo git -C "$DIR" reset -q --hard origin/main
else
  sudo git clone -q "$REPO_URL" "$DIR"
fi

say "4/6 Settings"
if [ ! -f "$ENV_FILE" ]; then
  domain=$(ask DOMAIN "Website address without www (for example pickmemate.com): ")
  password=$(ask SITE_PASSWORD "Site password while it's private (leave empty to make the site public): ")
  gemini=$(ask GEMINI_API_KEY "Gemini API key for reading case photos (optional, Enter to skip): ")
  rnd() { openssl rand -hex 32; }
  sudo tee "$ENV_FILE" >/dev/null <<ENV
DOMAIN=$domain
SITE_PASSWORD=$password
GEMINI_API_KEY=$gemini
CF_ACCOUNT_ID=
CF_AI_TOKEN=
POSTGRES_PASSWORD=$(rnd)
JWT_SECRET=$(rnd)
ADMIN_API_KEY=$(rnd)
ENV
  sudo chmod 600 "$ENV_FILE"
  echo "Saved to $ENV_FILE (only readable by root). Edit it with: sudo nano $ENV_FILE"
else
  echo "Keeping the settings in $ENV_FILE"
fi

say "5/6 Building and starting (the first build takes about 5 to 10 minutes)"
sudo "${COMPOSE[@]}" up -d --build --remove-orphans

say "6/6 Turning on automatic updates and nightly database backups"
sudo install -m 755 "$DIR/deploy/oracle/update.sh" /usr/local/bin/pickmemate-update
sudo install -m 755 "$DIR/deploy/oracle/backup.sh" /usr/local/bin/pickmemate-backup
sudo tee /etc/cron.d/pickmemate >/dev/null <<'CRON'
# Pick Me Mate: pull and redeploy new versions of main every 10 minutes; back up the database every night.
*/10 * * * * root /usr/local/bin/pickmemate-update >> /var/log/pickmemate-update.log 2>&1
30 3 * * * root /usr/local/bin/pickmemate-backup >> /var/log/pickmemate-backup.log 2>&1
CRON

domain=$(sudo grep '^DOMAIN=' "$ENV_FILE" | cut -d= -f2)
say "Done. Point $domain at this server's public IP address, then open https://$domain"
echo "Check the containers with: sudo docker compose -f $DIR/deploy/oracle/docker-compose.yml --env-file $ENV_FILE ps"
