import Crypto from 'node:crypto';
import Fs from 'node:fs';
import Path from 'node:path';
import { dataSource, rootDir } from '../server/db/data-source.ts';
import { UrlMappingEntity } from '../server/db/entities/url-mapping.entity.ts';

// Port of DatabaseSeeder: data/url-mappings.json when present, else the same
// fallback set. New rows get an admin_hash so they satisfy the real schema.
const fallback: Record<string, string> = {
    wandern: 'https://t.me/+VRNLJOrG7OwxZWIy',
    psb: 'https://t.me/+riKLSWe79YMyMWYy',
    kothvoice: 'https://discord.gg/UWagZcG8pj',
    ntrlkoth: 'https://discord.gg/TTphyud4PE',
    jelly: 'https://t.me/joinchat/UhDoWth1dzlVhv6j',
    '5aa95': 'http://bit.ly/berlinsocialchat',
    '94d39': 'https://clockworkbanana.com/berlin-social-chat-groups-community/',
    d2a94: 'https://discord.gg/amT2vCbJ',
    jellydiscord: 'https://discord.gg/9bfpV2z',
    'american-pro-mazda-cup': 'https://discord.gg/6s87v5',
    undiecar: 'https://discordapp.com/invite/csjKs6z',
    seacrest: 'https://discord.gg/QZZB6GZ'
};

const appKey = process.env.APP_KEY;

if (!appKey) {
    console.error('APP_KEY is required (it must match the PHP app so admin links keep working).');
    process.exit(1);
}

const jsonPath = Path.join(rootDir, 'data', 'url-mappings.json');

let mappings: Record<string, string> = fallback;

if (Fs.existsSync(jsonPath)) {
    try {
        const parsed = JSON.parse(Fs.readFileSync(jsonPath, 'utf8')) as unknown;

        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            mappings = parsed as Record<string, string>;
        } else {
            console.warn('data/url-mappings.json is not an object; using fallback data.');
        }
    } catch (error) {
        console.warn(`Could not parse data/url-mappings.json (${String(error)}); using fallback data.`);
    }
}

const adminHash = (slug: string): string =>
    Crypto.createHmac('sha256', appKey).update(slug).digest('hex');

await dataSource.initialize();
await dataSource.runMigrations();

const repository = dataSource.getRepository(UrlMappingEntity);
const now = new Date();

for (const [slug, url] of Object.entries(mappings)) {

    const existing = await repository.findOne({ where: { slug } });

    if (existing) {
        await repository.update({ id: existing.id }, { url, updatedAt: now });
    } else {
        await repository.save(repository.create({
            slug,
            url,
            adminHash: adminHash(slug),
            createdAt: now,
            updatedAt: now
        }));
    }
}

const total = await repository.count();
console.log(`Seeded ${Object.keys(mappings).length} mappings (${total} rows total).`);

await dataSource.destroy();
