export interface AssetEntry {
    script: string | null;
    styles: string[];
}

export interface PageContext {
    year: number;
    assets: AssetEntry;
    [key: string]: unknown;
}

export type { Server, Request, ResponseToolkit, ServerRoute } from '@hapi/hapi';
