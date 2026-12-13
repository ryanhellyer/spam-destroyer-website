import type { Request } from '@hapi/hapi';

// Canonical origin for absolute links. Production pins APP_URL; dev falls back
// to the request origin so localhost and proxy hostnames both work.
export const baseUrl = (request: Request): string =>
    (process.env.APP_URL ?? request.url.origin).replace(/\/+$/, '');
