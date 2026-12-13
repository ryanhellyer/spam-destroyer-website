import { createApp, type App, type Component } from 'vue';

// Public-page islands. Each one mounts on a [data-island] element that already
// contains server-rendered fallback markup. The registry grows as islands are
// ported; nothing here runs on pages without an island.
const components: Record<string, Component> = {};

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

export function mountIslands(root: ParentNode = document): void {

    if (root instanceof Element && root.matches('[data-island]')) {
        mountIsland(root as IslandElement);
    }

    for (const element of root.querySelectorAll('[data-island]')) {
        mountIsland(element as IslandElement);
    }
}

mountIslands();
