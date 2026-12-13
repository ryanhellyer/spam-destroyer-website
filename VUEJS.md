# Vue.js Integration Plan

## Purpose

Introduce Vue 3 into Spam Destroyer as **per-page islands inside the existing
Blade multi-page app**. This document inventories every front-end URL type,
states which ones get Vue and which must never load it, and defines the build,
component and endpoint work needed to ship it.

The application stays server-rendered. There is **no SPA, no client-side
router, and no Inertia**. Each page keeps its own HTML document and loads only
the JavaScript it needs.

---

## Non-negotiable constraints

1. **`/check/{slug}` is a real HTTP redirect, not a page.** It is the tracking
   and anti-spam entry point and must stay a server-side `302` with no HTML
   body, no Vue, and no JavaScript. This is part of the spam-protection
   system and must not change.
2. **`/checking/{slug}` must not load Vue.** It is a tiny HTML document whose
   only job is to redirect immediately (meta refresh + inline JS). Loading a
   framework first would delay the redirect and hurt the product.
3. **Public pages keep their PageSpeed 100/100 scores.** Vue may only enhance
   an existing server-rendered form; content must remain in Blade HTML.
4. **One HTML document per URL.** No shared SPA shell. Each page has its own
   `<html>`, its own Blade view, and its own optional Vue entry.
5. **Progressive enhancement.** Every form still submits normally without
   JavaScript. Vue intercepts the submit when available.
6. **Bundle isolation.** Public pages must never download admin code, and
   admin pages must never download public code.

---

## Complete front-end URL inventory

Grouped by *type of response*, because that is what determines whether Vue is
appropriate. Source: `routes/web.php` plus the auth routes registered by
`ryanhellyer/login-package-demo`, verified with `php artisan route:list`.

### A. Public HTML pages (each its own document)

| # | Method | URL | Handler | View | Vue? | Notes |
|---|--------|-----|---------|------|------|-------|
| A1 | GET | `/` | closure | `home.blade.php` | **Yes — small island** | Landing page; "Protect link" form is the only interactive element. |
| A2 | GET | `/privacy-policy` | closure | `privacy-policy.blade.php` | No | Static prose. |
| A3 | GET | `/legal-notice` | closure | `legal-notice.blade.php` | No | Static prose. |

Footer links use `/privacy-policy/` and `/legal-notice/` with a trailing slash;
keep both forms working when touching routing.

### B. Redirect system (no page, no Vue)

| # | Method | URL | Handler | Response | Vue? | Notes |
|---|--------|-----|---------|----------|------|-------|
| B1 | GET | `/check/{slug}` | `RedirectController@check` | **HTTP 302** to `/checking/{slug}` | **Never** | Records the hit in Redis (`trackHit('/check/{slug}')`) before redirecting. Must remain a server redirect. |
| B2 | GET | `/checking/{slug}` | `RedirectController@checking` | `redirect.blade.php` | **Never** | Plain HTML, inline `window.location` + meta refresh + fallback link. `TrackPathHits` already skips `checking/*`. |

This pair is the core of the spam-protection flow. B1 must never return HTML
and must never include asset tags; B2 must never include a bundle.

### C. Admin HTML pages (authenticated, `noindex`)

| # | Method | URL | Handler | View | Vue? | Notes |
|---|--------|-----|---------|------|------|-------|
| C1 | GET | `/admin` | `AdminController@index` | `admin-index.blade.php` | **Yes — dashboard island** | Table of every mapping; currently a full server render with one Redis hit lookup per row. |
| C2 | GET | `/admin/{hash}` | `RedirectManagementController@show` | `admin.blade.php` | **Yes — edit-form island** | Edit slug/destination/email, copy links, see total hits. |
| C3 | GET | `/admin/analytics` *(proposed, new)* | new controller | new view | **Yes — charts** | Hits over time, top slugs, hits/week. Uses existing Redis + `PathCounter` data. |

`TrackPathHits` normalises any `admin/*` GET to the single key `/admin`, so C3
will not pollute analytics keys, and `/admin/analytics` must not shadow
`/admin/{hash}` — register it **before** the wildcard route.

### D. Authentication HTML pages (guest/auth, `noindex`)

| # | Method | URL | View (login package) | Vue? |
|---|--------|-----|----------------------|------|
| D1 | GET | `/login` | `auth.login` (overridden in `resources/views/vendor/...`) | No |
| D2 | GET | `/register` | `auth.register` (overridden) | No |
| D3 | GET | `/forgot-password` | `auth.forgot-password` | No |
| D4 | GET | `/reset-password/{token}` | `auth.reset-password` | No |
| D5 | GET | `/verify-email` | `auth.verify-email` | No |
| D6 | GET | `/confirm-password` | `auth.confirm-password` | No |

These are simple server-rendered forms. Vue adds nothing. Do not refactor them
as part of this work.

### E. Non-HTML endpoints (form actions and future AJAX)

These return redirects, JSON, or empty responses — never a page and never Vue.

| # | Method | URL | Purpose | Change for Vue |
|---|--------|-----|---------|----------------|
| E1 | POST | `/` | Create redirect (`redirect.store`) | Add JSON branch returning `admin_url`. |
| E2 | PUT | `/admin/{hash}` | Update redirect (`admin.update`) | Add JSON branch; validation already returns `422` JSON. |
| E3 | DELETE | `/admin/{hash}` | Delete redirect (`admin.destroy`) | Add JSON branch returning success + id. |
| E4 | POST | `/login` | Authenticate | None. |
| E5 | POST | `/register` | Register | None. |
| E6 | POST | `/logout`, GET `/logout` | Logout | None. |
| E7 | POST | `/forgot-password` | Send reset link | None. |
| E8 | POST | `/reset-password` | Reset password | None. |
| E9 | POST | `/confirm-password` | Confirm password | None. |
| E10 | PUT | `/password` | Change password | None. |
| E11 | POST | `/email/verification-notification` | Resend verification | None. |
| E12 | GET | `/verify-email/{id}/{hash}` | Verify email (signed) | None. |
| E13 | GET | `/admin/data` *(proposed)* | Table data for the dashboard island | New JSON endpoint behind `auth`. |
| E14 | GET | `/admin/slug-available` *(proposed)* | Debounced slug check | New JSON endpoint behind `auth`. |
| E15 | GET | `/admin/analytics-data` *(proposed)* | Chart series (range param) | New JSON endpoint behind `auth`. |

### F. Error and infrastructure URLs (no Vue)

| # | Method | URL | Response | Vue? |
|---|--------|-----|----------|------|
| F1 | any | unmatched route | `errors/404.blade.php` | No |
| F2 | GET | `/up` | Health check (framework) | No |
| F3 | GET/PUT | `/storage/{path}` | Local file serving | No |
| F4 | GET | `/build/*` | Vite build assets | n/a |
| F5 | GET | `/style.css`, `/images/*`, `/fonts/*` | Copied static assets | n/a |

### G. Unused legacy view

`resources/views/page.blade.php` is not referenced by any route or controller.
It is dead code and can be deleted in a cleanup pass; it is not a URL type.

---

## Vue usage matrix

| URL type | Documents | Vue | Bundle |
|----------|-----------|-----|--------|
| Public content (A2, A3) | own | no | none |
| Public landing (A1) | own | island | `pages/home.js` |
| Redirect (B1, B2) | B1 none, B2 own | **no** | none |
| Admin (C1, C2, C3) | own each | islands | `pages/admin-index.js`, `pages/admin-edit.js`, `pages/analytics.js` |
| Auth (D1–D6) | own | no | none |
| Error (F1) | own | no | none |
| Endpoints (E) | none | no | none |

---

## Target architecture

```
resources/js/
  bootstrap.js              # axios instance + CSRF header (shared, tiny)
  pages/
    home.js                 # mounts ProtectLinkForm on #protect-link-form
    admin-index.js          # mounts RedirectsTable on #redirects-table
    admin-edit.js           # mounts AdminEditForm on #admin-edit-form
    analytics.js            # mounts AnalyticsDashboard on #analytics-dashboard
  components/
    ProtectLinkForm.vue
    RedirectsTable.vue
    AdminEditForm.vue
    SlugField.vue
    CopyButton.vue
    ConfirmDialog.vue
    AnalyticsDashboard.vue
```

Each page is still a normal Blade document:

```blade
{{-- resources/views/home.blade.php --}}
@push('scripts')
    @vite('resources/js/pages/home.js')
@endpush

<form id="protect-link-form" method="POST" action="{{ route('redirect.store') }}">
    @csrf
    ...
</form>
```

```js
// resources/js/pages/home.js
import { createApp } from 'vue';
import ProtectLinkForm from '../components/ProtectLinkForm.vue';

const el = document.getElementById('protect-link-form');
if (el) {
    createApp(ProtectLinkForm).mount(el);
}
```

The layout gains a single slot before `</body>`:

```blade
@stack('scripts')
```

Static pages push nothing, so they ship zero JavaScript beyond the existing
GoatCounter snippet.

---

## Phase 0 — Build foundations

**Goal:** Vue can be compiled and loaded per page without affecting any
existing URL.

Tasks:

1. Add `vue` and `@vitejs/plugin-vue` to `package.json` dev dependencies.
2. Add the Vue plugin and one JS entry per page to `vite.config.js`:

   ```js
   import vue from '@vitejs/plugin-vue';

   // ...
   laravel({
       input: [
           'resources/css/style.css',
           'resources/js/pages/home.js',
           'resources/js/pages/admin-index.js',
           'resources/js/pages/admin-edit.js',
       ],
       refresh: true,
   }),
   vue(),
   ```

   Keep the existing copy-CSS / copy-images / copy-fonts plugins unchanged so
   `/style.css` continues to be linked directly.

3. Add `@stack('scripts')` to `resources/views/layouts/app.blade.php`.
4. Set the CSRF header once in `resources/js/bootstrap.js`:

   ```js
   const token = document.querySelector('meta[name="csrf-token"]')?.content;
   if (token) window.axios.defaults.headers.common['X-CSRF-TOKEN'] = token;
   ```

   Add `<meta name="csrf-token" content="{{ csrf_token() }}">` to the layout.

**Acceptance criteria**

- `npm run build` succeeds; existing CSS copy still works.
- Public pages still render with no JavaScript errors.
- No existing route changes behaviour.

**Deployment note (important).** `deploy.sh` currently runs `npm run build` on
the server but **not `npm install`**, and `.gitignore` excludes
`/package-lock.json`. Adding Vue therefore requires one of:

- add `npm install` (or `npm ci` after committing a lockfile) before
  `npm run build` in `deploy.sh`; or
- commit `package-lock.json` and switch the deploy to `npm ci`.

Do this in Phase 0 or the first deploy will fail on the missing `vue` module.

---

## Phase 1 — Home "Protect link" form island

**URL affected:** A1 `GET /` and E1 `POST /`.

**Why Vue here:** direct-entry traffic means the visitor pays for one small
bundle with no preceding page load. The form benefits from inline validation,
a loading state, and a clean transition to the admin page.

Tasks:

1. Wrap the existing form in `resources/views/home.blade.php` and keep the
   native `method="POST"` fallback.
2. Create `ProtectLinkForm.vue`:
   - `@submit.prevent` → `axios.post(route, { to })`.
   - Inline `422` error rendering keyed by field.
   - Disabled/loading button state.
   - On success, `window.location.assign(response.data.admin_url)`.
3. Add an `expectsJson()` branch to `RedirectManagementController@store()`:

   ```php
   if ($request->expectsJson()) {
       return response()->json([
           'admin_url' => route('admin.show', ['hash' => $adminHash]),
       ], 201);
   }
   ```

4. Keep the existing PRG redirect for non-JSON requests.

**Acceptance criteria**

- Form works with JavaScript disabled (normal POST + redirect).
- Invalid URL shows an inline error without a full page reload.
- Successful submit lands on `/admin/{hash}`.
- Lighthouse on `/` remains at or above the current scores.

---

## Phase 2 — Admin dashboard table island

**URL affected:** C1 `GET /admin`, new E13 `GET /admin/data`.

**Why Vue here:** search, sort, filter, delete confirmation and live hit
counts are all client-side state. It also lets the server stop doing one Redis
call per row on every page load.

Tasks:

1. Create `RedirectsTable.vue` with:
   - text search across slug, destination, email;
   - sortable columns (id, hits, hits/week, created);
   - delete via `ConfirmDialog` → `axios.delete`;
   - optimistic row removal or refetch on success;
   - copy-admin-link button using `CopyButton.vue`;
   - optional 30–60 s polling of hit counts.
2. Add `GET /admin/data` behind `auth`, returning the mappings as JSON. Move
   the hit and `hits_per_week` calculation from `AdminController@index` into a
   query/service reused by both the Blade render and the JSON endpoint.
3. Add an `expectsJson()` branch to `destroy()` returning `{ deleted: true }`.
4. Keep the Blade table as the no-JS fallback inside a `<noscript>` or render
   it server-side and let Vue take over the same markup.

**Acceptance criteria**

- Table remains usable with JavaScript disabled.
- Delete asks for confirmation and updates the page without a reload.
- Search/sort work on all columns shown.
- Redis lookups happen once per request, not once per row per poll.

---

## Phase 3 — Admin edit form island

**URL affected:** C2 `GET /admin/{hash}`, E2 `PUT /admin/{hash}`, new
E14 `GET /admin/slug-available`.

**Why Vue here:** the slug field has no feedback until submit today, and the
copy logic is three hand-written global functions.

Tasks:

1. Create `AdminEditForm.vue`:
   - live preview of the full `/check/{slug}` URL;
   - debounced (300–500 ms) slug availability check;
   - inline field errors from `422` responses;
   - AJAX `PUT` with loading state and success message;
   - `CopyButton.vue` replacing `copyField` / `fallbackCopy` /
     `showCopyFeedback`.
2. Add `GET /admin/slug-available?slug=...&ignore={id}` behind `auth`,
   returning `{ available: bool }`. Reuse the same regex and uniqueness rule as
   `update()` so the client cannot accept a slug the server rejects.
3. Add an `expectsJson()` branch to `update()`.
4. Remove the inline `<script>` block from `admin.blade.php` once the
   component owns the behaviour.

**Acceptance criteria**

- Slug check matches server validation exactly.
- Save works without a reload; errors appear inline.
- Copy buttons work on modern and older browsers via the shared component.
- No global functions remain in the view.

---

## Phase 4 — Analytics dashboard (new page)

**URL affected:** C3 `GET /admin/analytics`, new E15
`GET /admin/analytics-data`.

**Why Vue here:** time-range switching, filters and charts are genuinely
reactive state and justify the framework.

Data already available:

- Redis live counters via `AnalyticsService`.
- Synced daily rows in `PathCounter` (see `analytics:sync`).
- `404` hits are already tracked in `bootstrap/app.php`.

Tasks:

1. Add a controller that aggregates hits by day and by path for a requested
   range (default 30 days).
2. Add `GET /admin/analytics` returning its own Blade view, registered before
   `admin/{hash}`.
3. Create `AnalyticsDashboard.vue` with a lightweight chart library
   (ApexCharts or ECharts), range toggles (7/30/90 days) and a top-slugs table.
4. Add a link to the page from `admin-index.blade.php`.

**Acceptance criteria**

- Page renders correct totals for a known seeded dataset.
- Range toggle refetches without a reload.
- Page is `noindex` and behind `auth`.
- No chart library is loaded on any other URL.

---

## Phase 5 — Cleanup (optional)

- Delete the unused `resources/views/page.blade.php`.
- Decide whether `resources/js/app.js` (currently 22 bytes and never loaded)
  stays or is removed now that per-page entries exist.
- Consider deleting the `/register` route if admin sign-up is not intended in
  production.

---

## Testing plan

**Automated (existing suite + new):**

- `tests/Feature/RedirectFlowTest.php` must keep passing unchanged — it guards
  B1/B2 behaviour. Add an assertion that `/check/{slug}` returns `302` with an
  empty body and a `Location` header.
- Add feature tests for the JSON branches of `store`, `update`, `destroy`.
- Add feature tests for `/admin/data` and `/admin/slug-available` (auth guard,
  payload shape).
- Run `composer test`, `composer phpstan`, and Pint on changed PHP.

**Manual / browser:**

- Disable JavaScript: A1 form, C1 table and C2 form must still work.
- Confirm `/check/{slug}` issues a `302` and never serves HTML.
- Confirm `/checking/{slug}` contains no `<script src>` to a Vue bundle.
- Lighthouse on `/` and both legal pages before/after each phase.
- Verify no Vue bundle is requested on A2, A3, B2, D1–D6, F1.

---

## Risks and mitigations

| Risk | Mitigation |
|------|------------|
| Vue bundle leaks into public/redirect pages | Per-page entries + `@stack('scripts')`; audit network tab per URL type. |
| `/check` accidentally becomes a Blade response | Explicit test asserting `302` + empty body; keep `RedirectController@check` untouched. |
| PageSpeed regression on `/` | Small island, deferred module, no CSS-in-JS; measure each phase. |
| Deploy fails on missing `vue` module | Add `npm install`/`npm ci` to `deploy.sh` (Phase 0). |
| Slug check disagrees with server validation | Share one validation rule/constant between controller and endpoint. |
| JSON endpoints bypass auth | Register all new admin endpoints inside the `auth` middleware group. |

---

## Out of scope

- Any SPA, client-side router or Inertia conversion.
- Vue on `/check/{slug}`, `/checking/{slug}`, legal pages, auth pages or 404.
- Replacing Blade with client-side rendering.
- Redesigning the existing CSS or Blade layout.

---

## Definition of done

- Each front-end URL type above behaves exactly as listed in the Vue usage
  matrix.
- `/check/{slug}` is still a server `302`; `/checking/{slug}` loads no bundle.
- Public pages keep their 100/100 PageSpeed scores.
- Existing PHPUnit tests pass; new JSON endpoints are covered.
- `npm run build` and `deploy.sh` produce a working production build with Vue
  installed on the server.
