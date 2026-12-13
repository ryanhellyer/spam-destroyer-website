# Server deployment

This app runs on the hellyer.kiwi **Podman stack**: the app is the
`spam-destroyer` compose service, built and run in a Node 24 container. There is
no host Node, no app-level systemd unit, and nginx is another container.

- **App releases:** `./deploy.sh` — upload to `~/www/spam-destroyer-node`, build
  in the `node` container, restart `spam-destroyer`, check `/up`.
- **Server stack** (compose services, Node image, nginx vhost, timers, backups):
  the `server-setup` repo, `SPAM_DESTROYER_NODE.md`.
- **Server `.env`:** operator-owned at `~/www/spam-destroyer-node/.env`;
  `deploy.sh` checks it but never writes it.
- Do not put nginx, systemd, compose or cron configuration in this repo.
