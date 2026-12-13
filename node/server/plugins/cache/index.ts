import type { Server } from '@hapi/hapi';
import { Redis } from 'ioredis';

export interface CacheStore {
    get(key: string): Promise<string | null>;
    set(key: string, value: string, ttlSeconds: number): Promise<void>;
    del(...keys: string[]): Promise<void>;
    increment(key: string, ttlSeconds: number): Promise<number>;
}

export interface CachePluginOptions {
    store?: CacheStore;
}

const createRedisCache = (client: Redis): CacheStore => ({

    get: (key) => client.get(key),

    set: async (key, value, ttlSeconds) => {
        await client.set(key, value, 'EX', ttlSeconds);
    },

    del: async (...keys) => {
        if (keys.length > 0) {
            await client.del(...keys);
        }
    },

    increment: async (key, ttlSeconds) => {
        const value = await client.incr(key);

        if (value === 1) {
            await client.expire(key, ttlSeconds);
        }

        return value;
    }
});

// Redis-backed cache on its own DB (Laravel's cache connection used DB 1). All
// callers treat failures as a miss, so a Redis outage degrades to SQL.
export default {
    name: 'cache',
    version: '1.0.0',

    register(server: Server, options: CachePluginOptions) {

        let client: Redis | undefined;
        let store = options.store;

        if (!store) {
            const url = process.env.REDIS_URL ?? 'redis://127.0.0.1:6379';

            client = new Redis(url, {
                db: Number(process.env.REDIS_CACHE_DB ?? 1),
                maxRetriesPerRequest: 1,
                enableOfflineQueue: false
            });

            client.on('error', (error: Error) => {
                server.log(['cache', 'redis', 'error'], error.message);
            });

            store = createRedisCache(client);
        }

        server.app.cache = store;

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
