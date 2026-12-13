import { createRouter, createWebHistory } from 'vue-router';
import { useSessionStore } from './stores/session.ts';
import DashboardView from './views/DashboardView.vue';
import EditView from './views/EditView.vue';
import NotFoundView from './views/NotFoundView.vue';

export const router = createRouter({
    history: createWebHistory('/admin/'),
    routes: [
        { path: '/', name: 'dashboard', component: DashboardView, meta: { requiresAuth: true } },
        { path: '/:hash', name: 'edit', component: EditView },
        { path: '/:pathMatch(.*)*', name: 'not-found', component: NotFoundView }
    ]
});

router.beforeEach(async (to) => {

    const session = useSessionStore();

    if (!session.loaded) {
        try {
            await session.load();
        } catch {
            session.clear();
        }
    }

    if (to.meta.requiresAuth && !session.isAuthenticated) {
        // The router base is /admin/, so fullPath is relative to it.
        const next = `/admin${to.fullPath === '/' ? '/' : to.fullPath}`;
        window.location.assign(`/login?next=${encodeURIComponent(next)}`);

        return false;
    }

    return true;
});
