import * as Boom from '@hapi/boom';
import type { Request, ResponseToolkit, ServerRoute } from '@hapi/hapi';

// JSON-encode for the inline script and escape "<" so a URL can never close the
// script tag. The Blade view used Laravel's @js() for the same reason.
const scriptJson = (value: string): string =>
    JSON.stringify(value).replace(/</g, '\\u003C');

export const routes: ServerRoute[] = [
    {
        method: 'GET',
        path: '/check/{slug}',
        handler: async (request: Request, h: ResponseToolkit) => {

            const slug = String(request.params.slug);

            if (!(await request.server.app.urlLookup.slugExists(slug))) {
                throw Boom.notFound();
            }

            // Count the click before the redirect: the response is 302, so the
            // 200-only middleware never sees it.
            await request.server.app.analytics.trackHit(`/check/${slug}`);

            return h.redirect(`/checking/${slug}`).code(302);
        }
    },
    {
        method: 'GET',
        path: '/checking/{slug}',
        handler: async (request: Request, h: ResponseToolkit) => {

            const url = await request.server.app.urlLookup.getUrl(String(request.params.slug));

            if (!url) {
                throw Boom.notFound();
            }

            return h.view('redirect', {
                redirectUrl: url,
                redirectUrlJson: scriptJson(url)
            }, { layout: false });
        }
    }
];
