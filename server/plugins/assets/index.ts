import Fs from 'node:fs';
import Path from 'node:path';
import type { Server } from '@hapi/hapi';
import type { AssetEntry } from '../../types.ts';

const ENTRY = 'src/public.ts';
const ADMIN_ENTRY = 'admin/index.html';

interface ManifestRecord {
    file: string;
    name: string;
    src?: string;
    isEntry?: boolean;
    css?: string[];
    imports?: string[];
}

export interface AssetsPluginOptions {
    rootDir: string;
}

// Reads Vite's build manifest, exposes both entries' hashed files, and serves
// the build output plus the copied public assets. Nginx short-circuits these in
// production; the routes keep `npm run dev` working without it.
export default {
    name: 'assets',
    version: '1.0.0',

    register(server: Server, options: AssetsPluginOptions) {

        const manifestPath = Path.join(options.rootDir, 'dist', '.vite', 'manifest.json');

        let manifest: Record<string, ManifestRecord> = {};

        if (Fs.existsSync(manifestPath)) {
            manifest = JSON.parse(Fs.readFileSync(manifestPath, 'utf8')) as Record<string, ManifestRecord>;
        } else {
            console.warn(`[assets] Vite manifest not found at ${manifestPath}. Run "npm run build".`);
        }

        const entry = manifest[ENTRY];

        const assets: AssetEntry = {
            script: entry ? `/${entry.file}` : null,
            styles: (entry?.css ?? []).map((file) => `/${file}`)
        };

        const adminEntry = manifest[ADMIN_ENTRY];

        const adminAssets: AssetEntry[] = adminEntry
            ? [{
                script: `/admin/${adminEntry.file}`,
                styles: (adminEntry.css ?? []).map((file) => `/admin/${file}`)
            }]
            : [];

        server.app.assets = assets;
        server.app.adminAssets = adminAssets;

        server.route({
            method: 'GET',
            path: '/assets/{param*}',
            handler: {
                directory: {
                    path: 'dist/assets',
                    index: false
                }
            }
        });

        server.route({
            method: 'GET',
            path: '/admin/assets/{param*}',
            handler: {
                directory: {
                    path: 'dist/assets',
                    index: false
                }
            }
        });

        server.route({
            method: 'GET',
            path: '/{param*}',
            handler: {
                directory: {
                    path: 'public',
                    index: false,
                    listing: false
                }
            }
        });
    }
};
