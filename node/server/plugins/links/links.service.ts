import Crypto from 'node:crypto';
import type { UrlMapping } from '../../db/entities/url-mapping.entity.ts';
import { insert } from './links.repository.ts';

const MAX_ATTEMPTS = 5;

const isUniqueViolation = (error: unknown): boolean => {

    const candidate = error as { code?: string; errno?: number; message?: string };

    return candidate.code === 'SQLITE_CONSTRAINT_UNIQUE'
        || candidate.code === 'SQLITE_CONSTRAINT_PRIMARYKEY'
        || candidate.code === 'ER_DUP_ENTRY'
        || candidate.errno === 1062
        || (candidate.code === 'SQLITE_CONSTRAINT' && /unique/i.test(candidate.message ?? ''));
};

// 16 hex characters, the same shape as the PHP app. The unique index is the
// authority; a collision just retries with a new slug.
export const createLink = async (url: string): Promise<UrlMapping> => {

    const appKey = process.env.APP_KEY;

    if (!appKey) {
        throw new Error('APP_KEY is required to create links');
    }

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {

        const slug = Crypto.randomBytes(8).toString('hex');
        const adminHash = Crypto.createHmac('sha256', appKey).update(slug).digest('hex');

        try {
            return await insert({ slug, url, adminHash });
        } catch (error) {
            if (!isUniqueViolation(error) || attempt === MAX_ATTEMPTS - 1) {
                throw error;
            }
        }
    }

    throw new Error('Could not create a unique link');
};
