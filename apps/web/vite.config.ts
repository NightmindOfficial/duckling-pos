import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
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
      '@duckling/contracts/client',
      '@duckling/contracts/defaults',
      '@duckling/contracts/version',
      '@duckling/contracts/schedule',
      '@duckling/contracts/status',
    ],
    entries: ['src/main.tsx'],
  },
  server: {
    warmup: { clientFiles: ['./src/main.tsx', './src/shop.tsx'] },
    proxy: {
      '/health': 'http://127.0.0.1:3000',
      '/api': { target: 'http://127.0.0.1:3000', ws: true },
      '/media': 'http://127.0.0.1:3000',
      '/operations': 'http://127.0.0.1:3000',
      '/source.zip': 'http://127.0.0.1:3000',
    },
  },
});
