import { ANALYTICS_PREFIX } from './analytics.store.ts';
import type { AnalyticsStore } from './analytics.store.ts';

export type Log = (message: string, error: unknown) => void;

export interface Analytics {
    trackHit: (path: string) => Promise<void>;
    getHitCount: (path: string) => Promise<number>;
}

// Analytics must never break a request: every failure is logged and treated as
// zero, matching the PHP service.
export const createAnalytics = (store: AnalyticsStore, log?: Log): Analytics => {

    const warn = (message: string, error: unknown): void => {
        log?.(message, error);
    };

    const trackHit = async (path: string): Promise<void> => {

        try {
            await store.incr(ANALYTICS_PREFIX + path);
        } catch (error) {
            warn(`Failed to track hit for '${path}'`, error);
        }
    };

    const getHitCount = async (path: string): Promise<number> => {

        try {
            const value = await store.get(ANALYTICS_PREFIX + path);

            return value ? Number(value) : 0;
        } catch (error) {
            warn(`Failed to get hit count for '${path}'`, error);

            return 0;
        }
    };

    return { trackHit, getHitCount };
};
