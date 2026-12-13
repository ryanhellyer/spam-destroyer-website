#!/usr/bin/env bash
# Deploy the Spam Destroyer Node app to the hellyer.kiwi Podman stack.
#
# The server has no Node and no app-level systemd unit: the app is the
# `spam-destroyer` compose service, built and run in a Node 24 container.
# The stack (compose, nginx vhost, timers, backups) lives in the server-setup
# repo; see SPAM_DESTROYER_NODE.md there.
#
# Usage:
#   ./deploy.sh
#
# Overrides:
#   DEPLOY_SERVER=ryan@hellyer.kiwi ./deploy.sh
#
set -euo pipefail

SERVER="${DEPLOY_SERVER:-ryan@hellyer.kiwi}"
REMOTE_DIR="/home/ryan/www/spam-destroyer-node"   # container: /var/www/spam-destroyer-node
CONTAINER="spam-destroyer"
BUILDER="node"                                    # idle Node base container (Node 24)
STACK_DIR="/home/ryan/server-setup"

say(){ printf '\033[1;36m==>\033[0m %s\n' "$*"; }
die(){ printf '\033[1;31m[xx]\033[0m %s\n' "$*" >&2; exit 1; }
remote(){ ssh -o BatchMode=yes "$SERVER" "$@"; }

# ---- 0. the stack side must already be deployed ----------------------------
say "Checking the stack on $SERVER ..."

remote "sudo podman container exists '$CONTAINER'" || die "Container '$CONTAINER' is missing — the stack side is not deployed.
  1. merge the server-setup branch 'spam-destroyer-node' into master
  2. on the server: cd $STACK_DIR && sudo bash install/setup.sh   (then choose 0)
  3. sudo bash scripts/render-config.sh
     sudo podman compose build node spam-destroyer
     sudo podman compose up -d --force-recreate node spam-destroyer
  See SPAM_DESTROYER_NODE.md in the server-setup repo.
  There is NO systemd unit and NO host Node — do not create one."

remote "test -f $STACK_DIR/nginx/conf.d/spam-destroyer.conf" \
  || die "The nginx vhost is missing on the server; the stack side is not deployed (see above)."

NODE_VER="$(remote "sudo podman exec $BUILDER node -v" | tr -d 'v')"
say "Builder Node: $NODE_VER"
[ "${NODE_VER%%.*}" -ge 24 ] || die "Builder runs Node $NODE_VER; need >= 24.2. Rebuild the node image on the server."

# ---- 1. secrets stay on the server ----------------------------------------
remote "test -f $REMOTE_DIR/.env" \
  || die "No $REMOTE_DIR/.env on the server. Create it first (operator-owned; see the .env contract in SPAM_DESTROYER_NODE.md). deploy.sh must not write secrets."

remote "grep -q '^HOST=0.0.0.0' $REMOTE_DIR/.env" \
  || die "HOST is not 0.0.0.0 in the server .env — nginx is a different container and cannot reach 127.0.0.1."

# ---- 2. upload -------------------------------------------------------------
say "Uploading app ..."
rsync -avz --delete \
  --exclude='.git/' \
  --exclude='.env*' \
  --exclude='node_modules/' \
  --exclude='dist/' \
  --exclude='data/' \
  --exclude='test-results/' \
  --exclude='playwright-report/' \
  --exclude='public/style.css' \
  --exclude='public/images/' \
  --exclude='public/fonts/' \
  --exclude='samedi.test/' \
  --exclude='.commandcode/' \
  --exclude='*.log' \
  ./ "$SERVER:$REMOTE_DIR/"

# ---- 3. build inside the container ----------------------------------------
say "Installing dependencies and building ..."
remote "sudo podman exec -u 0 -w /var/www/spam-destroyer-node $BUILDER sh -lc '
  if [ -f package-lock.json ]; then npm ci --no-audit --no-fund || npm install --no-audit --no-fund;
  else npm install --no-audit --no-fund; fi && npm run build'"

remote "sudo chmod 600 $REMOTE_DIR/.env"

# ---- 4. restart + health ---------------------------------------------------
say "Restarting $CONTAINER ..."
remote "sudo podman restart $CONTAINER" >/dev/null
sleep 3

if ! remote "sudo podman exec $CONTAINER node -e \"fetch('http://127.0.0.1:3000/up').then(r=>{console.log('health',r.status);process.exit(r.ok?0:1)}).catch(e=>{console.error(e.message);process.exit(1)})\""; then
  say "Health check failed — last 40 log lines:"
  remote "sudo podman logs --tail 40 $CONTAINER" || true
  die "Deploy FAILED. The app is not serving on port 3000."
fi

say "Deployed. https://spam-destroyer.com/up should return 200."
