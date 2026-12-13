import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from '@hapi/hapi';
import { createServer } from '../server/server.ts';
import { dataSource } from '../server/db/data-source.ts';
import { findAll, findByAdminHash, insert } from '../server/plugins/links/links.repository.ts';
import { createUrlLookup } from '../server/plugins/links/url-cache.ts';
import type { CacheStore } from '../server/plugins/cache/index.ts';

// DATABASE_FILE=:memory: is set by `npm test` before the process starts, so the
// DataSource never touches data/app.sqlite.
let server: Server;

before(async () => {
    server = await createServer({ port: 0 });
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
        assert.match(res.payload, /<form method="POST" action="\/">/);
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

    test('renders the login form without JavaScript', async () => {
        const res = await server.inject({ method: 'GET', url: '/login' });

        assert.equal(res.statusCode, 200);
        assert.match(res.payload, /<form method="POST" action="\/login"/);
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
                del: async (...keys) => { keys.forEach((key) => store.delete(key)); }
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
            del: async () => { throw new Error('connection refused'); }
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
