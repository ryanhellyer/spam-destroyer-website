import * as Boom from '@hapi/boom';
import type { Request, ResponseToolkit, Server } from '@hapi/hapi';
import { Redis } from 'ioredis';
import { isAssetPath } from '../../paths.ts';
import { createAnalytics } from './analytics.service.ts';
import type { AnalyticsStore } from './analytics.store.ts';
import { createRedisAnalyticsStore } from './redis.store.ts';

export interface AnalyticsPluginOptions {
    store?: AnalyticsStore;
}

// Paths the PHP middleware skipped, plus infra endpoints. Fragments count as the
// canonical page: /fragment/privacy-policy/ is privacy-policy.
const skip = (path: string): boolean =>
    path === '/up'
    || path.startsWith('/api/')
    || path.startsWith('/checking/')
    || isAssetPath(path);

const canonicalPath = (path: string): string => {

    const canonical = path === '/fragment' || path.startsWith('/fragment/')
        ? path.slice('/fragment'.length) || '/'
        : path;

    if (canonical === '/admin' || canonical.startsWith('/admin/')) {
        return '/admin';
    }

    return canonical.replace(/^\/+|\/+$/g, '');
};

export default {
    name: 'analytics',
    version: '1.0.0',

    register(server: Server, options: AnalyticsPluginOptions) {

        let client: Redis | undefined;
        let store = options.store;

        if (!store) {
            const url = process.env.REDIS_URL ?? 'redis://127.0.0.1:6379';

            client = new Redis(url, {
                db: Number(process.env.REDIS_DB ?? 0),
                maxRetriesPerRequest: 1,
                enableOfflineQueue: false
            });

            client.on('error', (error: Error) => {
                server.log(['analytics', 'redis', 'error'], error.message);
            });

            store = createRedisAnalyticsStore(client);
        }

        const analytics = createAnalytics(store, (message, error) => {
            server.log(['analytics', 'error'], `${message}: ${String(error)}`);
        });

        server.app.analytics = analytics;

        server.ext('onPreResponse', async (request: Request, h: ResponseToolkit) => {

            if (request.method !== 'get') {
                return h.continue;
            }

            const { response } = request;
            const statusCode = Boom.isBoom(response) ? response.output.statusCode : response.statusCode;

            // A 404 is tracked separately, the way Laravel's exception handler did.
            if (statusCode === 404) {
                if (!isAssetPath(request.path)) {
                    await analytics.trackHit('404');
                }

                return h.continue;
            }

            if (statusCode !== 200) {
                return h.continue;
            }

            if (skip(request.path)) {
                return h.continue;
            }

            await analytics.trackHit(canonicalPath(request.path));

            return h.continue;
        });

        server.ext('onPostStop', async () => {

            if (!client) {
                return;
            }

            try {
                await client.quit();
            } catch {
                client.disconnect();
            }
        });
    }
};
