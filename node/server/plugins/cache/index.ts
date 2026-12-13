// Cache abstraction shared by the URL lookup and analytics. The Redis
// implementation and plugin registration land with the redirect/analytics
// chunk; keeping the interface here means neither domain owns the transport.
export interface CacheStore {
    get(key: string): Promise<string | null>;
    set(key: string, value: string, ttlSeconds: number): Promise<void>;
    del(...keys: string[]): Promise<void>;
}
