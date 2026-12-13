import HtmxApi from 'htmx.org';
import { createApp, type App, type Component } from 'vue';
import ProtectLinkForm from './islands/ProtectLinkForm.vue';

// Public-page islands. Each one mounts on a [data-island] element that already
// contains server-rendered fallback markup. htmx swaps #content between pages,
// so islands are mounted on load and unmounted before every swap.
const components: Record<string, Component> = {
    'protect-link': ProtectLinkForm
};

const mounted = new WeakMap<Element, App>();

interface IslandElement extends HTMLElement {
    dataset: DOMStringMap & { island?: string; step?: string };
}

function mountIsland(element: IslandElement): void {

    if (mounted.has(element)) {
        return;
    }

    const component = element.dataset.island ? components[element.dataset.island] : undefined;

    if (!component) {
        return;
    }

    const props: Record<string, unknown> = {};

    if (element.dataset.step) {
        props.step = Number(element.dataset.step);
    }

    const app = createApp(component, props);

    app.mount(element);
    mounted.set(element, app);
}

function unmountIsland(element: Element): void {

    const app = mounted.get(element);

    if (!app) {
        return;
    }

    app.unmount();
    mounted.delete(element);
}

export function mountIslands(root: ParentNode = document): void {

    if (root instanceof Element && root.matches('[data-island]')) {
        mountIsland(root as IslandElement);
    }

    for (const element of root.querySelectorAll('[data-island]')) {
        mountIsland(element as IslandElement);
    }
}

export function unmountIslands(root: ParentNode = document): void {

    if (root instanceof Element && root.matches('[data-island]')) {
        unmountIsland(root);
    }

    for (const element of root.querySelectorAll('[data-island]')) {
        unmountIsland(element);
    }
}

interface HtmxEvent extends CustomEvent {
    detail: {
        target?: Element;
        elt?: Element;
        path?: string;
        historyElt?: Element;
        xhr?: XMLHttpRequest;
        shouldSwap?: boolean;
        isError?: boolean;
    };
}

// htmx's ESM build exports its API but does not attach it to window. Keep a
// reference for process(), and expose it for debugging and browser tests.
interface Htmx {
    process(target: Element): void;
}

const htmx = HtmxApi as unknown as Htmx;

(window as unknown as { htmx: Htmx }).htmx = htmx;

// Fragment pages carry their head metadata and body class so a swap updates the
// document, not just the content. A full page load is a no-op.
function syncMeta(): void {

    const meta = document.querySelector<HTMLElement>('#page-meta');

    if (!meta) {
        return;
    }

    const { title, description, canonical, ogTitle, ogDescription, robots, bodyClass } = meta.dataset;

    if (title) {
        document.title = title;
    }

    if (bodyClass) {
        document.body.className = bodyClass;
    }

    const canonicalLink = document.querySelector('link[rel="canonical"]');

    if (canonicalLink && canonical) {
        canonicalLink.setAttribute('href', canonical);
    }

    setMeta('name', 'description', description);
    setMeta('property', 'og:title', ogTitle);
    setMeta('property', 'og:description', ogDescription);

    const robotsMeta = document.querySelector('meta[name="robots"]');

    if (robots) {
        if (robotsMeta) {
            robotsMeta.setAttribute('content', robots);
        } else {
            setMeta('name', 'robots', robots);
        }
    } else {
        robotsMeta?.remove();
    }
}

function setMeta(attribute: 'name' | 'property', key: string, value?: string): void {

    if (!value) {
        return;
    }

    let element = document.querySelector(`meta[${attribute}="${key}"]`);

    if (!element) {
        element = document.createElement('meta');
        element.setAttribute(attribute, key);
        document.head.appendChild(element);
    }

    element.setAttribute('content', value);
}

function syncNav(): void {

    const path = window.location.pathname;

    for (const link of document.querySelectorAll<HTMLAnchorElement>('footer a[href^="/"]')) {
        if (link.getAttribute('href') === path) {
            link.setAttribute('aria-current', 'page');
        } else {
            link.removeAttribute('aria-current');
        }
    }
}

document.body.addEventListener('htmx:beforeSwap', (event) => {

    const detail = (event as HtmxEvent).detail;

    if (detail.target) {
        unmountIslands(detail.target);
    }

    // htmx ignores non-2xx responses by default. Fragment 404s and validation
    // 400s are still valid HTML, so let them swap.
    if (detail.xhr && [400, 404].includes(detail.xhr.status)) {
        detail.shouldSwap = true;
        detail.isError = false;
    }
});

document.body.addEventListener('htmx:afterSwap', () => {
    syncMeta();
    syncNav();
});

document.body.addEventListener('htmx:load', (event) => {

    const detail = (event as HtmxEvent).detail;

    mountIslands(detail.elt ?? document);
});

// A history cache miss would normally fetch the canonical URL, which returns a
// full document. Fetch the fragment endpoint instead.
document.body.addEventListener('htmx:historyCacheMiss', async (event) => {

    const htmxEvent = event as HtmxEvent;

    htmxEvent.preventDefault();

    const path = htmxEvent.detail.path ?? window.location.pathname;
    const target = htmxEvent.detail.historyElt ?? document.querySelector('#content');

    if (!target) {
        window.location.assign(path);
        return;
    }

    try {
        const response = await fetch(`/fragment${path}`, {
            headers: { 'HX-Request': 'true' }
        });

        if (response.status >= 500) {
            throw new Error(`Fragment request failed: ${response.status}`);
        }

        const html = await response.text();

        unmountIslands(target);
        target.innerHTML = html;
        htmx.process(target);
        mountIslands(target);
        syncMeta();
        syncNav();
    } catch {
        window.location.assign(path);
    }
});

mountIslands();
syncMeta();
syncNav();
