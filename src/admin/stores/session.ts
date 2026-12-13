import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { ApiError, getJson } from '../../shared/api.ts';
import type { SessionUser } from '../../shared/types.ts';

// Client-side cache of the server session. The sid cookie is HttpOnly, so
// /api/me is the source of truth and refills this on load.
export const useSessionStore = defineStore('session', () => {

    const user = ref<SessionUser | null>(null);
    const loaded = ref(false);

    const isAuthenticated = computed(() => user.value !== null);

    async function load(): Promise<SessionUser | null> {

        try {
            const body = await getJson<{ user: SessionUser }>('/api/me');
            user.value = body.user;
        } catch (error) {
            if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
                // Not signed in. Expected on the way to the login page.
                user.value = null;
            } else {
                throw error;
            }
        } finally {
            loaded.value = true;
        }

        return user.value;
    }

    function clear(): void {
        user.value = null;
        loaded.value = true;
    }

    return { user, loaded, isAuthenticated, load, clear };
});
