import { dataSource } from '../../db/data-source.ts';
import { PathCounterEntity } from '../../db/entities/path-counter.entity.ts';

// Read-modify-write inside one transaction, matching the PHP sync (which saves
// the model so updated_at moves too).
export const addPathHits = async (path: string, delta: number): Promise<void> => {

    await dataSource.transaction(async (manager) => {

        const repository = manager.getRepository(PathCounterEntity);
        const existing = await repository.findOne({ where: { path } });
        const now = new Date();

        if (existing) {
            existing.hitCount += delta;
            existing.updatedAt = now;
            await repository.save(existing);

            return;
        }

        await repository.save(repository.create({
            path,
            hitCount: delta,
            createdAt: now,
            updatedAt: now
        }));
    });
};
