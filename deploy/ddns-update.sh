#!/usr/bin/env bash
# Optional Dynamic DNS updater for mebiusbot.dpdns.org
# Reads credentials strictly from environment variables (NEVER hardcode tokens).
set -euo pipefail

: "${DDNS_DOMAIN:=mebiusbot.dpdns.org}"
: "${DDNS_UPDATE_URL:=}"
: "${DDNS_TOKEN:=}"

if [[ -z "$DDNS_UPDATE_URL" || -z "$DDNS_TOKEN" ]]; then
  echo "[MEBIUS DDNS] Skipped: Set DDNS_UPDATE_URL and DDNS_TOKEN in .env/environment first."
  echo "Do NOT fabricate DNS records or IPs. Obtain your real updater endpoint from your DNS provider."
  exit 1
fi

PUBLIC_IP="$(curl -fsS --max-time 10 https://api.ipify.org)"
echo "[MEBIUS DDNS] Detected real public IPv4: ${PUBLIC_IP} for ${DDNS_DOMAIN}"

curl -fsS --max-time 15 \
  -H "Authorization: Bearer ${DDNS_TOKEN}" \
  -H "Content-Type: application/json" \
  -d "{\"domain\":\"${DDNS_DOMAIN}\",\"ip\":\"${PUBLIC_IP}\"}" \
  "${DDNS_UPDATE_URL}"

echo ""
echo "[MEBIUS DDNS] Update request sent."
