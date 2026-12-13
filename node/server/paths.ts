const files = ['/style.css', '/robots.txt', '/favicon.ico'];

const prefixes = ['/assets/', '/admin/assets/', '/images/', '/fonts/'];

// Static requests are served by nginx in production, so they must not be
// treated as pages: no HTML 404, no analytics.
export const isAssetPath = (path: string): boolean =>
    files.includes(path) || prefixes.some((prefix) => path.startsWith(prefix));
