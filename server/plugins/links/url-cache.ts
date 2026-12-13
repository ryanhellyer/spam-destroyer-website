import type { CacheStore } from '../cache/index.ts';

export const CACHE_TTL = 3600;
export const CACHE_PREFIX = 'url_mapping:';
export const CACHE_ALL_KEY = 'url_mappings:all';

export interface UrlLookupDeps {
    cache: CacheStore;
    findUrl: (slug: string) => Promise<string | null>;
    exists: (slug: string) => Promise<boolean>;
    log?: (message: string, error: unknown) => void;
}

export interface UrlLookup {
    getUrl: (slug: string) => Promise<string | null>;
    slugExists: (slug: string) => Promise<boolean>;
    clearCache: (slug: string) => Promise<void>;
}

// Cache-aware URL resolution. Redis is an optimisation only: every failure
// falls through to the database, matching the PHP service's fail-gracefully
// behaviour. Keys and TTL mirror Laravel's.
export const createUrlLookup = ({ cache, findUrl, exists, log }: UrlLookupDeps): UrlLookup => {

    const warn = (message: string, error: unknown): void => {
        log?.(message, error);
    };

    const read = async (key: string): Promise<string | null> => {

        try {
            return await cache.get(key);
        } catch (error) {
            warn(`cache read failed: ${key}`, error);
            return null;
        }
    };

    const write = async (key: string, value: string, ttl: number): Promise<void> => {

        try {
            await cache.set(key, value, ttl);
        } catch (error) {
            warn(`cache write failed: ${key}`, error);
        }
    };

    const drop = async (keys: string[]): Promise<void> => {

        try {
            await cache.del(...keys);
        } catch (error) {
            warn('cache delete failed', error);
        }
    };

    const getUrl = async (slug: string): Promise<string | null> => {

        const key = CACHE_PREFIX + slug;
        const cached = await read(key);

        if (cached !== null) {
            return (JSON.parse(cached) as { url: string | null }).url;
        }

        const url = await findUrl(slug);
        await write(key, JSON.stringify({ url }), CACHE_TTL);

        return url;
    };

    const slugExists = async (slug: string): Promise<boolean> => {

        const key = `${CACHE_PREFIX}${slug}:exists`;
        const cached = await read(key);

        if (cached !== null) {
            return cached === '1';
        }

        const found = await exists(slug);
        await write(key, found ? '1' : '0', CACHE_TTL);

        return found;
    };

    const clearCache = async (slug: string): Promise<void> => {

        await drop([CACHE_PREFIX + slug, `${CACHE_PREFIX}${slug}:exists`, CACHE_ALL_KEY]);
    };

    return { getUrl, slugExists, clearCache };
};
