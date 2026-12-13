import { defineStore } from 'pinia';
import { ref } from 'vue';
import { ApiError, getJson, sendJson } from '../../shared/api.ts';
import type { Link } from '../../shared/types.ts';

export const useLinksStore = defineStore('links', () => {

    const links = ref<Link[]>([]);
    const loading = ref(false);
    const error = ref<string | null>(null);
    const loaded = ref(false);

    async function load(): Promise<void> {

        loading.value = true;
        error.value = null;

        try {
            const body = await getJson<{ links: Link[] }>('/api/links');
            links.value = body.links;
            loaded.value = true;
        } catch (cause) {
            if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) {
                error.value = 'Your session has expired. Log in again.';
            } else {
                error.value = 'Could not load links.';
            }
        } finally {
            loading.value = false;
        }
    }

    async function get(hash: string): Promise<Link> {

        const body = await getJson<{ link: Link }>(`/api/links/${encodeURIComponent(hash)}`);

        return body.link;
    }

    async function save(hash: string, values: { from: string; to: string; email: string }): Promise<Link> {

        const body = await sendJson<{ link: Link }>('PUT', `/api/links/${encodeURIComponent(hash)}`, values);
        const index = links.value.findIndex((link) => link.adminHash === hash);

        if (index !== -1) {
            links.value[index] = body.link;
        }

        return body.link;
    }

    async function remove(hash: string): Promise<void> {

        await sendJson<{ deleted: boolean }>('DELETE', `/api/links/${encodeURIComponent(hash)}`);
        links.value = links.value.filter((link) => link.adminHash !== hash);
    }

    async function slugAvailable(slug: string, hash: string): Promise<{ available: boolean }> {

        return getJson(`/api/links/slug-available?slug=${encodeURIComponent(slug)}&hash=${encodeURIComponent(hash)}`);
    }

    return { links, loading, error, loaded, load, get, save, remove, slugAvailable };
});
