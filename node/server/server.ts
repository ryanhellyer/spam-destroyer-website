import Path from 'node:path';
import Hapi from '@hapi/hapi';
import type { Server } from '@hapi/hapi';
import * as Boom from '@hapi/boom';
import Inert from '@hapi/inert';
import Vision from '@hapi/vision';
import Handlebars from 'handlebars';
import { dataSource } from './db/data-source.ts';
import assets from './plugins/assets/index.ts';
import db from './plugins/db/index.ts';
import pages from './plugins/pages/index.ts';
import { renderNotFound } from './plugins/pages/pages.routes.ts';

export interface CreateServerOptions {
    port?: number;
    host?: string;
}

const statics = ['/style.css', '/robots.txt', '/favicon.ico'];

const isStatic = (path: string): boolean =>
    statics.includes(path) || ['/assets/', '/images/', '/fonts/'].some((prefix) => path.startsWith(prefix));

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

    await server.register(pages);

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

        if (isStatic(request.path)) {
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
