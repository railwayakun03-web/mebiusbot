#!/usr/bin/env bash
# ==============================================================================
# MEBIUS VPS Installer — Ubuntu 22.04 LTS
# Installs: Node.js 20 LTS, npm, FFmpeg, Git, SQLite3, Nginx, Certbot, Sharp deps, PM2
# Run as root or sudo user on your persistent Ubuntu 22.04 VPS (NOT serverless).
# ==============================================================================
set -euo pipefail

echo "=== [1/6] Updating Ubuntu 22.04 packages ==="
sudo apt-get update -y
sudo apt-get install -y curl ca-certificates gnupg git build-essential python3 \
  ffmpeg sqlite3 nginx certbot python3-certbot-nginx \
  libvips-dev pkg-config ufw

echo "=== [2/6] Installing Node.js 20 LTS ==="
if ! command -v node >/dev/null 2>&1 || [[ "$(node -v | cut -d. -f1 | tr -d v)" -lt 20 ]]; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
node -v
npm -v

echo "=== [3/6] Installing PM2 globally ==="
sudo npm install -g pm2

echo "=== [4/6] Installing MEBIUS npm dependencies ==="
APP_DIR="${1:-$(pwd)}"
cd "$APP_DIR"
npm install --omit=dev

echo "=== [5/6] Securing sensitive directories ==="
mkdir -p sessions data backups temp logs
chmod 700 sessions data backups
chmod 750 temp logs

if [ ! -f .env ]; then
  cp .env.example .env
  chmod 600 .env
  echo "[!] Created .env from .env.example — EDIT .env before starting PM2!"
fi

echo "=== [6/6] Running SQLite migration & verifying 120 commands ==="
npm run migrate
npm run verify:count

echo ""
echo "=== DONE ==="
echo "Next steps:"
echo "  1. Edit .env (set OWNER_NUMBER, ADMIN_USERNAME, ADMIN_PASSWORD_HASH, API keys)"
echo "  2. Hash admin password: node scripts/create-admin.js --hash-only 'StrongPassword!'"
echo "  3. Start PM2: pm2 start ecosystem.config.cjs && pm2 save && pm2 startup"
echo "  4. Configure DNS A record for mebiusbot.dpdns.org -> <YOUR_REAL_VPS_IPV4>"
echo "  5. Enable Nginx + HTTPS (see DEPLOY.md)"
echo ""
echo "Optional (only if desktop Chrome is needed on Ubuntu 22.04):"
echo "  wget -q https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb"
echo "  sudo apt-get install -y ./google-chrome-stable_current_amd64.deb"
