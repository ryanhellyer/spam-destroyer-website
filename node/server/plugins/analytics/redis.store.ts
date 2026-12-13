import type { Redis } from 'ioredis';
import type { AnalyticsStore } from './analytics.store.ts';

export const createRedisAnalyticsStore = (client: Redis): AnalyticsStore => ({
    incr: (key) => client.incr(key),
    get: (key) => client.get(key),
    mget: (keys) => client.mget(keys),
    keys: (pattern) => client.keys(pattern),
    del: async (key) => {
        await client.del(key);
    }
});
