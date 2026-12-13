import type { Analytics } from '../analytics/analytics.service.ts';
import type { UrlMapping } from '../../db/entities/url-mapping.entity.ts';

export interface LinkJson {
    id: number;
    slug: string;
    url: string;
    adminHash: string;
    email: string | null;
    hitCount: number;
    totalHits: number;
    hitsPerWeek: number;
    createdAt: string | null;
}

// Same calculation as AdminController: totals include the unsynced Redis
// counter, and hits/week uses at least one week.
export const toLinkJson = async (mappings: UrlMapping[], analytics: Analytics): Promise<LinkJson[]> => {

    const live = await analytics.getHitCounts(mappings.map((mapping) => `/check/${mapping.slug}`));
    const now = Date.now();

    return mappings.map((mapping, index) => {

        const totalHits = (mapping.hitCount ?? 0) + (live[index] ?? 0);
        const created = mapping.createdAt ? mapping.createdAt.getTime() : now;
        const days = Math.abs(now - created) / 86_400_000;
        const weeks = Math.max(1, Math.ceil(days / 7));

        return {
            id: mapping.id,
            slug: mapping.slug,
            url: mapping.url,
            adminHash: mapping.adminHash,
            email: mapping.email,
            hitCount: mapping.hitCount ?? 0,
            totalHits,
            hitsPerWeek: Math.round((totalHits / weeks) * 1000) / 1000,
            createdAt: mapping.createdAt?.toISOString() ?? null
        };
    });
};
