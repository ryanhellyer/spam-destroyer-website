import type { Request, ResponseToolkit, ServerRoute } from '@hapi/hapi';
import { contextFor, notFoundPage, pages } from './pages.data.ts';
import type { PageDefinition } from './pages.data.ts';

const render = (page: PageDefinition) => (request: Request, h: ResponseToolkit) =>
    h.view(page.view, contextFor(page, request));

export const routes: ServerRoute[] = [
    ...pages.map((page) => ({
        method: 'GET' as const,
        path: page.path,
        handler: render(page)
    })),
    // Hapi is literal about trailing slashes; the site's canonical legal URLs
    // have one, so the bare form redirects permanently.
    {
        method: 'GET',
        path: '/privacy-policy',
        handler: (request: Request, h: ResponseToolkit) => h.redirect('/privacy-policy/').code(301)
    },
    {
        method: 'GET',
        path: '/legal-notice',
        handler: (request: Request, h: ResponseToolkit) => h.redirect('/legal-notice/').code(301)
    },
    {
        method: 'GET',
        path: '/up',
        handler: () => ({ ok: true })
    }
];

export const renderNotFound = (request: Request, h: ResponseToolkit) =>
    h.view(notFoundPage.view, contextFor(notFoundPage, request)).code(404);
