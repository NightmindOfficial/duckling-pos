import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const browserContracts = ['client', 'defaults', 'version', 'schedule', 'status'];

export default defineConfig({
  plugins: [react()],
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
    entries: ['src/main.tsx'],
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
