import type { Request } from '@hapi/hapi';
import { baseUrl } from '../../url.ts';

export interface PageDefinition {
    path: string;
    view: string;
    bodyClass: string;
    pageTitle: string;
    pageTagline?: string;
    documentTitle?: string;
    description?: string;
    robots?: string;
    ogTitle?: string;
    ogDescription?: string;
    canonicalPath?: string;
    avatarSrc?: string;
    avatarAlt?: string;
    headerForm?: boolean;
    headerButton?: { href: string; label: string; hxGet?: string; hxPush?: string };
    stats?: Array<{ num: string; label: string }>;
}

const DEFAULT_TITLE = 'Spam Destruction - Spam Destroyer';
const DEFAULT_DESCRIPTION = 'Easily block spam from Discord, Telegram and other invite links';
const DEFAULT_TAGLINE = 'Block invite link spam from Discord, Telegram and others. One click, zero spam.';
const DEFAULT_AVATAR = '/images/spam-attack-900x900.avif';
const DEFAULT_AVATAR_ALT = 'Robot being attacked by human';

const locale = (process.env.APP_LOCALE ?? 'en').replace('_', '-');


const structuredData = (base: string): string => JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
        {
            '@type': 'WebPage',
            '@id': base,
            url: base,
            name: DEFAULT_TITLE,
            description: 'Easily block spam from Discord, Telegram and other invite links. Powered by the Spam Destroyer for WordPress.',
            datePublished: '2025-01-01T00:00:00+00:00',
            dateModified: '2025-01-01T00:00:00+00:00',
            author: { '@id': `${base}#author` },
            isPartOf: { '@id': `${base}#website` },
            inLanguage: locale
        },
        {
            '@type': 'WebSite',
            '@id': `${base}#website`,
            url: base,
            name: 'Spam Destroyer',
            description: 'Easily block spam from Discord, Telegram and other invite links.',
            inLanguage: locale
        }
    ]
}, null, 4);

export const contextFor = (page: PageDefinition, request: Request): Record<string, unknown> => {

    const base = baseUrl(request);
    const documentTitle = page.documentTitle ?? DEFAULT_TITLE;
    const description = page.description ?? DEFAULT_DESCRIPTION;

    return {
        year: new Date().getFullYear(),
        locale,
        host: new URL(base).host,
        baseUrl: base,
        assets: request.server.app.assets,
        bodyClass: page.bodyClass,
        pageTitle: page.pageTitle,
        pageTagline: page.pageTagline ?? DEFAULT_TAGLINE,
        documentTitle,
        description,
        robots: page.robots,
        ogTitle: page.ogTitle ?? documentTitle,
        ogDescription: page.ogDescription ?? description,
        canonical: page.canonicalPath ? base + page.canonicalPath : base,
        avatarSrc: page.avatarSrc ?? DEFAULT_AVATAR,
        avatarAlt: page.avatarAlt ?? DEFAULT_AVATAR_ALT,
        headerForm: page.headerForm ?? true,
        headerButton: page.headerButton,
        stats: page.stats,
        structuredData: structuredData(base)
    };
};

export const pages: PageDefinition[] = [
    {
        path: '/',
        view: 'home',
        bodyClass: 'home',
        pageTitle: 'Spam <span>Destroyer</span>',
        stats: [
            { num: '10K+', label: 'Bots Defeated' },
            { num: '100%', label: 'Spam Block Rate' },
            { num: '5★', label: 'User Rating' }
        ]
    },
    {
        path: '/privacy-policy/',
        view: 'privacy-policy',
        bodyClass: 'privacy-policy',
        pageTitle: 'Privacy Policy',
        pageTagline: 'How we protect and handle your personal data',
        documentTitle: 'Privacy Policy - Spam Destroyer',
        description: 'Learn how Spam Destroyer protects and handles your personal data. Our privacy policy covers data collection, cookies, analytics, and your rights.',
        robots: 'noindex',
        ogTitle: 'Privacy Policy - Spam Destroyer',
        ogDescription: 'Learn how Spam Destroyer protects and handles your personal data. Our privacy policy covers data collection, cookies, analytics, and your rights.',
        canonicalPath: '/privacy-policy/',
        headerForm: false,
        headerButton: { href: '/', label: 'Back to Home', hxGet: '/fragment/', hxPush: '/' }
    },
    {
        path: '/legal-notice/',
        view: 'legal-notice',
        bodyClass: 'legal-notice',
        pageTitle: 'Legal Notice',
        pageTagline: 'Unimportant mumbo jumbo for legal purposes',
        documentTitle: 'Legal Notice - Spam Destroyer',
        description: 'Legal notice and contact information for Spam Destroyer. Find operator details, contact information, and legal information.',
        robots: 'noindex',
        ogTitle: 'Legal Notice - Spam Destroyer',
        ogDescription: 'Legal notice and contact information for Spam Destroyer. Find operator details, contact information, and legal information.',
        canonicalPath: '/legal-notice/',
        headerForm: false,
        headerButton: { href: '/', label: 'Back to Home', hxGet: '/fragment/', hxPush: '/' }
    }
];

// Served by the auth plugin; kept here so the login view gets the same layout
// metadata as every other public page.
export const loginPage: PageDefinition = {
    path: '/login',
    view: 'login',
    bodyClass: 'login',
    pageTitle: 'Admin Login',
    pageTagline: 'Sign in to manage redirects',
    documentTitle: 'Admin Login - Spam Destroyer',
    robots: 'noindex',
    headerForm: false
};

export const notFoundPage: PageDefinition = {
    path: '/404',
    view: '404',
    bodyClass: 'error',
    pageTitle: '404 - Page Not Found',
    pageTagline: 'The page you are looking for could not be found',
    robots: 'noindex',
    avatarSrc: '/images/404-man.avif',
    avatarAlt: '404 error',
    headerForm: false,
    headerButton: { href: '/', label: 'Back to Home Page', hxGet: '/fragment/', hxPush: '/' }
};

export const homePage = pages.find((page) => page.path === '/') as PageDefinition;
