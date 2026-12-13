export const ANALYTICS_PREFIX = 'analytics:hit:';

// The subset of Redis the analytics code needs. Keeping it an interface lets
// tests run without a Redis server.
export interface AnalyticsStore {
    incr(key: string): Promise<number>;
    get(key: string): Promise<string | null>;
    mget(keys: string[]): Promise<Array<string | null>>;
    keys(pattern: string): Promise<string[]>;
    del(key: string): Promise<void>;
}
