# Spam Destroyer — Node port

Hapi + TypeORM + Vue port of the Laravel app. Public pages render from Hapi and
swap `#content` through htmx fragments; the redirect engine, Redis analytics and
the create-link form island are live. Auth and the admin SPA land in later chunks.

The reference implementation for structure and conventions is `../samedi.test/`.

## Install

```bash
npm install
cp .env.example .env     # set APP_KEY, then DB_* and REDIS_*
npm run build            # client bundle + copied CSS/images/fonts
npm run seed             # optional: the same 12 mappings as the PHP seeder
npm run dev              # http://localhost:3000
```

`APP_KEY` must be the PHP app's key, verbatim (including `base64:`), so existing
`/admin/{hash}` magic links keep working.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Hapi with file watching |
| `npm start` | Hapi |
| `npm run build` | Build into `dist/`, copy CSS/images/fonts to `public/` |
| `npm run seed` | Insert the fallback mappings into the current database |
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
- Copying `../database/database.sqlite` to `data/app.sqlite` reads the real rows,
  but `migration:generate` reports SQLite type-length drift for that legacy file.
  Prefer a fresh file plus `npm run seed` when generating migrations.
- Tests run against `:memory:`; the `npm test` script sets the required env vars.
