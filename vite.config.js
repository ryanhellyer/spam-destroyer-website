import { fileURLToPath, URL } from 'node:url';
import { copyFileSync, cpSync, rmSync } from 'node:fs';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

/** @param {string} path */
const resolve = (path) => fileURLToPath(new URL(path, import.meta.url));

// Public pages link /style.css directly, so the stylesheet, images and fonts are
// copied to public/ instead of being emitted as hashed Vite assets.
const copyAssets = () => ({
    name: 'copy-assets',
    closeBundle() {
        copyFileSync(resolve('./resources/css/style.css'), resolve('./public/style.css'));

        rmSync(resolve('./public/images'), { recursive: true, force: true });
        cpSync(resolve('./resources/images'), resolve('./public/images'), { recursive: true });

        rmSync(resolve('./public/fonts'), { recursive: true, force: true });
        cpSync(resolve('./resources/fonts'), resolve('./public/fonts'), { recursive: true });
    }
});

// Two browser entries are added as the port progresses: src/public.ts builds
// now, admin/index.html joins it when the SPA lands.
export default defineConfig({
    plugins: [vue(), copyAssets()],
    base: '/admin/',
    build: {
        manifest: true,
        emptyOutDir: true,
        rollupOptions: {
            input: {
                public: resolve('./src/public.ts'),
                admin: resolve('./admin/index.html')
            }
        }
    }
});
