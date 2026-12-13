import { Table, TableColumn, TableIndex } from 'typeorm';

// Baseline for the Laravel schema. Guarded per table so it is a no-op against
// the existing database and bootstraps a fresh one. Written with TypeORM's
// schema API so the same file runs on SQLite (dev/test) and MariaDB (production).
export class Baseline {

    name = '1797110400000';

    /**
     * @param {import('typeorm').QueryRunner} queryRunner
     */
    async up(queryRunner) {

        if (!(await queryRunner.hasTable('url_mappings'))) {
            await queryRunner.createTable(new Table({
                name: 'url_mappings',
                columns: [
                    { name: 'id', type: 'integer', isPrimary: true, isGenerated: true, generationStrategy: 'increment' },
                    { name: 'slug', type: 'varchar', length: '255', isNullable: false },
                    { name: 'url', type: 'varchar', length: '255', isNullable: false },
                    { name: 'hit_count', type: 'integer', unsigned: true, default: 0, isNullable: false },
                    { name: 'admin_hash', type: 'varchar', length: '255', isNullable: false },
                    { name: 'email', type: 'varchar', length: '255', isNullable: true },
                    { name: 'created_at', type: 'datetime', isNullable: true },
                    { name: 'updated_at', type: 'datetime', isNullable: true }
                ],
                indices: [
                    new TableIndex({ name: 'url_mappings_slug_unique', columnNames: ['slug'], isUnique: true }),
                    new TableIndex({ name: 'url_mappings_admin_hash_unique', columnNames: ['admin_hash'], isUnique: true })
                ]
            }), true);
        }

        if (!(await queryRunner.hasTable('path_counters'))) {
            await queryRunner.createTable(new Table({
                name: 'path_counters',
                columns: [
                    { name: 'id', type: 'integer', isPrimary: true, isGenerated: true, generationStrategy: 'increment' },
                    { name: 'path', type: 'varchar', length: '255', isNullable: false },
                    { name: 'hit_count', type: 'integer', unsigned: true, default: 0, isNullable: false },
                    { name: 'created_at', type: 'datetime', isNullable: true },
                    { name: 'updated_at', type: 'datetime', isNullable: true }
                ],
                indices: [
                    new TableIndex({ name: 'path_counters_path_index', columnNames: ['path'] }),
                    new TableIndex({ name: 'path_counters_path_unique', columnNames: ['path'], isUnique: true })
                ]
            }), true);
        }

        if (!(await queryRunner.hasTable('users'))) {
            await queryRunner.createTable(new Table({
                name: 'users',
                columns: [
                    { name: 'id', type: 'integer', isPrimary: true, isGenerated: true, generationStrategy: 'increment' },
                    { name: 'name', type: 'varchar', length: '255', isNullable: false },
                    { name: 'email', type: 'varchar', length: '255', isNullable: false },
                    { name: 'email_verified_at', type: 'datetime', isNullable: true },
                    { name: 'password', type: 'varchar', length: '255', isNullable: false },
                    { name: 'remember_token', type: 'varchar', length: '100', isNullable: true },
                    { name: 'created_at', type: 'datetime', isNullable: true },
                    { name: 'updated_at', type: 'datetime', isNullable: true }
                ],
                indices: [
                    new TableIndex({ name: 'users_email_unique', columnNames: ['email'], isUnique: true })
                ]
            }), true);
        }
    }

    /**
     * @param {import('typeorm').QueryRunner} queryRunner
     */
    async down(queryRunner) {

        await queryRunner.dropTable('url_mappings', true);
        await queryRunner.dropTable('path_counters', true);
        await queryRunner.dropTable('users', true);
    }
}
