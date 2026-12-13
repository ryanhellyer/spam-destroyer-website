import type { Request, ResponseToolkit, Server, ServerRoute } from '@hapi/hapi';

export default {
    name: 'admin',
    version: '1.0.0',

    register(server: Server) {

        const shell = (request: Request, h: ResponseToolkit) => h.view('admin-shell', {
            adminAssets: server.app.adminAssets?.[0] ?? null
        }, { layout: false });

        // Real routes. Vue Router resolves the rest inside the shell.
        const routes: ServerRoute[] = [
            {
                method: 'GET',
                path: '/admin',
                handler: (request: Request, h: ResponseToolkit) => h.redirect('/admin/').code(301)
            },
            {
                method: 'GET',
                path: '/admin/',
                options: { auth: 'session' },
                handler: shell
            },
            {
                // Magic link: the hash is the capability, so no session needed.
                method: 'GET',
                path: '/admin/{hash}',
                handler: shell
            }
        ];

        server.route(routes);
    }
};
