import type { Server } from '@hapi/hapi';
import type { DataSource } from 'typeorm';
import type { AssetEntry } from './types.ts';
import type { Analytics } from './plugins/analytics/analytics.service.ts';
import type { CacheStore } from './plugins/cache/index.ts';
import type { UrlLookup } from './plugins/links/url-cache.ts';

declare module '@hapi/hapi' {
    interface ServerApplicationState {
        assets: AssetEntry;
        adminAssets: AssetEntry[];
        dataSource: DataSource;
        cache: CacheStore;
        analytics: Analytics;
        urlLookup: UrlLookup;
    }

    interface Request {
        db: DataSource;
    }
}
