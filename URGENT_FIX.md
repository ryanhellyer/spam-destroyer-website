# URGENT FIX — spam-destroyer.com returning 500

**Date:** 2026-12-14 (UTC)
**Server:** `hellyer.kiwi` (Ubuntu 26.04, Podman, rootless→rootful compose stack)
**Site:** https://spam-destroyer.com — Hapi + Vue Node app, container `spam-destroyer`
**Status:** **Resolved.** Site returns 200, DB reachable, container stable.

---

## TL;DR

1. The live app directory `~/www/spam-destroyer-node` was deleted at
   **2026-12-13 22:42:07 UTC** while its container kept running. Node had the code
   in memory, so it still answered — but every page render reads a Handlebars
   template from disk, which was gone. Every request → `500`.
2. During recovery a second, independent fault surfaced: the repo's `.env.prod`
   is a **template** with `ADMIN_PASSWORD_HASH=REPLACE_WITH_BCRYPT_HASH`. The app
   refuses to boot without a valid bcrypt hash, so it crash-looped (502) until the
   env was fixed.

Two things had to be true for this to break: the directory was removed, and the
only copy of the app's real `.env` lived inside that directory.

---

## Cause — evidence

Primary cause, from `/var/log/auth.log`:

```
2026-12-13T22:41:28  sshd-session[1521905]: pam_unix(sshd:session): session opened for user ryan
2026-12-13T22:42:07  sudo: ryan : TTY=/dev/pts/1 ; PWD=/home/ryan/www ;
                     USER=root ; COMMAND=/usr/bin/rm spam-destroyer-node/ -R
2026-12-13T22:42:22  sshd-session[1521905]: pam_unix(sshd:session): session closed for user ryan
```

A 15-second session ran exactly one command: `sudo rm spam-destroyer-node/ -R`.
This is the **live Node app** directory, not the legacy Laravel app
(`spam-destroyer.com.OLD`, which was also removed around then and is unrelated).

Corroboration:

| Evidence | Reading |
|---|---|
| `/proc/<pid>/cwd` | `/var/www/spam-destroyer-node (deleted)` |
| `podman logs spam-destroyer` | `Error: View file not found: 'home.html'. Locations searched: [.../server/views/home.html]` on every request |
| nginx access log | last `200` 22:37:56 → first `500` 23:40:51 |
| `spam-destroyer-sync.log` | `analytics:sync OK` 22:31:55 → `app not deployed yet — skipped` from 22:46:50 |
| nginx error log | `open() ".../public/robots.txt" failed (2: No such file or directory)` |

Why it returned 500 rather than 502: the process was still alive with its
JavaScript loaded. The compose command is
`cd /var/www/spam-destroyer-node || exec sleep infinity; [ -f server/server.ts ] || exec sleep infinity; exec node ...`,
so **the next restart would have made it a 502** with no app at all.

---

## Recovery — changes made

### Local repo (`/workspace`, git `ryanhellyer/spam-destroyer-website`)

- Reverted an uncommitted one-line edit to `deploy.sh` that had changed
  `REMOTE_DIR` from `/home/ryan/www/spam-destroyer-node` to
  `/home/ryan/www/spam-destroyer.com`:
  `git checkout -- deploy.sh`
  **Net change to the repo: none** (`git status` clean, `main...origin/main`).
  The original path is correct — the container CMD and the nginx vhost root both
  point at `spam-destroyer-node`.

### Server

| Change | Detail |
|---|---|
| Created app dir | `/home/ryan/www/spam-destroyer-node/` (owned `ryan:ryan`) |
| Created env | `.env` from `deploy.sh`-staged `.env.prod`, then patched `ADMIN_PASSWORD_HASH`; `0600 ryan:www-data`, 1685 bytes |
| Deployed app | `./deploy.sh` → rsync, `npm ci`, `npm run build`, `podman restart` |
| Started container | `podman start spam-destroyer` after the env fix |
| Restart count | `108` (all from the crash loop between deploy and env fix) |

Exact sequence:

```bash
# 1. revert the deploy target edit
git checkout -- deploy.sh

# 2. create the real target + its env (deploy.sh refuses to write secrets)
ssh ryan@hellyer.kiwi 'mkdir -p /home/ryan/www/spam-destroyer-node'
scp .env.prod ryan@hellyer.kiwi:/home/ryan/www/spam-destroyer-node/.env
ssh ryan@hellyer.kiwi 'chmod 600 /home/ryan/www/spam-destroyer-node/.env'

# 3. deploy (rsync builds/uploads, npm ci, vite build, restart, /up health check)
bash deploy.sh

# 4. .env.prod has a placeholder admin hash, so the app crash-looped here.
#    Replace the ADMIN_PASSWORD_HASH line with a real bcrypt hash, then start.
scp ryan@hellyer.kiwi:/home/ryan/www/spam-destroyer-node/.env /tmp/app.env
#    (patched the one line locally, then:)
scp /tmp/app.env ryan@hellyer.kiwi:/home/ryan/www/spam-destroyer-node/.env
ssh ryan@hellyer.kiwi 'chmod 600 /home/ryan/www/spam-destroyer-node/.env;
                       podman start spam-destroyer'
```

**Not changed:** nginx config, `compose.yaml`, the container's command, the
database schema (the app runs `runMigrations()` on boot; only the pre-existing
baseline migration is recorded), other sites, and no host packages installed.
No DB rows were written during the fix; only read-only `SELECT`s were run.

---

## Verification

| Check | Result |
|---|---|
| `https://spam-destroyer.com/` | 200, real page (`<title>Spam Destruction - Spam Destroyer</title>`) |
| `/up` | `200` `{"ok":true}` |
| `/login` | 200 |
| `/privacy-policy/` | 200 |
| `/robots.txt` | 200 |
| DB | connected; `url_mappings` = 25 rows |
| Container | `running`, started 11:20:03 UTC |
| `spam-destroyer-sync.timer` | ran 11:31:05 UTC → `analytics:sync OK` (the `app not deployed yet — skipped` messages stopped) |

---

## Caveats / follow-ups

1. **Admin password changed implicitly.** The pre-cutover server `.env` backup
   (`~/backups/spam-destroyer-cutover/node-env-before-2026-12-13-2143`) and
   `.env.prod` both contain the placeholder hash, so the only real bcrypt hash
   left was in the dev `.env`. The production admin password is now the dev one
   (`ADMIN_EMAIL=ryan@hellyer.kiwi`). To change it:
   `npm run password:hash -- "new"` → update `ADMIN_PASSWORD_HASH` → `podman restart spam-destroyer`.
2. **No backup contains the Node app.** The 2026-12-13 off-site www snapshot
   predates the 21:43 cutover; 2026-12-14 was taken after the 22:42 deletion.
   The app's only durable copy is the git repo.
3. **Naming trap.** The live app lives in `spam-destroyer-node`, not
   `spam-destroyer.com` (which is the legacy Laravel folder, now empty apart from
   a leftover `.env` and `..env.swp`). This mismatch is the likely reason the live
   dir was deleted by hand.
4. **Guardrail worked.** `deploy.sh` refuses to run if `$REMOTE_DIR/.env` is
   missing or lacks `HOST=0.0.0.0`, which caught the wrong-directory deploy
   attempt before it uploaded anything.
