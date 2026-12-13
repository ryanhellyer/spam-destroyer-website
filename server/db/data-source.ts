import Path from 'node:path';
import { DataSource } from 'typeorm';
import { PathCounterEntity } from './entities/path-counter.entity.ts';
import { UrlMappingEntity } from './entities/url-mapping.entity.ts';
import { UserEntity } from './entities/user.entity.ts';

export const rootDir = Path.join(import.meta.dirname, '..', '..');

const mysql = process.env.DB_CONNECTION === 'mysql' || process.env.DB_CONNECTION === 'mariadb';

const databaseFile = process.env.DATABASE_FILE ?? Path.join(rootDir, 'data', 'app.sqlite');

const options = mysql
    ? {
        type: 'mysql' as const,
        host: process.env.DB_HOST ?? '127.0.0.1',
        port: Number(process.env.DB_PORT ?? 3306),
        database: process.env.DB_DATABASE ?? 'spam_destroyer',
        username: process.env.DB_USERNAME ?? 'root',
        password: process.env.DB_PASSWORD ?? '',
        charset: 'utf8mb4'
    }
    : {
        type: 'better-sqlite3' as const,
        database: databaseFile
    };

// One DataSource for the process. Tests point DATABASE_FILE at :memory: before
// the process starts, so this never touches data/app.sqlite.
export const dataSource = new DataSource({
    ...options,
    synchronize: false,
    logging: false,
    // Laravel owns the `migrations` table; TypeORM keeps its own ledger.
    migrationsTableName: 'typeorm_migrations',
    entities: [UrlMappingEntity, PathCounterEntity, UserEntity],
    migrations: [Path.join(import.meta.dirname, 'migrations', '*.js')]
});
