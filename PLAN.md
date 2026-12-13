# PLAN — Port Spam Destroyer to Hapi + TypeORM + Vue

> **Status:** promoted to the repository root; the Laravel tree has been
> removed. Chunk D (tests, deploy, cutover) remains.

Replace the Laravel app with a Node app built from `samedi.test`'s structure and
conventions. Same URLs, same database, same redirect/analytics behaviour, same
public design. Only the runtime and the data-access layer change.

## Ground rules

- `samedi.test/` is a reference only. Never edit it.
- The Node app now lives at the repository root. It was built in `node/` and
  promoted after chunk C; the paths below are the historical staging paths.
- Public pages stay server-rendered documents. Internal links keep real `href`s;
  htmx swaps `#content` for in-page navigation, and Vue only enhances widgets as
  islands.
- `/check/{slug}` stays a `302` with an empty body and no bundle.
  `/checking/{slug}` stays a tiny HTML document with no bundle.
- `/check/{slug}`, `/checking/{slug}` and `/up` load no JavaScript. Public pages
  (including legal and login) load one shared bundle: htmx plus islands.
- `synchronize: false`, migrations only. No redesign, no content rewrite.
- Keep the existing `.env` variable names (`DB_*`, `REDIS_*`, `APP_KEY`) so ops
  changes nothing but the process.

## What to reuse from `samedi.test`

| Use | Files |
|---|---|
| Copy as-is | `server/plugins/assets/index.ts`, `server/plugins/db/index.ts`, `server/server.ts` (plugin list edits only), `src/admin/main.ts`, `admin/index.html`, `tsconfig.json`, `scripts/generate-migration.ts`, `vitest.config.js`, `playwright.config.js` |
| Copy and adapt | `server/plugins/auth/*` (email + bcrypt instead of env creds), `server/plugins/session/index.ts` (return `{id,name,email}`), `server/plugins/admin/index.ts` (SPA routes), `server/plugins/pages/*` (views/routes), `server/hapi.d.ts` (decorations + entity types), `src/public.ts` (htmx handlers + `[data-island]` mounter), `src/admin/router.ts`, `App.vue`, `stores/*`, `views/admin-shell.html`, `vite.config.js` |
| Reference only | `test/*`, `PLAN.md`, `NOTES.md`, `server/plugins/notes/*` |

Also reuse, unchanged, the Laravel app's Vite copy plugins (CSS → `public/style.css`,
images, fonts) and the Blade markup/content for every public page.

## Target tree

```
node/
├── package.json  tsconfig.json  vite.config.js  .env.example
├── data/app.sqlite                 # dev DB, gitignored
├── admin/index.html                # SPA shell (Vite base /admin/)
├── public/                         # style.css, images, fonts, robots.txt, favicon
├── scripts/
│   ├── generate-migration.ts
│   ├── sync-analytics.ts           # replaces analytics:sync
│   └── hash-password.ts            # prints a bcrypt hash for .env
├── server/
│   ├── server.ts
│   ├── db/
│   │   ├── data-source.ts          # sqlite (dev/test) | mysql (prod), env-driven
│   │   ├── entities/{url-mapping,path-counter,user}.entity.ts
│   │   └── migrations/<ts>-<Name>.js   # .js: TypeORM's loader + tsc exclusion
│   ├── plugins/
│   │   ├── assets/  db/  cache/  session/  auth/  admin/
│   │   ├── pages/                  # home, legal, 404, login views
│   │   ├── links/                  # repository + routes + Joi (CRUD, magic link)
│   │   ├── redirects/              # /check, /checking
│   │   └── analytics/              # service + onPreResponse tracking + sync core
│   └── views/                      # Handlebars: layout, home, legal, 404, redirect, login, admin-shell
├── src/
│   ├── public.ts                   # island mounter
│   ├── islands/ProtectLinkForm.vue
│   ├── admin/{main.ts,router.ts,App.vue,stores/,views/,components/}
│   └── shared/                     # types + api client used by both bundles
└── test/{server.test.ts,unit/,e2e/}
```

## Routes

| Method | URL | Surface | Rendered by | JS | Auth |
|---|---|---|---|---|---|
| GET | `/` | public | `pages` + home view | bundle + island | – |
| GET | `/privacy-policy/` `/legal-notice/` | public | `pages` | bundle | – |
| GET | `/fragment/` `/fragment/{page}/` | public | same view, `{layout:false}` | htmx swap | – |
| GET | `/fragment/{unknown}` | public | 404 view, `{layout:false}`, 404 | htmx swap | – |
| POST | `/` | form | `links` (302 → `/admin/{hash}`; JSON → `201 {adminUrl}`) | island intercepts | – |
| GET | `/check/{slug}` | redirect | `redirects` → **302** `/checking/{slug}` | none | – |
| GET | `/checking/{slug}` | redirect | `redirects`, standalone view | none | – |
| GET | `/login` | auth | `auth`, public layout | none | – |
| POST | `/login` | auth | `auth` (302 `/admin/` or 401) | none | – |
| POST | `/logout` | auth | `auth` | SPA fetch | session |
| GET | `/admin` | admin | 301 → `/admin/` | – | – |
| GET | `/admin/` | admin | SPA shell | admin bundle | session |
| GET | `/admin/{hash}` | admin | SPA shell (magic link) | admin bundle | capability |
| GET | `/api/me` | api | `{user}` or JSON 401 | – | session |
| GET | `/api/links` | api | dashboard list (+ totals, hits/week) | – | session |
| GET | `/api/links/slug-available` | api | `{available}` (literal route first) | – | capability |
| GET/PUT/DELETE | `/api/links/{hash}` | api | read/update/delete by magic hash | – | capability |
| GET | `/up` | infra | `{ok:true}` | – | – |

- The non-slash forms of `/privacy-policy` and `/legal-notice` 301 to the slash
  form; Hapi is literal about trailing slashes.
- `/admin/{hash}` is the only admin route without a session: the hash is the
  capability, exactly as today. The SPA fetches the link; an unknown hash shows
  "not found" in the SPA instead of a server 404.
- `/register`, `/forgot-password`, `/reset-password`, `/verify-email`,
  `/confirm-password`, `/password`, `/email/verification-notification` and
  `GET /logout` are dropped. They are demo scaffolding from the login package.

## Data — same schema, TypeORM access

Keep MariaDB in production and SQLite locally/in tests, driven by the existing
`DB_CONNECTION`. Tables and columns stay byte-identical:

| Entity | Table | Columns |
|---|---|---|
| `UrlMapping` | `url_mappings` | `id`, `slug` unique varchar(255), `url` varchar(255), `hit_count` int unsigned default 0, `admin_hash` unique varchar(255), `email` varchar(255) null, `created_at`, `updated_at` |
| `PathCounter` | `path_counters` | `id`, `path` unique varchar(255), `hit_count` int unsigned default 0, `created_at`, `updated_at` |
| `User` | `users` | `id`, `name`, `email` unique, `email_verified_at` null, `password`, `remember_token` null, `created_at`, `updated_at` |

The `users` table is kept because it exists in the production schema; the Node
app authenticates from `.env` and never reads it.

- Entity properties are camelCase; every column sets `name:` to the existing
  snake_case name. Explicit lengths, `unsigned: true`, `createDate`/`updateDate`.
- `server/db/data-source.ts` mirrors `samedi.test`'s: one `DataSource`, exported.
  `DB_CONNECTION=sqlite` → `better-sqlite3` at `data/app.sqlite` (copy the current
  `database/database.sqlite` there to keep dev data); `mysql` → `mysql2` using
  `DB_HOST/DB_PORT/DB_DATABASE/DB_USERNAME/DB_PASSWORD`. Tests use
  `DATABASE_FILE=:memory:`, as the PHP suite already does.
- TypeORM gets its own migration table (`migrationsTableName:
  'typeorm_migrations'`) so Laravel's `migrations` table is untouched. The
  baseline migration creates the three tables **only if absent** (`hasTable`), so
  it is a no-op against the live database and bootstraps a fresh one.
- Write migrations with TypeORM's schema API (`createTable`, `addColumn`), not raw
  generator SQL: SQLite (dev/test) and MariaDB (prod) must run the same files.
  Review any `generate-migration` output that emits driver-specific SQL.
- Keep the PHP behaviour: `admin_hash = HMAC-SHA256(slug, APP_KEY)` using the raw
  `APP_KEY` string (including the `base64:` prefix) so existing magic links keep
  working. It is generated once at creation and never changes when the slug is
  edited. Collision handling is a retry loop on the unique violation
  (`ER_DUP_ENTRY` / `SQLITE_CONSTRAINT_UNIQUE`).
- `hits_per_week = round(totalHits / max(1, ceil(daysSinceCreation / 7)), 3)`,
  and `totalHits = hit_count + live Redis counter`, ported verbatim.

## Analytics and cache (Redis stays)

Redis remains the source of unsynced counters; TypeORM owns SQL.

- Key format `analytics:hit:{path}` (Laravel's `laravel-database-analytics:`
  prefix disappears). `recordHit` never throws: log and continue.
- Tracking rules to reproduce exactly:
  - `/check/{slug}`: `recordHit('/check/' + slug)` inside the redirect handler,
    before the 302. Middleware only counts `200`, so no double count.
  - `onPreResponse`, `GET` + `200`: skip `/checking/*`, `/assets/*`,
    `/admin/assets/*`, `/style.css`, `/images/*`, `/fonts/*`, `/api/*`, `/up`.
  - Every `/admin/*` (including `/admin`) records the single path `/admin`.
  - `GET /fragment/...` records its canonical page (`/fragment/privacy-policy/`
    counts as `privacy-policy`), so htmx navigation is not counted twice.
  - Other paths record the path without leading/trailing slashes (Laravel
    `request->path()`), e.g. `privacy-policy`.
  - A 404 records the literal path `404`; a missing static file does not.
  - The sync normalises stored paths to a leading slash (`/privacy-policy`),
    keeps `404` as-is, and maps `/check/{slug}` onto `url_mappings.hit_count`.
- `scripts/sync-analytics.ts` ports `AnalyticsSyncService`: `KEYS analytics:hit:*`,
  per-key transaction, `hit_count + delta`, then delete the key; returns
  `{synced, errors}` and exits non-zero on errors. Scheduled every 15 minutes.
  Before cutover run `php artisan analytics:sync` once so no unsynced keys remain
  under the old prefix.
- URL lookup cache: same keys and TTL in Redis DB 1 rather than Laravel's cache
  store — `url_mapping:{slug}` (`url`, 3600s), `url_mapping:{slug}:exists`, and
  the `url_mappings:all` invalidation key. Cleared on create/update/delete; old
  and new slug both cleared when a slug changes. Use one `MGET` for the
  dashboard instead of one `GET` per row.

## Frontend

**Public pages** — Handlebars copies of the existing Blade views, rendered by
Vision into one layout. The same `style.css`, images and fonts are linked from
`/style.css` etc.

- Navigation is hypermedia: real `<a href>` links plus `hx-get="/fragment/…"` and
  `hx-push-url`. htmx swaps `#content`, which contains the page header and
  `<main>`; the footer stays put. `hx-history="false"` plus a
  `htmx:historyCacheMiss` handler makes back/forward fetch the fragment.
- A fragment is the same view rendered with `{layout:false}`. A `page-meta`
  partial carries title/description/canonical/robots/body-class so each swap
  updates the document head and `<body class>`, not just the content.
- Without JavaScript every link and the form still work as ordinary requests.
  With htmx, 400 and 404 fragments swap in place.
- `ProtectLinkForm.vue` mounts on `<form data-island="protect-link">`; it posts
  JSON, renders inline field errors from `422`/`400`, and on success navigates to
  `adminUrl`. Islands are unmounted on `htmx:beforeSwap` and re-mounted on
  `htmx:load`.
- One shared public bundle (htmx + Vue, ~58 kB gzip) is emitted only when the
  Vite manifest exists. `/check`, `/checking` and `/up` never include it.

**Admin SPA** — the only client-rendered surface:

- `admin/index.html` shell rendered by Hapi through Vision with `{layout:false}`;
  asset URLs come from the Vite manifest, as in `samedi.test`.
- Vue Router `createWebHistory('/admin/')`: `/` dashboard, `/:hash` edit view,
  catch-all → dashboard. `/admin/{hash}` therefore keeps the current URL shape.
- Pinia `session` store (`/api/me`, 401 = signed out) and `links` store
  (list, load, update, remove).
- `DashboardView` keeps the current table columns (ID, slug, destination, admin
  link, hits, hits/week, email, created) plus search, sort, copy and delete with
  confirmation. `EditView` keeps slug/destination/email, the `/check/` prefix
  preview, the admin URL copy, live hit total and debounced slug-availability.
- The SPA gate mirrors `samedi.test`: server gates `/admin/` with a 302 to
  `/login?next=…`; the client calls `/api/me`, and an unauthenticated dashboard
  redirects to login. The `/:hash` route is exempt (capability link).
- Two Vite entries: `src/public.ts` (islands) and `admin/index.html` (SPA), with
  the copy-CSS/images/fonts plugins kept. `src/public.ts` never imports from
  `src/admin/`; shared types/client live in `src/shared/`.

**Validation** — one Joi schema per write path, `abortEarly: false`, shared by
the form endpoint and the API, exactly like the notes schema:
`to` required URL ≤2048; `from` required `^[a-zA-Z0-9_-]+$` ≤255 and unique
(ignoring the current id); `email` optional email ≤255. Errors return
`{error, messages: {field: message}}` so both the island and the SPA can render
per-field messages.

## Auth and security

- Single admin from `.env`: `ADMIN_EMAIL` and `ADMIN_PASSWORD_HASH` (bcrypt).
  `npm run password:hash -- "…"` prints a hash to paste into `.env`. Verify with
  `bcrypt.compare` after normalising a `$2y$` prefix. The `users` table stays for
  schema parity but is unused.
- Hapi cookie session (iron, `sid`, HttpOnly, SameSite=Lax, 24h, Secure in prod)
  from `@hapi/cookie`, secret from `SESSION_SECRET` — Laravel's DB sessions
  cannot be reused, so admins log in once after cutover. The `sessions`, `cache`
  and `jobs` tables remain but are unused.
- The session carries a short fingerprint of the password hash, so changing the
  env password invalidates existing cookies.
- `POST /` keeps the `10` requests/minute per IP throttle (Redis `INCR` + TTL);
  `POST /login` uses the same guard.
- CSRF: SameSite=Lax plus the signed cookie is sufficient for the authenticated
  mutations (cross-site POSTs carry no cookie); no `@hapi/crumb`, matching
  `samedi.test`. Add it later if you want Laravel-parity tokens.

## PHP → Node map

| Laravel | Node |
|---|---|
| `routes/web.php` | `plugins/*/*.routes.ts` |
| `RedirectController` | `plugins/redirects/redirects.routes.ts` |
| `RedirectManagementController` | `plugins/links/{links.routes,links.repository,links.schema}.ts` |
| `AdminController` | `plugins/links` list query + `plugins/admin` |
| `TrackPathHits`, 404 handler in `bootstrap/app.php` | `plugins/analytics/index.ts` (`onPreResponse`) |
| `AnalyticsService` / `AnalyticsConstants` | `plugins/analytics/analytics.service.ts` |
| `AnalyticsSyncService` / `analytics:sync` | `plugins/analytics/sync.service.ts` + `scripts/sync-analytics.ts` |
| `UrlLookupService` | `plugins/links/url-cache.ts` |
| Eloquent models | `server/db/entities/*.entity.ts` |
| Laravel migrations | `server/db/migrations/` (schema API, TypeORM table) |
| Blade views + layout | `server/views/*.html` (Handlebars) |
| `resources/css/style.css`, images, fonts | `public/` + the kept copy plugins |
| `resources/js/app.js` | `src/public.ts` + `src/islands/` |
| `AuthenticatedSessionController`, login package | `plugins/auth/` |
| `User` + `/register` | `User` entity (schema parity only) + `scripts/hash-password.ts` |

## Build stages

| # | Stage | Done when |
|---|---|---|
| 0 | Scaffold: Hapi + Vision + assets plugin + Vite manifest, `/up`, 404 | `npm run dev` serves full HTML documents with the real CSS and no JS |
| 1 | Public pages: home, privacy, legal, login, 404 converted to Handlebars | URLs render identically to the PHP site; links work with JS off |
| 2 | Data layer: three entities, baseline migration, repositories, URL cache | copies of existing `url_mappings`/`path_counters` rows read correctly; migrations no-op on the seeded DB |
| 2b | Public fragment navigation (A.5): htmx, `/fragment/*`, `#content` swaps, head/body sync | footer and back links swap without a reload; back/forward works; JS-off links still work |
| 3 | Redirect engine + analytics: `/check`, `/checking`, hit tracking, sync script | 302 + `Location` + empty body; `/checking` contains no script tag; sync moves counters into SQL and clears Redis |
| 4 | Create flow: `POST /` (form + JSON), slug generation, retry, throttle, home island | works with JS off; island shows inline errors and lands on `/admin/{hash}` |
| 5 | Auth: login/logout, cookie strategy, `/api/me`, admin gate, `password:hash` | anonymous `/admin/` → `/login?next=%2Fadmin%2F`; env credentials work |
| 6 | Admin SPA: router, Pinia, dashboard, edit view, link APIs | dashboard lists every mapping with correct totals; magic link works; edit/delete work without reload |
| 7 | Parity checks: path tracking, 404 tracking, meta/noindex, structured data | analytics keys match the rules above; no bundle on `/check`/`/checking`/`/up` |
| 8 | Tests, deploy, cutover | `npm run test:all` green; `deploy.sh`/nginx/systemd updated; production smoke test passes |

### Delivery

One branch, one commit per stage (each revertable on its own), four reviewable
chunks. Only two stop for a decision.

| Chunk | Stages | Working when done | Review |
|---|---|---|---|
| A | 0–2 | Public pages render from Hapi; TypeORM reads the real schema | diff |
| A.5 | 2b | Footer and back links swap without a reload; history and JS-off paths work | **stop** — feature review |
| B | 3–4 | `/check` → `/checking` and the create form work end-to-end | **stop** — core product |
| C | 5–6 | Login, gate, dashboard and magic link at parity | diff |
| D | 7–8 | Analytics parity, tests green, deploy ready | **stop** — pre-cutover |

Rationale: each parity landmine (raw `APP_KEY` HMAC, Redis key shapes, `$2y$`
bcrypt) is tested in the chunk that introduces it instead of being buried in an
SPA that does not work yet. Cutover is the only irreversible step and keeps its
own ordered checklist.

## Tests

| Layer | Tool | Covers |
|---|---|---|
| Server | `node --test` + `server.inject()`, `DATABASE_FILE=:memory:` | documents, fragments (200 + 404, no layout), 404, `/check` 302 with empty body, `/checking` 200 + URL, create validation (form/JSON), login + gate, magic-link API, slug uniqueness |
| Analytics | `node --test` with a fake Redis client | key names (`privacy-policy`, `/check/x`, `/admin`, `404`), skip list, sync deltas, slug extraction, path normalisation |
| Components | Vitest + Vue Test Utils (jsdom) | `ProtectLinkForm` errors/loading/redirect, SPA stores and views |
| Browser | Playwright | form with JS on and off, login, client-side nav, dashboard search/sort/delete, direct `/admin/{hash}` hit |

Port the PHP cases one-for-one: `RedirectFlowTest`, `RedirectManagementTest`,
`HomePageTest`, `ServiceTest`, `SyncAnalyticsCommandTest`, `AnalyticsSyncServiceTest`,
`UrlLookupServiceTest`. Add a test that pins the exact Redis key strings, since
that is the only place a silent drift would split the analytics data.

## Deploy and cutover

> **Update:** deployment is the Podman stack in the `server-setup` repo
> (`SPAM_DESTROYER_NODE.md`). The systemd/nginx notes below are historical.

- Replace `deploy.sh`: rsync, `npm ci`, `npm run build`, restart a systemd unit
  (`node server/server.ts`, env from `EnvironmentFile`), keep nginx in front
  (static `dist/` + `/style.css`, proxy the rest to `:3000`).
- Cron: `*/15 * * * * cd /srv/spam-destroyer && node --env-file-if-exists=.env scripts/sync-analytics.ts`
  (replaces `schedule:run`).
- Cutover order: stop PHP → run `php artisan analytics:sync` → back up the
  database → start Node (baseline migration no-ops) → check `/check/known`,
  `/checking/known`, `/admin/`, a magic link, a create, and the admin dashboard.
- Rollback: the Node app only writes `url_mappings.hit_count` and
  `path_counters`, so restoring the PHP app loses nothing but post-cutover hits.
- Add `/node/node_modules`, `/node/dist`, `/node/data`, `/node/.env` to
  `.gitignore`. Promote `node/` to the root and delete the Laravel tree only
  after the smoke test passes.

## Decisions to confirm

1. Build in `node/` then promote to root (vs. converting in place on a branch).
2. Public pages use htmx fragment navigation (`#content` swaps) in addition to
   islands, so legal/login pages load the shared bundle. Accepted for in-page
   navigation; the redirect endpoints still load nothing.
3. Single admin from `.env` (`ADMIN_EMAIL` + `ADMIN_PASSWORD_HASH`), as in
   samedi. The `users` table stays for schema parity but is unused.
4. URL lookup cache moves to Redis DB 1, same keys/TTL (vs. keeping the `cache`
   table or dropping the cache).
5. Drop the demo auth routes (register/reset/verify). Registration currently
   lets anyone create an admin account.
6. Magic-link admin pages become JavaScript-dependent (SPA). Public pages keep
   their no-JS fallback.

## Out of scope

Design/content changes, the WordPress plugin, new analytics charts or an
`/admin/analytics` page, a client-side router/SPA on public pages (htmx is
server-driven), email delivery, and any change to `samedi.test`.

## Risks

| Risk | Mitigation |
|---|---|
| SQLite/MariaDB DDL divergence | Schema-API migrations, run in tests; baseline guarded by `hasTable` |
| A `$2y$` hash in `.env` is rejected | Normalise the prefix in `verifyPassword`; unit tested |
| Analytics key drift | Pin key strings in tests; drain the old prefix before cutover |
| SPA breaks magic links | `/admin/{hash}` keeps its URL and is served unauthenticated; Playwright covers a direct hit |
| PageSpeed regression | One public bundle (htmx + Vue, ~58 kB gzip); nothing on `/check`/`/checking`/`/up`; measure after the island lands |
| Deploy fails on missing deps | `npm ci` + committed `package-lock.json` in `deploy.sh` |
| TypeORM major/API drift in `samedi.test`'s ranges | Pin resolved versions at scaffold time and verify `typecheck` + migrations |
