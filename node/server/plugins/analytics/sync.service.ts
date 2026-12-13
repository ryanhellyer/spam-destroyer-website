import { ANALYTICS_PREFIX } from './analytics.store.ts';
import type { AnalyticsStore } from './analytics.store.ts';
import type { Log } from './analytics.service.ts';
import { addHits } from '../links/links.repository.ts';
import { addPathHits } from './path-counters.repository.ts';

export interface SyncResult {
    synced: number;
    errors: string[];
}

const message = (error: unknown): string => error instanceof Error ? error.message : String(error);

// Paths are tracked without a leading slash (Laravel's request->path()), except
// the check path which the controller writes with one. Both forms map to a slug.
export const extractSlugFromCheckPath = (path: string): string | null => {
    const match = /^\/?check\/(.+)$/.exec(path);

    return match?.[1] ?? null;
};

export const normalizePathForStorage = (path: string): string => {

    if (path === '404') {
        return '404';
    }

    return path.startsWith('/') ? path : `/${path}`;
};

// Port of AnalyticsSyncService: read every counter, fold it into SQL, then drop
// the keys that were processed. Unknown slugs are deleted without an update.
export const createSyncService = (store: AnalyticsStore, log?: Log) => async (): Promise<SyncResult> => {

    let errors: string[] = [];
    let synced = 0;
    const processed: string[] = [];

    let keys: string[];

    try {
        keys = await store.keys(ANALYTICS_PREFIX + '*');
    } catch (error) {
        return { synced: 0, errors: [`Sync failed: ${message(error)}`] };
    }

    if (!Array.isArray(keys) || keys.length === 0) {
        return { synced: 0, errors: [] };
    }

    const counters: Array<{ key: string; path: string; value: number }> = [];

    for (const key of keys) {
        try {
            const value = Number(await store.get(key));

            if (value > 0) {
                counters.push({ key, path: key.slice(ANALYTICS_PREFIX.length), value });
            }
        } catch (error) {
            errors.push(`Failed to read Redis key '${key}': ${message(error)}`);
            log?.(`Failed to read Redis key '${key}'`, error);
        }
    }

    for (const counter of counters) {

        processed.push(counter.key);

        try {
            const slug = extractSlugFromCheckPath(counter.path);

            if (slug !== null) {
                const updated = await addHits(slug, counter.value);

                if (updated) {
                    synced++;
                }
            } else {
                await addPathHits(normalizePathForStorage(counter.path), counter.value);
                synced++;
            }
        } catch (error) {
            errors.push(`Failed to sync path '${counter.path}': ${message(error)}`);
            log?.(`Failed to sync path '${counter.path}'`, error);
        }
    }

    for (const key of processed) {
        try {
            await store.del(key);
        } catch (error) {
            errors.push(`Failed to reset Redis key '${key}': ${message(error)}`);
            log?.(`Failed to reset Redis key '${key}'`, error);
        }
    }

    return { synced, errors };
};
