import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import { isPageRequest, isPageRoute, pagePathname } from '../../packages/contracts/src/routes';
import { withSitePreview } from '../server/src/site-preview';

const browserContracts = ['client', 'defaults', 'version', 'schedule', 'status', 'routes'];

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'duckling-link-preview',
      apply: 'serve',
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          const url = req.url ?? '/';
          if (req.method !== 'GET' || !isPageRequest(url, req.headers.accept)) return next();
          try {
            if (pagePathname(url) === '/setup') {
              try {
                const proxy = server.config.server.proxy?.['/api'];
                const target = typeof proxy === 'string' ? proxy : proxy?.target;
                const response = await fetch(
                  new URL('/api/v1/info', String(target ?? 'http://127.0.0.1:3000')),
                  {
                    signal: AbortSignal.timeout(300),
                  },
                );
                if (response.ok && (await response.json()).setupRequired === false) {
                  res.writeHead(302, { Location: '/login', 'Cache-Control': 'no-store' });
                  res.end();
                  return;
                }
              } catch {
                /* The client can retry if the backend is still starting. */
              }
            }
            if (isPageRoute(url)) return next();
            const html = await readFile(new URL('./index.html', import.meta.url), 'utf8');
            const page = await server.transformIndexHtml(url, html);
            res.writeHead(404, {
              'Content-Type': 'text/html; charset=utf-8',
              'Cache-Control': 'no-store',
            });
            res.end(page);
          } catch (error) {
            next(error);
          }
        });
      },
      transformIndexHtml: {
        order: 'pre',
        async handler(html) {
          try {
            const response = await fetch('http://127.0.0.1:3000/api/v1/info', {
              signal: AbortSignal.timeout(300),
            });
            if (response.ok) return withSitePreview(html, (await response.json()).settings);
          } catch {
            // Vite can start before the backend; leave its loading page usable.
          }
          return html;
        },
      },
    },
  ],
  resolve: {
    alias: browserContracts.map((name) => ({
      find: `@duckling/contracts/${name}`,
      replacement: fileURLToPath(
        new URL(`../../packages/contracts/src/${name}.ts`, import.meta.url),
      ),
    })),
  },
  optimizeDeps: {
    // Browser imports are explicit; skip the monorepo crawl on the first page load.
    noDiscovery: true,
    holdUntilCrawlEnd: false,
    include: [
      'react',
      'react/jsx-runtime',
      'react/jsx-dev-runtime',
      'react-dom/client',
      'react-router-dom',
      'lucide-react',
      'react-easy-crop',
      '@dnd-kit/core',
      '@dnd-kit/sortable',
      '@dnd-kit/utilities',
    ],
    // Workspace code must track source edits instead of retaining an old prebundle.
    exclude: browserContracts.map((name) => `@duckling/contracts/${name}`),
    entries: ['src/startup.ts', 'src/main.tsx'],
  },
  server: {
    warmup: { clientFiles: ['./src/main.tsx', './src/shop.tsx'] },
    proxy: {
      '/license.txt': 'http://127.0.0.1:3000',
      '/notice.txt': 'http://127.0.0.1:3000',
      '/health': 'http://127.0.0.1:3000',
      '/api': { target: 'http://127.0.0.1:3000', ws: true },
      '/media': 'http://127.0.0.1:3000',
      '/operations': 'http://127.0.0.1:3000',
      '/source.zip': 'http://127.0.0.1:3000',
    },
  },
});
