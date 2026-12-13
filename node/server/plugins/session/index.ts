import type { Request, ResponseToolkit, Server } from '@hapi/hapi';
import type { Credentials } from '../auth/credentials.ts';

export default {
    name: 'session',
    version: '1.0.0',

    register(server: Server) {

        server.route({
            method: 'GET',
            path: '/api/me',
            options: {
                auth: { strategy: 'session', mode: 'try' },
                plugins: { cookie: { redirectTo: false } }
            },
            handler: (request: Request, h: ResponseToolkit) => {

                if (!request.auth.isAuthenticated) {
                    return h.response({ error: 'unauthorized' }).code(401);
                }

                const user = request.auth.credentials as unknown as Credentials;

                return {
                    user: {
                        email: user.email
                    }
                };
            }
        });
    }
};
