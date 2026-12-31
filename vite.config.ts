import { defineConfig, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { routes } from './server/routes.ts';

const mount = (app: Connect.Server) => { for (const [path, handle] of Object.entries(routes)) app.use(path, handle); };
const scanner: Plugin = {
  name: 'scan-api',
  configureServer(server) { mount(server.middlewares); },
  configurePreviewServer(server) { mount(server.middlewares); },
};
export default defineConfig({ plugins: [react(), scanner] });
