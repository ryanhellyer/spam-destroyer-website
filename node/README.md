# Spam Destroyer — Node port

Hapi + TypeORM + Vue port of the Laravel app. This is the chunk A + A.5 state:
the public pages render from Hapi, internal links swap `#content` through htmx
fragments, and TypeORM reads the existing schema. The redirect engine, islands,
auth and admin SPA land in later chunks.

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
| `npm run migration:generate -- <name>` | Generate a migration from the entities |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Server tests (`node:test` + `server.inject()`, `:memory:`) |

Run `npm run build` before `npm run dev`, and again after changing client code.

## Notes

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
