import type { Server } from '@hapi/hapi';
import { createUrlLookup } from './url-cache.ts';
import { findBySlug, slugExists } from './links.repository.ts';
import { routes, throttle } from './links.routes.ts';

export default {
    name: 'links',
    version: '1.0.0',

    register(server: Server) {

        if (!process.env.APP_KEY) {
            throw new Error('APP_KEY is required (it must match the PHP app so admin links keep working)');
        }

        server.app.urlLookup = createUrlLookup({
            cache: server.app.cache,
            findUrl: async (slug) => (await findBySlug(slug))?.url ?? null,
            exists: (slug) => slugExists(slug),
            log: (message, error) => server.log(['cache', 'error'], `${message}: ${String(error)}`)
        });

        server.ext('onPreHandler', throttle);
        server.route(routes);
    }
};
