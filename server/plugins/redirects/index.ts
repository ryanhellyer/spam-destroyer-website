import type { Server } from '@hapi/hapi';
import { routes } from './redirects.routes.ts';

export default {
    name: 'redirects',
    version: '1.0.0',

    register(server: Server) {

        server.route(routes);
    }
};
