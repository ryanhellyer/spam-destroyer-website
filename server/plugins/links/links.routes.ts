import type { Request, ResponseToolkit, ServerRoute } from '@hapi/hapi';
import type { ValidationError } from 'joi';
import { baseUrl } from '../../url.ts';
import { contextFor, homePage } from '../pages/pages.data.ts';
import { findAll, findByAdminHash, findBySlug, remove, slugExists, update } from './links.repository.ts';
import { linkSchema, updateSchema } from './links.schema.ts';
import { createLink } from './links.service.ts';
import { toLinkJson } from './links.stats.ts';

const THROTTLE_LIMIT = 10;
const THROTTLE_WINDOW = 60;

const isJson = (request: Request): boolean =>
    String(request.headers.accept ?? '').includes('application/json')
    || String(request.headers['content-type'] ?? '').includes('application/json');

const valueOf = (payload: unknown): string => {

    const values = payload as { to?: unknown } | null;

    return String(values?.to ?? '');
};

const messagesFor = (error: ValidationError): Record<string, string> =>
    Object.fromEntries(error.details.map((detail) => [String(detail.path[0] ?? 'to'), detail.message]));

const unauthorized = (h: ResponseToolkit) => h.response({ error: 'unauthorized' }).code(401);

// Laravel's throttle: 10 requests per minute per IP. Fails open if Redis is
// unavailable, so a cache outage cannot take the form down.
export const throttle = async (request: Request, h: ResponseToolkit) => {

    if (request.method !== 'post' || request.path !== '/') {
        return h.continue;
    }

    const forwarded = request.headers['x-forwarded-for'];
    const ip = (typeof forwarded === 'string' ? forwarded.split(',')[0]?.trim() : '') || request.info.remoteAddress;

    let count: number;

    try {
        count = await request.server.app.cache.increment(`throttle:create:${ip}`, THROTTLE_WINDOW);
    } catch (error) {
        request.server.log(['throttle', 'error'], `Rate limit check failed: ${String(error)}`);

        return h.continue;
    }

    if (count <= THROTTLE_LIMIT) {
        return h.continue;
    }

    if (isJson(request)) {
        return h.response({ error: 'rate limited' }).code(429).takeover();
    }

    return h.response('Too many requests. Please try again in a minute.').code(429).type('text/plain').takeover();
};

export const routes: ServerRoute[] = [
    {
        method: 'POST',
        path: '/',
        options: {
            auth: false,
            validate: {
                payload: linkSchema,
                failAction: async (request: Request, h: ResponseToolkit, error?: Error) => {

                    const messages = messagesFor(error as ValidationError);

                    if (isJson(request)) {
                        return h.response({ error: 'validation failed', messages }).code(400).takeover();
                    }

                    return h.view('home', {
                        ...contextFor(homePage, request),
                        formErrors: Object.values(messages),
                        formValue: valueOf(request.payload)
                    }).code(400).takeover();
                }
            }
        },
        handler: async (request: Request, h: ResponseToolkit) => {

            const mapping = await createLink(valueOf(request.payload));

            await request.server.app.urlLookup.clearCache(mapping.slug);

            if (isJson(request)) {
                return h.response({
                    adminUrl: `${baseUrl(request)}/admin/${mapping.adminHash}`
                }).code(201);
            }

            return h.redirect(`/admin/${mapping.adminHash}?created=1`).code(302);
        }
    },
    {
        method: 'GET',
        path: '/api/links',
        options: {
            auth: { strategy: 'session', mode: 'try' },
            plugins: { cookie: { redirectTo: false } }
        },
        handler: async (request: Request, h: ResponseToolkit) => {

            if (!request.auth.isAuthenticated) {
                return unauthorized(h);
            }

            const mappings = await findAll();

            return {
                links: await toLinkJson(mappings, request.server.app.analytics)
            };
        }
    },
    {
        method: 'GET',
        path: '/api/links/slug-available',
        options: { auth: false },
        handler: async (request: Request) => {

            const slug = String(request.query.slug ?? '');
            const hash = String(request.query.hash ?? '');

            if (!/^[a-zA-Z0-9_-]{1,255}$/.test(slug)) {
                return { available: false };
            }

            const mapping = await findBySlug(slug);

            return { available: mapping === null || mapping.adminHash === hash };
        }
    },
    {
        method: 'GET',
        path: '/api/links/{hash}',
        options: { auth: false },
        handler: async (request: Request, h: ResponseToolkit) => {

            const mapping = await findByAdminHash(String(request.params.hash));

            if (!mapping) {
                return h.response({ error: 'not found' }).code(404);
            }

            const [link] = await toLinkJson([mapping], request.server.app.analytics);

            return { link };
        }
    },
    {
        method: 'PUT',
        path: '/api/links/{hash}',
        options: {
            auth: false,
            validate: {
                payload: updateSchema,
                failAction: (request: Request, h: ResponseToolkit, error?: Error) =>
                    h.response({
                        error: 'validation failed',
                        messages: messagesFor(error as ValidationError)
                    }).code(400).takeover()
            }
        },
        handler: async (request: Request, h: ResponseToolkit) => {

            const mapping = await findByAdminHash(String(request.params.hash));

            if (!mapping) {
                return h.response({ error: 'not found' }).code(404);
            }

            const payload = request.payload as { from: string; to: string; email?: string | null };

            if (await slugExists(payload.from, mapping.id)) {
                return h.response({
                    error: 'validation failed',
                    messages: { from: 'That link is already taken.' }
                }).code(400);
            }

            await update(mapping.id, {
                slug: payload.from,
                url: payload.to,
                email: payload.email || null
            });

            await request.server.app.urlLookup.clearCache(mapping.slug);

            if (payload.from !== mapping.slug) {
                await request.server.app.urlLookup.clearCache(payload.from);
            }

            const updated = await findByAdminHash(mapping.adminHash);

            if (!updated) {
                return h.response({ error: 'not found' }).code(404);
            }

            const [link] = await toLinkJson([updated], request.server.app.analytics);

            return { link };
        }
    },
    {
        method: 'DELETE',
        path: '/api/links/{hash}',
        options: { auth: false },
        handler: async (request: Request, h: ResponseToolkit) => {

            const mapping = await findByAdminHash(String(request.params.hash));

            if (!mapping) {
                return h.response({ error: 'not found' }).code(404);
            }

            await request.server.app.urlLookup.clearCache(mapping.slug);
            await remove(mapping.id);

            return { deleted: true };
        }
    }
];
