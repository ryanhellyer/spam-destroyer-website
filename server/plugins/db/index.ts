import type { DataSource } from 'typeorm';
import type { Server } from '@hapi/hapi';

export interface DbPluginOptions {
    dataSource: DataSource;
}

export default {
    name: 'db',
    version: '1.0.0',

    register(server: Server, options: DbPluginOptions) {

        const { dataSource } = options;

        server.decorate('request', 'db', () => dataSource, { apply: true });
        server.app.dataSource = dataSource;

        server.ext('onPreStart', async () => {

            // SQLite needs the directory to exist before it can create the file.
            const database = dataSource.options.database;
            const type = String(dataSource.options.type);

            if ((type === 'better-sqlite3' || type === 'sqlite') && typeof database === 'string' && database !== ':memory:') {
                const { mkdirSync } = await import('node:fs');
                const { dirname } = await import('node:path');
                mkdirSync(dirname(database), { recursive: true });
            }

            if (!dataSource.isInitialized) {
                await dataSource.initialize();
            }

            await dataSource.runMigrations();
        });

        server.ext('onPostStop', async () => {

            if (dataSource.isInitialized) {
                await dataSource.destroy();
            }
        });
    }
};
