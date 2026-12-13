import type { Request, ResponseToolkit, ServerRoute } from '@hapi/hapi';
import { contextFor, notFoundPage, pages } from './pages.data.ts';
import type { PageDefinition } from './pages.data.ts';

const render = (page: PageDefinition) => (request: Request, h: ResponseToolkit) =>
    h.view(page.view, contextFor(page, request));

const renderFragment = (page: PageDefinition) => (request: Request, h: ResponseToolkit) =>
    h.view(page.view, contextFor(page, request), { layout: false });

// Canonical pages and their htmx fragment twins. A fragment is the same view
// with the layout stripped: it includes the page header and <main>, not <html>.
const fragmentPath = (path: string): string => (path === '/' ? '/fragment/' : `/fragment${path}`);

export const routes: ServerRoute[] = [
    ...pages.flatMap((page) => [
        {
            method: 'GET' as const,
            path: page.path,
            handler: render(page)
        },
        {
            method: 'GET' as const,
            path: fragmentPath(page.path),
            handler: renderFragment(page)
        }
    ]),
    // Unknown fragment URL: return a 404 fragment for htmx to swap in place.
    {
        method: 'GET',
        path: '/fragment/{path*}',
        handler: (request: Request, h: ResponseToolkit) =>
            h.view(notFoundPage.view, contextFor(notFoundPage, request), { layout: false }).code(404)
    },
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
