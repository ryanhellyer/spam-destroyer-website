import type { Server } from '@hapi/hapi';
import { routes } from './pages.routes.ts';

export default {
    name: 'pages',
    version: '1.0.0',

    register(server: Server) {

        server.route(routes);
    }
};
