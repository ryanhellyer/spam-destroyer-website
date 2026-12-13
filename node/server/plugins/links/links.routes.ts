import * as Boom from '@hapi/boom';
import type { Request, ResponseToolkit, ServerRoute } from '@hapi/hapi';
import type { ValidationError } from 'joi';
import { baseUrl } from '../../url.ts';
import { contextFor, homePage } from '../pages/pages.data.ts';
import type { PageDefinition } from '../pages/pages.data.ts';
import { findByAdminHash } from './links.repository.ts';
import { linkSchema } from './links.schema.ts';
import { createLink } from './links.service.ts';

const THROTTLE_LIMIT = 10;
const THROTTLE_WINDOW = 60;

const adminPage: PageDefinition = {
    path: '/admin/:hash',
    view: 'admin-link',
    bodyClass: 'admin',
    pageTitle: 'Admin page',
    pageTagline: 'Manage your spam-protected link',
    documentTitle: 'Admin page - Spam Destroyer',
    robots: 'noindex',
    headerForm: false,
    headerButton: {
        href: '/',
        label: 'Back to Home Page',
        hxGet: '/fragment/',
        hxPush: '/'
    }
};

const isJson = (request: Request): boolean =>
    String(request.headers.accept ?? '').includes('application/json')
    || String(request.headers['content-type'] ?? '').includes('application/json');

const valueOf = (payload: unknown): string => {

    const values = payload as { to?: unknown } | null;

    return String(values?.to ?? '');
};

const messagesFor = (error: ValidationError): Record<string, string> =>
    Object.fromEntries(error.details.map((detail) => [String(detail.path[0] ?? 'to'), detail.message]));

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
        // Temporary server-rendered magic-link page. The admin SPA replaces this
        // in the next chunk; until then the create flow must land somewhere real.
        method: 'GET',
        path: '/admin/{hash}',
        handler: async (request: Request, h: ResponseToolkit) => {

            const mapping = await findByAdminHash(String(request.params.hash));

            if (!mapping) {
                throw Boom.notFound();
            }

            const liveHits = await request.server.app.analytics.getHitCount(`/check/${mapping.slug}`);

            return h.view('admin-link', {
                ...contextFor(adminPage, request),
                mapping,
                adminUrl: `${baseUrl(request)}/admin/${mapping.adminHash}`,
                totalHits: (mapping.hitCount ?? 0) + liveHits,
                created: request.query.created === '1'
            });
        }
    }
];
