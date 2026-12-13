import { dataSource } from '../server/db/data-source.ts';

// Generates a migration file from the entity definitions.
// Usage: npm run migration:generate -- create-links
const name = process.argv[2];

if (!name) {
    console.error('Usage: node scripts/generate-migration.ts <name>');
    process.exit(1);
}

await dataSource.initialize();

const sqlInMemory = await dataSource.driver.createSchemaBuilder().log();

if (!sqlInMemory.upQueries.length) {
    console.log('No schema changes detected.');
    await dataSource.destroy();
    process.exit(0);
}

const timestamp = Date.now();
// TypeORM derives the migration name from the file name and requires it to end
// with the timestamp, so the class and file are both <timestamp>-<Name>.
const className = `${name.split(/[^a-zA-Z0-9]/).filter(Boolean).map((part) => part[0].toUpperCase() + part.slice(1)).join('')}`;
const migrationName = `${timestamp}-${className}`;
const file = new URL(`../server/db/migrations/${migrationName}.js`, import.meta.url);
const up = sqlInMemory.upQueries.map((query) => `    await queryRunner.query(${JSON.stringify(query.query)});`).join('\n');
const down = sqlInMemory.downQueries.map((query) => `    await queryRunner.query(${JSON.stringify(query.query)});`).join('\n');

const contents = `export class ${className} {

    name = '${timestamp}';

    async up(queryRunner) {

${up}
    }

    async down(queryRunner) {

${down}
    }
}
`;

const { writeFile } = await import('node:fs/promises');
await writeFile(file, contents);

console.log(`Wrote ${file.pathname}`);
// Generated SQL is driver-specific. Review it before committing: the baseline
// uses TypeORM's schema API so SQLite and MariaDB run the same file.
console.log('Review the generated SQL before committing.');

await dataSource.destroy();
