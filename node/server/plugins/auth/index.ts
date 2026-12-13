import type { Server } from '@hapi/hapi';
import Cookie from '@hapi/cookie';
import type { Credentials, SessionData } from './credentials.ts';
import { passwordFingerprint, routes, throttleLogin } from './auth.routes.ts';

export default {
    name: 'auth',
    version: '1.0.0',

    async register(server: Server) {

        const secret = process.env.SESSION_SECRET;
        const adminEmail = process.env.ADMIN_EMAIL;
        const adminHash = process.env.ADMIN_PASSWORD_HASH;

        if (!secret || secret.length < 32) {
            throw new Error('SESSION_SECRET (32+ characters) is required');
        }

        if (!adminEmail || !adminEmail.includes('@')) {
            throw new Error('ADMIN_EMAIL is required');
        }

        if (!adminHash || !/^\$2[aby]\$\d{2}\$/.test(adminHash)) {
            throw new Error('ADMIN_PASSWORD_HASH must be a bcrypt hash. Generate one with: npm run password:hash -- "your-password"');
        }

        const fingerprint = passwordFingerprint(adminHash);

        await server.register(Cookie);

        server.auth.strategy('session', 'cookie', {
            cookie: {
                name: 'sid',
                password: secret,
                isSecure: process.env.NODE_ENV === 'production',
                isHttpOnly: true,
                isSameSite: 'Lax',
                path: '/',
                ttl: 24 * 60 * 60 * 1000,
                clearInvalid: true
            },
            redirectTo: '/login',
            appendNext: 'next',
            validate: (request, session) => {

                const data = session as Partial<SessionData>;

                if (!data?.email || data.v !== fingerprint) {
                    return { isValid: false };
                }

                if (data.email.toLowerCase() !== adminEmail.toLowerCase()) {
                    return { isValid: false };
                }

                return {
                    isValid: true,
                    credentials: { email: data.email } as Credentials
                };
            }
        });

        // Populate request.auth on every route, but only require it where asked.
        server.auth.default({ strategy: 'session', mode: 'try' });

        server.ext('onPreHandler', throttleLogin);
        server.route(routes);
    }
};
