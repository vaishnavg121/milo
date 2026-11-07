import { test as base } from '@playwright/test';
import { resolveConfig } from 'electron-vite';
import { createServer } from 'vite';
// One dev renderer per worker matches pnpm dev. Electron apps/data remain isolated per test.
export const test = base.extend<{}, { devUrl: string }>({
  devUrl: [
    async ({}, use) => {
      const resolved = await resolveConfig({ logLevel: 'warn' }, 'serve', 'development');
      const config = resolved.config!.renderer!;
      config.server = { ...config.server, host: 'localhost', port: 0 };
      const server = await createServer(config);
      await server.listen();
      try {
        await use(server.resolvedUrls!.local[0]);
      } finally {
        server.ws.close();
        if (server.httpServer && 'closeAllConnections' in server.httpServer)
          server.httpServer.closeAllConnections();
        await server.close();
      }
    },
    { scope: 'worker' },
  ],
});
