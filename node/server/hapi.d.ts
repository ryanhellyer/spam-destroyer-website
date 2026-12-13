import type { Server } from '@hapi/hapi';
import type { DataSource } from 'typeorm';
import type { AssetEntry } from './types.ts';

declare module '@hapi/hapi' {
    interface ServerApplicationState {
        assets: AssetEntry;
        dataSource: DataSource;
    }

    interface Request {
        db: DataSource;
    }
}
