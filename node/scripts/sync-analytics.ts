import { Redis } from 'ioredis';
import { dataSource } from '../server/db/data-source.ts';
import { createRedisAnalyticsStore } from '../server/plugins/analytics/redis.store.ts';
import { createSyncService } from '../server/plugins/analytics/sync.service.ts';

// Replaces `php artisan analytics:sync`. Scheduled every 15 minutes in prod.
const url = process.env.REDIS_URL ?? 'redis://127.0.0.1:6379';

const client = new Redis(url, {
    db: Number(process.env.REDIS_DB ?? 0),
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false
});

client.on('error', (error: Error) => {
    console.error(`Redis error: ${error.message}`);
});

await dataSource.initialize();
await dataSource.runMigrations();

const sync = createSyncService(
    createRedisAnalyticsStore(client),
    (message, error) => console.error(`${message}: ${String(error)}`)
);

const result = await sync();

console.log(`Synced ${result.synced} path${result.synced === 1 ? '' : 's'}`);

for (const error of result.errors) {
    console.error(`  - ${error}`);
}

if (!result.errors.length) {
    console.log('Sync completed successfully');
}

await dataSource.destroy();

try {
    await client.quit();
} catch {
    client.disconnect();
}

process.exit(result.errors.length > 0 ? 1 : 0);
