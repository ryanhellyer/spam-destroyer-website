export interface Link {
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

export interface SessionUser {
    email: string;
}
