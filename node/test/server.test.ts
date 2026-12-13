import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import Crypto from 'node:crypto';
import type { Server } from '@hapi/hapi';
import { createServer } from '../server/server.ts';
import { dataSource } from '../server/db/data-source.ts';
import { PathCounterEntity } from '../server/db/entities/path-counter.entity.ts';
import { verifyPassword } from '../server/plugins/auth/passwords.ts';
import { findAll, findByAdminHash, findBySlug, insert } from '../server/plugins/links/links.repository.ts';
import { createUrlLookup } from '../server/plugins/links/url-cache.ts';
import type { CacheStore } from '../server/plugins/cache/index.ts';
import { ANALYTICS_PREFIX } from '../server/plugins/analytics/analytics.store.ts';
import type { AnalyticsStore } from '../server/plugins/analytics/analytics.store.ts';
import {
    createSyncService,
    extractSlugFromCheckPath,
    normalizePathForStorage
} from '../server/plugins/analytics/sync.service.ts';

// DATABASE_FILE=:memory: is set by `npm test` before the process starts, so the
// DataSource never touches data/app.sqlite. Redis is replaced by maps, so the
// suite has no external services.
const cacheValues = new Map<string, string>();
const analyticsValues = new Map<string, number>();

const cacheStore: CacheStore = {
    get: async (key) => cacheValues.get(key) ?? null,
    set: async (key, value) => { cacheValues.set(key, value); },
    del: async (...keys) => { keys.forEach((key) => cacheValues.delete(key)); },
    increment: async (key) => {
        const next = (Number(cacheValues.get(key)) || 0) + 1;
        cacheValues.set(key, String(next));

        return next;
    }
};

const analyticsStore: AnalyticsStore = {
    incr: async (key) => {
        const next = (analyticsValues.get(key) ?? 0) + 1;
        analyticsValues.set(key, next);

        return next;
    },
    get: async (key) => {
        const value = analyticsValues.get(key);

        return value === undefined ? null : String(value);
    },
    mget: async (keys) => keys.map((key) => {
        const value = analyticsValues.get(key);

        return value === undefined ? null : String(value);
    }),
    keys: async (pattern) => {
        const prefix = pattern.replace(/\*$/, '');

        return [...analyticsValues.keys()].filter((key) => key.startsWith(prefix));
    },
    del: async (key) => { analyticsValues.delete(key); }
};

const hit = (path: string): number => analyticsValues.get(ANALYTICS_PREFIX + path) ?? 0;

let server: Server;

const login = (email: string, password: string, next = '/admin/') => server.inject({
    method: 'POST',
    url: '/login',
    payload: { email, password, next }
});

const cookieFrom = (response: { headers: Record<string, unknown> }): string => {
    const header = response.headers['set-cookie'];
    const first = Array.isArray(header) ? header[0] : header;

    return String(first ?? '').split(';')[0];
};

before(async () => {
    server = await createServer({
        port: 0,
        cacheStore,
        analyticsStore
    });
    await server.initialize();
});

after(async () => {
    await server.stop();
});

describe('public pages', () => {
    test('renders the home page as a full document', async () => {
        const res = await server.inject({ method: 'GET', url: '/' });

        assert.equal(res.statusCode, 200);
        assert.match(String(res.headers['content-type']), /text\/html/);
        assert.match(res.payload, /<!DOCTYPE html>/i);
        assert.match(res.payload, /Spam <span>Destroyer<\/span>/);
        assert.match(res.payload, /Loved by communities worldwide/);
        assert.match(res.payload, /10K\+/);
        assert.match(res.payload, /<div data-island="protect-link">/);
        assert.match(res.payload, /href="\/style.css"/);
        assert.match(res.payload, /application\/ld\+json/);
    });

    test('renders the privacy policy with its fragment link', async () => {
        const res = await server.inject({ method: 'GET', url: '/privacy-policy/' });

        assert.equal(res.statusCode, 200);
        assert.match(res.payload, /Privacy Policy/);
        assert.match(res.payload, /<meta name="robots" content="noindex"/);
        assert.match(res.payload, /hx-get="\/fragment\/privacy-policy\/"/);
    });

    test('renders the legal notice', async () => {
        const res = await server.inject({ method: 'GET', url: '/legal-notice/' });

        assert.equal(res.statusCode, 200);
        assert.match(res.payload, /Friedrichstraße/);
        assert.match(res.payload, /hx-get="\/fragment\/legal-notice\/"/);
    });

    test('redirects the bare legal paths to their canonical trailing slash', async () => {
        const privacy = await server.inject({ method: 'GET', url: '/privacy-policy' });
        const legal = await server.inject({ method: 'GET', url: '/legal-notice' });

        assert.equal(privacy.statusCode, 301);
        assert.equal(privacy.headers.location, '/privacy-policy/');
        assert.equal(legal.statusCode, 301);
        assert.equal(legal.headers.location, '/legal-notice/');
    });

    test('renders the login form', async () => {
        const res = await server.inject({ method: 'GET', url: '/login' });

        assert.equal(res.statusCode, 200);
        assert.match(res.payload, /<form method="POST" action="\/login"/);
    });

    test('serves the login fragment for history restores', async () => {
        const res = await server.inject({ method: 'GET', url: '/fragment/login' });

        assert.equal(res.statusCode, 200);
        assert.doesNotMatch(res.payload, /<!DOCTYPE html>/i);
        assert.match(res.payload, /<form method="POST" action="\/login"/);
    });

    test('serves the home fragment without the layout', async () => {
        const res = await server.inject({ method: 'GET', url: '/fragment/' });

        assert.equal(res.statusCode, 200);
        assert.doesNotMatch(res.payload, /<!DOCTYPE html>/i);
        assert.match(res.payload, /id="page-meta"/);
        assert.match(res.payload, /<header>/);
        assert.match(res.payload, /Loved by communities worldwide/);
    });

    test('serves a legal fragment without the layout', async () => {
        const res = await server.inject({ method: 'GET', url: '/fragment/privacy-policy/' });

        assert.equal(res.statusCode, 200);
        assert.doesNotMatch(res.payload, /<!DOCTYPE html>/i);
        assert.match(res.payload, /Privacy Policy/);
        assert.match(res.payload, /data-title="Privacy Policy - Spam Destroyer"/);
    });

    test('returns a 404 fragment for an unknown fragment URL', async () => {
        const res = await server.inject({ method: 'GET', url: '/fragment/nope' });

        assert.equal(res.statusCode, 404);
        assert.doesNotMatch(res.payload, /<!DOCTYPE html>/i);
        assert.match(res.payload, /Page Not Found/);
    });

    test('returns a real HTML 404 for unknown paths', async () => {
        const res = await server.inject({ method: 'GET', url: '/nope' });

        assert.equal(res.statusCode, 404);
        assert.match(String(res.headers['content-type']), /text\/html/);
        assert.match(res.payload, /Page Not Found/);
        assert.match(res.payload, /404-man\.avif/);
    });

    test('answers the health check', async () => {
        const res = await server.inject({ method: 'GET', url: '/up' });

        assert.equal(res.statusCode, 200);
        assert.deepEqual(res.result, { ok: true });
    });

    test('keeps unknown API paths as JSON 404s', async () => {
        const res = await server.inject({ method: 'GET', url: '/api/nope' });

        assert.equal(res.statusCode, 404);
        assert.match(String(res.headers['content-type']), /application\/json/);
        assert.deepEqual(res.result, { error: 'not found' });
    });

    test('does not wrap missing static files in HTML', async () => {
        const res = await server.inject({ method: 'GET', url: '/images/missing.png' });

        assert.equal(res.statusCode, 404);
        assert.doesNotMatch(String(res.headers['content-type']), /text\/html/);
    });
});

describe('redirect engine', () => {
    test('check redirects to checking, records the click once, and checking has no bundle', async () => {
        const mapping = await insert({
            slug: 'redirect123',
            url: 'https://example.com/landing',
            adminHash: 'redirect-hash'
        });

        analyticsValues.clear();

        const check = await server.inject({ method: 'GET', url: `/check/${mapping.slug}` });

        assert.equal(check.statusCode, 302);
        assert.equal(check.headers.location, `/checking/${mapping.slug}`);
        assert.equal(check.payload, '');
        assert.equal(hit(`/check/${mapping.slug}`), 1);

        const checking = await server.inject({ method: 'GET', url: `/checking/${mapping.slug}` });

        assert.equal(checking.statusCode, 200);
        assert.match(checking.payload, /https:\/\/example\.com\/landing/);
        assert.doesNotMatch(checking.payload, /<script src/);
        assert.doesNotMatch(checking.payload, /type="module"/);
        assert.equal(hit(`/check/${mapping.slug}`), 1, 'checking must not be counted again');
        assert.equal(hit(`checking/${mapping.slug}`), 0, 'checking is in the skip list');
    });

    test('an unknown check slug is a 404 and records a 404', async () => {
        analyticsValues.clear();

        const res = await server.inject({ method: 'GET', url: '/check/does-not-exist' });

        assert.equal(res.statusCode, 404);
        assert.equal(hit('404'), 1);
        assert.equal(hit('/check/does-not-exist'), 0);
    });

    test('an unknown checking slug is a 404', async () => {
        const res = await server.inject({ method: 'GET', url: '/checking/does-not-exist' });

        assert.equal(res.statusCode, 404);
    });

    test('escapes a URL that tries to break out of the inline script', async () => {
        await insert({
            slug: 'scriptslug',
            url: 'https://example.com/</script><script>alert(1)</script>',
            adminHash: 'script-hash'
        });

        const res = await server.inject({ method: 'GET', url: '/checking/scriptslug' });

        assert.equal(res.statusCode, 200);
        assert.doesNotMatch(res.payload, /<\/script><script>/);
        assert.match(res.payload, /\\u003C/);
    });
});

describe('analytics tracking', () => {
    test('tracks the home page under the empty path', async () => {
        analyticsValues.clear();

        await server.inject({ method: 'GET', url: '/' });

        assert.equal(hit(''), 1);
    });

    test('counts a fragment as its canonical page', async () => {
        analyticsValues.clear();

        await server.inject({ method: 'GET', url: '/fragment/privacy-policy/' });

        assert.equal(hit('privacy-policy'), 1);
    });

    test('normalises every admin page to /admin', async () => {
        const mapping = await insert({
            slug: 'admin-tracking',
            url: 'https://example.com/admin',
            adminHash: 'admin-tracking-hash'
        });

        analyticsValues.clear();

        await server.inject({ method: 'GET', url: `/admin/${mapping.adminHash}` });

        assert.equal(hit('/admin'), 1);
    });

    test('skips the health check', async () => {
        analyticsValues.clear();

        await server.inject({ method: 'GET', url: '/up' });

        assert.equal(analyticsValues.size, 0);
    });

    test('tracks rendered and API 404s as 404, but ignores static misses', async () => {
        analyticsValues.clear();

        await server.inject({ method: 'GET', url: '/fragment/nope' });
        await server.inject({ method: 'GET', url: '/api/nope' });
        await server.inject({ method: 'GET', url: '/images/missing.png' });

        assert.equal(hit('404'), 2);
    });
});

describe('create flow', () => {
    test('creates a link from the plain form and redirects to the magic link', async () => {
        const res = await server.inject({
            method: 'POST',
            url: '/',
            headers: { 'content-type': 'application/x-www-form-urlencoded' },
            payload: 'to=https%3A%2F%2Fexample.com%2Fform'
        });

        assert.equal(res.statusCode, 302);

        const location = String(res.headers.location);
        assert.match(location, /^\/admin\/[a-f0-9]{64}\?created=1$/);

        const adminHash = location.split('/')[2]?.split('?')[0] ?? '';
        const mapping = await findByAdminHash(adminHash);

        assert.equal(mapping?.url, 'https://example.com/form');
        assert.equal(mapping?.slug.length, 16);

        const expected = Crypto.createHmac('sha256', String(process.env.APP_KEY))
            .update(mapping?.slug ?? '')
            .digest('hex');

        assert.equal(adminHash, expected);
    });

    test('creates a link from JSON and returns an absolute admin URL', async () => {
        const res = await server.inject({
            method: 'POST',
            url: '/',
            headers: { accept: 'application/json' },
            payload: { to: 'https://example.com/json' }
        });

        assert.equal(res.statusCode, 201);
        assert.match(
            (res.result as { adminUrl: string }).adminUrl,
            /^https:\/\/spam-destroyer\.test\/admin\/[a-f0-9]{64}$/
        );
    });

    test('rejects an invalid URL with an inline error and preserves the value', async () => {
        const res = await server.inject({
            method: 'POST',
            url: '/',
            headers: { 'content-type': 'application/x-www-form-urlencoded' },
            payload: 'to=not-a-url'
        });

        assert.equal(res.statusCode, 400);
        assert.match(res.payload, /Please enter a valid link\./);
        assert.match(res.payload, /value="not-a-url"/);
    });

    test('rejects a missing URL in the JSON branch', async () => {
        const res = await server.inject({
            method: 'POST',
            url: '/',
            headers: { accept: 'application/json' },
            payload: {}
        });

        assert.equal(res.statusCode, 400);
        assert.equal((res.result as { messages: Record<string, string> }).messages.to, 'Please enter a link.');
    });

    test('serves the admin SPA shell for a magic link without a session', async () => {
        const mapping = await insert({
            slug: 'magic-page',
            url: 'https://example.com/magic',
            adminHash: 'magic-page-hash'
        });

        const res = await server.inject({ method: 'GET', url: `/admin/${mapping.adminHash}` });

        assert.equal(res.statusCode, 200);
        assert.match(res.payload, /id="admin-app"/);
    });

    test('throttles after ten creates per minute', async () => {
        cacheValues.clear();

        for (let index = 0; index < 10; index++) {
            const res = await server.inject({
                method: 'POST',
                url: '/',
                headers: { accept: 'application/json' },
                payload: { to: `https://example.com/throttle-${index}` }
            });

            assert.equal(res.statusCode, 201, `request ${index}`);
        }

        const blocked = await server.inject({
            method: 'POST',
            url: '/',
            headers: { accept: 'application/json' },
            payload: { to: 'https://example.com/throttle-blocked' }
        });

        assert.equal(blocked.statusCode, 429);
        assert.deepEqual(blocked.result, { error: 'rate limited' });
    });
});

describe('analytics sync', () => {
    test('folds counters into SQL and deletes the keys', async () => {
        const mapping = await insert({
            slug: 'sync-slug',
            url: 'https://example.com/sync',
            adminHash: 'sync-hash'
        });

        analyticsValues.clear();
        analyticsValues.set(`${ANALYTICS_PREFIX}/check/${mapping.slug}`, 3);
        analyticsValues.set(`${ANALYTICS_PREFIX}privacy-policy`, 2);
        analyticsValues.set(`${ANALYTICS_PREFIX}404`, 1);
        analyticsValues.set(`${ANALYTICS_PREFIX}admin`, 4);

        const result = await createSyncService(analyticsStore)();

        assert.equal(result.synced, 4);
        assert.deepEqual(result.errors, []);
        assert.equal((await findBySlug(mapping.slug))?.hitCount, 3);
        assert.equal(analyticsValues.size, 0);

        const counters = await dataSource.getRepository(PathCounterEntity).find();
        const byPath = Object.fromEntries(counters.map((counter) => [counter.path, counter.hitCount]));

        assert.equal(byPath['/privacy-policy'], 2);
        assert.equal(byPath['/admin'], 4);
        assert.equal(byPath['404'], 1);
    });

    test('skips an unknown check slug but still deletes its key', async () => {
        analyticsValues.clear();
        analyticsValues.set(`${ANALYTICS_PREFIX}/check/nope`, 5);
        analyticsValues.set(`${ANALYTICS_PREFIX}home`, 1);

        const result = await createSyncService(analyticsStore)();

        assert.equal(result.synced, 1);
        assert.equal(analyticsValues.size, 0);
        assert.equal(await findBySlug('nope'), null);

        const counter = await dataSource.getRepository(PathCounterEntity).findOne({ where: { path: '/home' } });
        assert.equal(counter?.hitCount, 1);
    });

    test('returns errors instead of throwing when Redis fails', async () => {
        const broken: AnalyticsStore = {
            incr: async () => 0,
            get: async () => { throw new Error('connection refused'); },
            mget: async () => { throw new Error('connection refused'); },
            keys: async () => [`${ANALYTICS_PREFIX}broken`],
            del: async () => {}
        };

        const result = await createSyncService(broken)();

        assert.equal(result.synced, 0);
        assert.equal(result.errors.length, 1);
        assert.match(result.errors[0] ?? '', /connection refused/);
    });

    test('extracts slugs and normalises paths like the PHP service', () => {
        assert.equal(extractSlugFromCheckPath('/check/my-slug'), 'my-slug');
        assert.equal(extractSlugFromCheckPath('check/my-slug'), 'my-slug');
        assert.equal(extractSlugFromCheckPath('/about'), null);
        assert.equal(extractSlugFromCheckPath('404'), null);

        assert.equal(normalizePathForStorage('404'), '404');
        assert.equal(normalizePathForStorage('about'), '/about');
        assert.equal(normalizePathForStorage('/about'), '/about');
    });
});

describe('data layer', () => {
    test('boots the Laravel schema and its own migration ledger', async () => {
        const tables = await dataSource.query("SELECT name FROM sqlite_master WHERE type = 'table'") as Array<{ name: string }>;
        const names = tables.map((table) => table.name);

        assert.ok(names.includes('url_mappings'));
        assert.ok(names.includes('path_counters'));
        assert.ok(names.includes('users'));
        assert.ok(names.includes('typeorm_migrations'));
        assert.ok(!names.includes('migrations'), 'Laravel migration table must stay untouched');

        const ledger = await dataSource.query('SELECT name FROM typeorm_migrations') as Array<{ name: string }>;
        assert.equal(ledger.length, 1);
        assert.equal(ledger[0]?.name, '1797110400000');
    });

    test('is idempotent when migrations run again', async () => {
        await dataSource.runMigrations();

        const ledger = await dataSource.query('SELECT name FROM typeorm_migrations') as Array<{ name: string }>;
        assert.equal(ledger.length, 1);
    });

    test('reads mappings through the repository', async () => {
        const inserted = await insert({
            slug: 'abc123',
            url: 'https://example.com',
            adminHash: 'abc-hash'
        });

        assert.ok(inserted.id > 0);
        assert.ok(inserted.createdAt instanceof Date);

        const byHash = await findByAdminHash('abc-hash');
        assert.equal(byHash?.url, 'https://example.com');

        const all = await findAll();
        assert.ok(all.some((mapping) => mapping.slug === 'abc123' && mapping.hitCount === 0));
    });
});

describe('url lookup', () => {
    const memoryCache = (): { cache: CacheStore; store: Map<string, string> } => {

        const store = new Map<string, string>();

        return {
            store,
            cache: {
                get: async (key) => store.get(key) ?? null,
                set: async (key, value) => { store.set(key, value); },
                del: async (...keys) => { keys.forEach((key) => store.delete(key)); },
                increment: async (key) => {
                    const next = (Number(store.get(key)) || 0) + 1;
                    store.set(key, String(next));

                    return next;
                }
            }
        };
    };

    test('caches a hit and a miss with the PHP key names', async () => {
        const { cache, store } = memoryCache();
        let lookups = 0;

        const lookup = createUrlLookup({
            cache,
            findUrl: async () => { lookups++; return 'https://example.com'; },
            exists: async () => true
        });

        assert.equal(await lookup.getUrl('abc'), 'https://example.com');
        assert.equal(await lookup.getUrl('abc'), 'https://example.com');
        assert.equal(lookups, 1);
        assert.equal(store.get('url_mapping:abc'), JSON.stringify({ url: 'https://example.com' }));

        assert.equal(await lookup.slugExists('abc'), true);
        assert.equal(store.get('url_mapping:abc:exists'), '1');

        await lookup.clearCache('abc');
        assert.equal(store.has('url_mapping:abc'), false);
        assert.equal(store.has('url_mapping:abc:exists'), false);
    });

    test('caches a missing slug as null', async () => {
        const { cache } = memoryCache();
        let lookups = 0;

        const lookup = createUrlLookup({
            cache,
            findUrl: async () => { lookups++; return null; },
            exists: async () => false
        });

        assert.equal(await lookup.getUrl('missing'), null);
        assert.equal(await lookup.slugExists('missing'), false);
        assert.equal(await lookup.getUrl('missing'), null);
        assert.equal(lookups, 1);
    });

    test('falls back to the database when Redis fails', async () => {
        const broken: CacheStore = {
            get: async () => { throw new Error('connection refused'); },
            set: async () => { throw new Error('connection refused'); },
            del: async () => { throw new Error('connection refused'); },
            increment: async () => { throw new Error('connection refused'); }
        };

        const lookup = createUrlLookup({
            cache: broken,
            findUrl: async () => 'https://db.example',
            exists: async () => true,
            log: () => {}
        });

        assert.equal(await lookup.getUrl('abc'), 'https://db.example');
        assert.equal(await lookup.slugExists('abc'), true);
        await lookup.clearCache('abc');
    });
});


describe('auth', () => {
    test('gates the admin area for anonymous requests', async () => {
        const res = await server.inject({ method: 'GET', url: '/admin/' });

        assert.equal(res.statusCode, 302);
        assert.equal(res.headers.location, '/login?next=%2Fadmin%2F');
    });

    test('redirects /admin to the trailing-slash URL', async () => {
        const res = await server.inject({ method: 'GET', url: '/admin' });

        assert.equal(res.statusCode, 301);
        assert.equal(res.headers.location, '/admin/');
    });

    test('returns JSON 401 for the session and link APIs', async () => {
        const me = await server.inject({ method: 'GET', url: '/api/me' });
        const list = await server.inject({ method: 'GET', url: '/api/links' });

        assert.equal(me.statusCode, 401);
        assert.deepEqual(me.result, { error: 'unauthorized' });
        assert.equal(list.statusCode, 401);
        assert.deepEqual(list.result, { error: 'unauthorized' });
    });

    test('logs in, opens the shell, and rehydrates the session', async () => {
        const response = await login('admin@example.com', 'test-password');

        assert.equal(response.statusCode, 302);
        assert.equal(response.headers.location, '/admin/');

        const cookie = cookieFrom(response);
        assert.match(cookie, /^sid=/);
        assert.match(String((response.headers['set-cookie'] as string[])[0]), /HttpOnly/);

        const admin = await server.inject({ method: 'GET', url: '/admin/', headers: { cookie } });
        assert.equal(admin.statusCode, 200);
        assert.match(admin.payload, /id="admin-app"/);

        const me = await server.inject({
            method: 'GET',
            url: '/api/me',
            headers: { cookie, accept: 'application/json' }
        });
        assert.equal(me.statusCode, 200);

        assert.deepEqual(me.result, { user: { email: 'admin@example.com' } });
    });

    test('accepts a Laravel $2y$ hash prefix', async () => {
        const hash = String(process.env.ADMIN_PASSWORD_HASH).replace(/^\$2[aby]\$/, '$2y$');

        assert.equal(await verifyPassword('test-password', hash), true);
        assert.equal(await verifyPassword('wrong-password', hash), false);
    });

    test('rejects a bad password', async () => {
        const response = await login('admin@example.com', 'wrong-password');

        assert.equal(response.statusCode, 401);
        assert.match(response.payload, /Invalid email or password\./);
    });

    test('renders a validation error for a malformed login', async () => {
        const response = await server.inject({
            method: 'POST',
            url: '/login',
            payload: { email: 'not-an-email', password: '' }
        });

        assert.equal(response.statusCode, 400);
        assert.match(response.payload, /Enter a valid email address and password\./);
    });

    test('refuses to redirect to another origin', async () => {
        const response = await login('admin@example.com', 'test-password', '//evil.example');

        assert.equal(response.statusCode, 302);
        assert.equal(response.headers.location, '/admin/');
    });

    test('serves the shell for an unknown admin hash', async () => {
        const res = await server.inject({ method: 'GET', url: '/admin/does-not-exist' });

        assert.equal(res.statusCode, 200);
        assert.match(res.payload, /id="admin-app"/);
    });

    test('clears the session cookie on logout', async () => {
        const response = await login('admin@example.com', 'test-password');
        const cookie = cookieFrom(response);

        const cleared = await server.inject({
            method: 'POST',
            url: '/logout',
            headers: { cookie, accept: 'application/json' }
        });

        assert.equal(cleared.statusCode, 200);
        assert.deepEqual(cleared.result, { ok: true });

        const setCookie = String((cleared.headers['set-cookie'] as string[])[0] ?? '');
        assert.match(setCookie, /^sid=/);
        assert.match(setCookie, /Max-Age=0/);
    });

    test('throttles repeated login attempts from one IP', async () => {
        const headers = { 'x-forwarded-for': '203.0.113.7' };

        for (let attempt = 0; attempt < 10; attempt++) {
            const res = await server.inject({
                method: 'POST',
                url: '/login',
                headers,
                payload: { email: 'admin@example.com', password: 'wrong-password', next: '/admin/' }
            });

            assert.equal(res.statusCode, 401, `attempt ${attempt}`);
        }

        const blocked = await server.inject({
            method: 'POST',
            url: '/login',
            headers,
            payload: { email: 'admin@example.com', password: 'wrong-password', next: '/admin/' }
        });

        assert.equal(blocked.statusCode, 429);
        assert.match(blocked.payload, /Too many login attempts\./);
    });
});

describe('links api', () => {
    let cookie: string;

    const headers = (): Record<string, string> => ({ cookie, accept: 'application/json' });

    before(async () => {
        const response = await login('admin@example.com', 'test-password');
        cookie = cookieFrom(response);
    });

    test('lists links with live totals and hits per week', async () => {
        const mapping = await insert({
            slug: 'api-list',
            url: 'https://example.com/list',
            adminHash: 'api-list-hash'
        });

        analyticsValues.set(`${ANALYTICS_PREFIX}/check/${mapping.slug}`, 5);

        const res = await server.inject({ method: 'GET', url: '/api/links', headers: headers() });

        assert.equal(res.statusCode, 200);

        const body = res.result as { links: Array<{ adminHash: string; totalHits: number; hitsPerWeek: number }> };
        const link = body.links.find((item) => item.adminHash === 'api-list-hash');

        assert.ok(link);
        assert.equal(link.totalHits, 5);
        assert.equal(link.hitsPerWeek, 5, 'a new link is one week old');
    });

    test('returns a single link by magic hash', async () => {
        const mapping = await insert({
            slug: 'api-single',
            url: 'https://example.com/single',
            adminHash: 'api-single-hash'
        });

        const res = await server.inject({ method: 'GET', url: `/api/links/${mapping.adminHash}` });

        assert.equal(res.statusCode, 200);
        assert.equal((res.result as { link: { slug: string } }).link.slug, 'api-single');
    });

    test('updates slug, destination and email', async () => {
        const mapping = await insert({
            slug: 'api-update',
            url: 'https://example.com/old',
            adminHash: 'api-update-hash'
        });

        const res = await server.inject({
            method: 'PUT',
            url: `/api/links/${mapping.adminHash}`,
            headers: headers(),
            payload: {
                from: 'api-updated',
                to: 'https://example.com/new',
                email: 'updated@example.com'
            }
        });

        assert.equal(res.statusCode, 200);
        assert.equal((res.result as { link: { slug: string } }).link.slug, 'api-updated');

        const updated = await findByAdminHash('api-update-hash');
        assert.equal(updated?.slug, 'api-updated');
        assert.equal(updated?.url, 'https://example.com/new');
        assert.equal(updated?.email, 'updated@example.com');
    });

    test('rejects a slug that another link already uses', async () => {
        await insert({ slug: 'taken-a', url: 'https://example.com/a', adminHash: 'taken-a-hash' });
        await insert({ slug: 'taken-b', url: 'https://example.com/b', adminHash: 'taken-b-hash' });

        const res = await server.inject({
            method: 'PUT',
            url: '/api/links/taken-a-hash',
            headers: headers(),
            payload: { from: 'taken-b', to: 'https://example.com/a' }
        });

        assert.equal(res.statusCode, 400);
        assert.equal(
            (res.result as { messages: Record<string, string> }).messages.from,
            'That link is already taken.'
        );
    });

    test('rejects an invalid slug', async () => {
        await insert({ slug: 'api-invalid', url: 'https://example.com/invalid', adminHash: 'api-invalid-hash' });

        const res = await server.inject({
            method: 'PUT',
            url: '/api/links/api-invalid-hash',
            headers: headers(),
            payload: { from: 'bad slug', to: 'https://example.com/invalid' }
        });

        assert.equal(res.statusCode, 400);
        assert.match(
            (res.result as { messages: Record<string, string> }).messages.from ?? '',
            /Use only letters, numbers, hyphens and underscores\./
        );
    });

    test('answers slug availability, ignoring the current link', async () => {
        const mapping = await insert({
            slug: 'avail-a',
            url: 'https://example.com/avail',
            adminHash: 'avail-a-hash'
        });

        const free = await server.inject({ method: 'GET', url: '/api/links/slug-available?slug=free-slug&hash=nope' });
        const taken = await server.inject({ method: 'GET', url: '/api/links/slug-available?slug=avail-a&hash=nope' });
        const own = await server.inject({
            method: 'GET',
            url: `/api/links/slug-available?slug=avail-a&hash=${mapping.adminHash}`
        });

        assert.deepEqual(free.result, { available: true });
        assert.deepEqual(taken.result, { available: false });
        assert.deepEqual(own.result, { available: true });
    });

    test('deletes a link by magic hash', async () => {
        const mapping = await insert({
            slug: 'api-delete',
            url: 'https://example.com/delete',
            adminHash: 'api-delete-hash'
        });

        const res = await server.inject({ method: 'DELETE', url: `/api/links/${mapping.adminHash}` });

        assert.equal(res.statusCode, 200);
        assert.deepEqual(res.result, { deleted: true });
        assert.equal(await findByAdminHash(mapping.adminHash), null);
    });

    test('returns a JSON 404 for an unknown hash', async () => {
        const res = await server.inject({ method: 'GET', url: '/api/links/nope' });

        assert.equal(res.statusCode, 404);
        assert.deepEqual(res.result, { error: 'not found' });
    });
});
