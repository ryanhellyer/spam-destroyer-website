import Crypto from 'node:crypto';
import type { Request, ResponseToolkit, ServerRoute } from '@hapi/hapi';
import { contextFor, loginPage } from '../pages/pages.data.ts';
import { verifyPassword } from './passwords.ts';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LOGIN_THROTTLE_LIMIT = 10;
const LOGIN_THROTTLE_WINDOW = 60;

// Only local paths are valid `next` values. Guards against open redirects and
// loops back to the login/logout endpoints.
export const safeNext = (value: unknown): string => {

    if (typeof value !== 'string') {
        return '/admin/';
    }

    const next = value.trim();

    if (!next.startsWith('/') || next.startsWith('//') || next.includes('\\')) {
        return '/admin/';
    }

    if (next === '/login' || next.startsWith('/login?') || next === '/logout') {
        return '/admin/';
    }

    return next;
};

const safeEqual = (actual: unknown, expected: string): boolean => {

    const left = Buffer.from(String(actual));
    const right = Buffer.from(expected);

    if (left.length !== right.length) {
        return false;
    }

    return Crypto.timingSafeEqual(left, right);
};

const clientIp = (request: Request): string => {

    const forwarded = request.headers['x-forwarded-for'];

    return (typeof forwarded === 'string' ? forwarded.split(',')[0]?.trim() : '') || request.info.remoteAddress;
};

const renderLogin = (
    request: Request,
    h: ResponseToolkit,
    data: Record<string, unknown>,
    status = 200
) => h.view('login', {
    ...contextFor(loginPage, request),
    ...data
}).code(status);

// Same Redis counter as the create form. Fails open so Redis cannot lock the
// admin out.
export const throttleLogin = async (request: Request, h: ResponseToolkit) => {

    if (request.method !== 'post' || request.path !== '/login') {
        return h.continue;
    }

    let count: number;

    try {
        count = await request.server.app.cache.increment(`throttle:login:${clientIp(request)}`, LOGIN_THROTTLE_WINDOW);
    } catch (error) {
        request.server.log(['throttle', 'error'], `Login rate limit check failed: ${String(error)}`);

        return h.continue;
    }

    if (count <= LOGIN_THROTTLE_LIMIT) {
        return h.continue;
    }

    const payload = (request.payload ?? {}) as Record<string, unknown>;

    return renderLogin(request, h, {
        next: safeNext(payload.next),
        email: String(payload.email ?? '').trim(),
        error: 'Too many login attempts. Please wait a minute and try again.'
    }, 429).takeover();
};

export const routes: ServerRoute[] = [
    {
        method: 'GET',
        path: '/login',
        handler: (request: Request, h: ResponseToolkit) => {

            const next = safeNext(request.query.next);

            if (request.auth.isAuthenticated) {
                return h.redirect(next);
            }

            return renderLogin(request, h, { next, email: '' });
        }
    },
    {
        method: 'GET',
        path: '/fragment/login',
        handler: (request: Request, h: ResponseToolkit) => h.view('login', {
            ...contextFor(loginPage, request),
            next: safeNext(request.query.next),
            email: ''
        }, { layout: false })
    },
    {
        method: 'POST',
        path: '/login',
        handler: async (request: Request, h: ResponseToolkit) => {

            const payload = (request.payload ?? {}) as Record<string, unknown>;
            const email = String(payload.email ?? '').trim();
            const password = String(payload.password ?? '');
            const next = safeNext(payload.next);

            if (!emailPattern.test(email) || password.length === 0) {
                return renderLogin(request, h, {
                    next,
                    email,
                    error: 'Enter a valid email address and password.'
                }, 400);
            }

            const adminEmail = process.env.ADMIN_EMAIL ?? '';
            const adminHash = process.env.ADMIN_PASSWORD_HASH ?? '';
            const emailMatches = safeEqual(email.toLowerCase(), adminEmail.toLowerCase());
            const passwordMatches = await verifyPassword(password, adminHash);

            if (!emailMatches || !passwordMatches) {
                return renderLogin(request, h, {
                    next,
                    email,
                    error: 'Invalid email or password.'
                }, 401);
            }

            request.cookieAuth.set({
                email: adminEmail,
                v: passwordFingerprint(adminHash)
            });

            return h.redirect(next);
        }
    },
    {
        method: 'POST',
        path: '/logout',
        handler: (request: Request, h: ResponseToolkit) => {

            request.cookieAuth.clear();

            // Fetch clients get a JSON 200; forms get a redirect.
            if (String(request.headers.accept ?? '').includes('application/json')) {
                return h.response({ ok: true });
            }

            return h.redirect('/login');
        }
    }
];

// Short fingerprint of the current hash, used only to invalidate sessions when
// the password changes. Not a secret and not reversible.
export const passwordFingerprint = (passwordHash: string): string =>
    Crypto.createHash('sha256').update(passwordHash).digest('hex').slice(0, 16);
