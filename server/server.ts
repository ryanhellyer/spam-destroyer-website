import Path from 'node:path';
import Hapi from '@hapi/hapi';
import type { Server } from '@hapi/hapi';
import * as Boom from '@hapi/boom';
import Inert from '@hapi/inert';
import Vision from '@hapi/vision';
import Handlebars from 'handlebars';
import { dataSource } from './db/data-source.ts';
import { isAssetPath } from './paths.ts';
import analytics from './plugins/analytics/index.ts';
import type { AnalyticsStore } from './plugins/analytics/analytics.store.ts';
import assets from './plugins/assets/index.ts';
import auth from './plugins/auth/index.ts';
import admin from './plugins/admin/index.ts';
import cache from './plugins/cache/index.ts';
import type { CacheStore } from './plugins/cache/index.ts';
import db from './plugins/db/index.ts';
import links from './plugins/links/index.ts';
import pages from './plugins/pages/index.ts';
import { renderNotFound } from './plugins/pages/pages.routes.ts';
import redirects from './plugins/redirects/index.ts';
import session from './plugins/session/index.ts';

export interface CreateServerOptions {
    port?: number;
    host?: string;
    // Tests inject in-memory stores so no Redis server is required.
    cacheStore?: CacheStore;
    analyticsStore?: AnalyticsStore;
}

// Builds the server without listening, so tests can use server.inject().
export async function createServer(options: CreateServerOptions = {}): Promise<Server> {

    const port = options.port ?? (Number(process.env.PORT) || 3000);
    const host = options.host ?? process.env.HOST ?? '0.0.0.0';
    const rootDir = Path.join(import.meta.dirname, '..');

    const server = Hapi.server({
        port,
        host,
        routes: {
            files: {
                relativeTo: rootDir
            }
        }
    });

    await server.register(Inert);
    await server.register({ plugin: assets, options: { rootDir } });
    await server.register({ plugin: db, options: { dataSource } });
    await server.register({ plugin: cache, options: { store: options.cacheStore } });
    await server.register({ plugin: analytics, options: { store: options.analyticsStore } });

    await server.register(Vision);
    server.views({
        engines: { html: Handlebars },
        relativeTo: import.meta.dirname,
        path: 'views',
        layout: true,
        layoutPath: 'views',
        partialsPath: 'views',
        isCached: process.env.NODE_ENV === 'production'
    });

    await server.register(auth);
    await server.register(session);
    await server.register(links);
    await server.register(redirects);
    await server.register(pages);
    await server.register(admin);

    // Hapi's built-in 404 is JSON. Pages get a real document; API and static
    // requests keep a plain response.
    server.ext('onPreResponse', (request, h) => {

        const { response } = request;

        if (!Boom.isBoom(response) || response.output.statusCode !== 404) {
            return h.continue;
        }

        if (request.path.startsWith('/api/')) {
            return h.response({ error: 'not found' }).code(404);
        }

        if (isAssetPath(request.path)) {
            return h.continue;
        }

        return renderNotFound(request, h);
    });

    return server;
}

// Only listen when run directly (node server/server.ts), not when imported.
if (import.meta.main) {

    const server = await createServer();
    await server.start();
    console.log(`Hapi listening on ${server.info.uri}`);

    let stopping = false;

    const shutdown = async (signal: string) => {

        if (stopping) {
            return;
        }

        stopping = true;
        console.log(`${signal} received, stopping`);

        await server.stop({ timeout: 5000 });
    };

    process.once('SIGTERM', () => void shutdown('SIGTERM'));
    process.once('SIGINT', () => void shutdown('SIGINT'));
}
