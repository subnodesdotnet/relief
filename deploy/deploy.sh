#!/usr/bin/env bash
# Deploy Relief to Hetzner as static files.
# Usage: ./deploy/deploy.sh
set -euo pipefail

SERVER="root@159.69.34.90"
KEY="$HOME/.ssh/claude_hetzner"
REMOTE_ROOT="/var/www/relief"
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../app" && pwd)"

echo "==> Building static export"
cd "$APP_DIR"
npm run build
test -f out/index.html || { echo "ERROR: out/index.html missing — build failed"; exit 1; }

echo "==> Uploading to $REMOTE_ROOT"
ssh -i "$KEY" "$SERVER" "mkdir -p $REMOTE_ROOT"
rsync -az --delete -e "ssh -i $KEY" out/ "$SERVER:$REMOTE_ROOT/"

echo "==> Fixing ownership"
ssh -i "$KEY" "$SERVER" "chown -R www-data:www-data $REMOTE_ROOT"

echo "==> Reloading Nginx"
ssh -i "$KEY" "$SERVER" "nginx -t && systemctl reload nginx"

echo "==> Verifying"
curl -sS -o /dev/null -w "relief.subnodes.net -> %{http_code}\n" https://relief.subnodes.net/

echo "==> Done"
