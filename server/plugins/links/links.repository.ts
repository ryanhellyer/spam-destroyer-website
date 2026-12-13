import { dataSource } from '../../db/data-source.ts';
import { UrlMappingEntity, type UrlMapping } from '../../db/entities/url-mapping.entity.ts';

const repository = () => dataSource.getRepository(UrlMappingEntity);

export const findAll = (): Promise<UrlMapping[]> => repository().find({
    order: { createdAt: 'DESC' }
});

export const findBySlug = (slug: string): Promise<UrlMapping | null> => repository().findOne({
    where: { slug }
});

export const findByAdminHash = (adminHash: string): Promise<UrlMapping | null> => repository().findOne({
    where: { adminHash }
});

export const slugExists = async (slug: string, ignoreId?: number): Promise<boolean> => {

    const mapping = await findBySlug(slug);

    return mapping !== null && mapping.id !== ignoreId;
};

export const insert = (values: Pick<UrlMapping, 'slug' | 'url' | 'adminHash'>): Promise<UrlMapping> => {

    const now = new Date();

    return repository().save(repository().create({ ...values, createdAt: now, updatedAt: now }));
};

export const update = async (id: number, values: Partial<Pick<UrlMapping, 'slug' | 'url' | 'email'>>): Promise<void> => {

    await repository().update({ id }, { ...values, updatedAt: new Date() });
};

export const remove = async (id: number): Promise<void> => {

    await repository().delete({ id });
};

export const addHits = async (slug: string, delta: number): Promise<boolean> => {

    return dataSource.transaction(async (manager) => {

        const repository = manager.getRepository(UrlMappingEntity);
        const mapping = await repository.findOne({ where: { slug } });

        if (!mapping) {
            return false;
        }

        mapping.hitCount += delta;
        mapping.updatedAt = new Date();
        await repository.save(mapping);

        return true;
    });
};
