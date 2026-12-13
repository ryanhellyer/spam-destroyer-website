import { EntitySchema } from 'typeorm';

export interface PathCounter {
    id: number;
    path: string;
    hitCount: number;
    createdAt: Date | null;
    updatedAt: Date | null;
}

export const PathCounterEntity = new EntitySchema<PathCounter>({
    name: 'PathCounter',
    tableName: 'path_counters',
    columns: {
        id: { type: Number, primary: true, generated: true },
        path: { type: String, length: 255 },
        hitCount: { type: Number, name: 'hit_count', unsigned: true, default: 0 },
        createdAt: { type: Date, name: 'created_at', nullable: true },
        updatedAt: { type: Date, name: 'updated_at', nullable: true }
    },
    indices: [
        { name: 'path_counters_path_index', columns: ['path'] },
        { name: 'path_counters_path_unique', columns: ['path'], unique: true }
    ]
});
