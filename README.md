# Spam Destroyer — Node port

Hapi + TypeORM + Vue app, ported from the former Laravel app. Public pages render from Hapi and
swap `#content` through htmx fragments; the redirect engine, Redis analytics and
the create-link form island are live, and `/admin/` is a Vue SPA backed by a JSON
API. Chunk D (tests and the server-side cutover) remains.

The reference implementation for structure and conventions is `samedi.test/`
(reference only, gitignored).

## Install

```bash
npm install
cp .env.example .env     # set APP_KEY, SESSION_SECRET, then DB_* and REDIS_*
npm run build            # client bundles (public + admin) + copied assets
npm run seed             # optional: the same 12 mappings as the PHP seeder
npm run password:hash -- "your-password"   # paste into .env as ADMIN_PASSWORD_HASH
npm run dev              # http://localhost:3000
```

`APP_KEY` must be the PHP app's key, verbatim (including `base64:`), so existing
`/admin/{hash}` magic links keep working. `SESSION_SECRET` signs the session
cookie and must be at least 32 characters (`openssl rand -hex 32`).

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Hapi with file watching |
| `npm start` | Hapi |
| `npm run build` | Build into `dist/`, copy CSS/images/fonts to `public/` |
| `npm run seed` | Insert the fallback mappings into the current database |
| `npm run password:hash -- "password"` | Print a bcrypt hash for `ADMIN_PASSWORD_HASH` |
| `npm run analytics:sync` | Flush Redis counters into `url_mappings`/`path_counters` |
| `npm run migration:generate -- <name>` | Generate a migration from the entities |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Server tests (`node:test` + `server.inject()`, `:memory:`) |

Run `npm run build` before `npm run dev`, and again after changing client code.

## Notes

- `/check/{slug}` is a `302` to `/checking/{slug}` and records the click.
  `/checking/{slug}` is a standalone redirect document and loads no bundle.
- `POST /` accepts a form or JSON (`Accept: application/json` returns `201` with
  `adminUrl`), with a 10-per-minute per-IP throttle. It lands on the temporary
  server-rendered magic-link page; the admin SPA replaces that page later.
- Analytics keys are `analytics:hit:{path}`. `/checking/*`, static files, `/api/*`
  and `/up` are skipped; fragments count as their canonical page; a 404 counts
  as `404`. `npm run analytics:sync` folds the counters into SQL and deletes them.
- Redis holds the counters (DB 0) and the URL lookup cache (DB 1). Every caller
  fails open: a Redis outage degrades to SQL and never breaks a request.
- Auth is single-admin from `.env`: `ADMIN_EMAIL` plus `ADMIN_PASSWORD_HASH`
  (bcrypt, generated with `npm run password:hash`). Laravel's `$2y$` prefix is
  normalised before comparison. The session is an HttpOnly `sid` cookie
  (SameSite=Lax, 24h, Secure in production). The `users` table is kept for schema
  parity but unused.
- `POST /login` is throttled to 10 attempts per minute per IP.
- `/admin/` requires a session and serves the SPA shell; `/admin/{hash}` serves
  the same shell without a session because the hash is the capability. Vue Router
  resolves the dashboard (`/`) and edit view (`/:hash`); Pinia holds the session
  and links. The old temporary server-rendered admin page is gone.
- Admin JSON API: `GET /api/me`, `GET /api/links` (session), and
  `GET/PUT/DELETE /api/links/{hash}` plus `GET /api/links/slug-available`
  (capability).
- Public pages are real documents. Internal links also carry `hx-get="/fragment/…"`
  and `hx-push-url`; htmx swaps `#content` (page header + `<main>`) and keeps the
  footer. `/fragment/…` renders the same view with `{ layout: false }`. With
  JavaScript off the plain `href`s still work.
- Fragments include a `#page-meta` element so a swap updates the document title,
  canonical, description, robots and `<body class>`.
- `DB_CONNECTION=sqlite` (dev/test) or `mysql` (production MariaDB). The tables
  are the Laravel schema; `synchronize` is off and TypeORM keeps its own
  `typeorm_migrations` ledger, leaving Laravel's `migrations` table untouched.
- The baseline migration is guarded by `hasTable`, so it is a no-op against an
  existing database and bootstraps a fresh one.
- `data/app.sqlite` is the local dev database (gitignored). Migrations run on
  start; `npm run seed` fills it with the fallback mappings.
- Tests run against `:memory:`; the `npm test` script sets the required env vars.

## Deployment

`./deploy.sh` uploads the app to `~/www/spam-destroyer-node` on the Podman stack,
builds in the `node` container, restarts the `spam-destroyer` container, and
checks `/up`. The compose services, nginx vhost, timers, and backups live in the
`server-setup` repo (`SPAM_DESTROYER_NODE.md`). The server `.env` is
operator-owned; `deploy.sh` checks it and never writes it.
