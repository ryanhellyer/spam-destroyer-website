import { EntitySchema } from 'typeorm';

export interface UrlMapping {
    id: number;
    slug: string;
    url: string;
    adminHash: string;
    email: string | null;
    hitCount: number;
    createdAt: Date | null;
    updatedAt: Date | null;
}

export const UrlMappingEntity = new EntitySchema<UrlMapping>({
    name: 'UrlMapping',
    tableName: 'url_mappings',
    columns: {
        id: { type: Number, primary: true, generated: true },
        slug: { type: String, length: 255 },
        url: { type: String, length: 255 },
        adminHash: { type: String, name: 'admin_hash', length: 255 },
        email: { type: String, length: 255, nullable: true },
        hitCount: { type: Number, name: 'hit_count', unsigned: true, default: 0 },
        createdAt: { type: Date, name: 'created_at', nullable: true },
        updatedAt: { type: Date, name: 'updated_at', nullable: true }
    },
    // Named to match the Laravel schema, so migration:generate stays quiet.
    indices: [
        { name: 'url_mappings_slug_unique', columns: ['slug'], unique: true },
        { name: 'url_mappings_admin_hash_unique', columns: ['adminHash'], unique: true }
    ]
});
