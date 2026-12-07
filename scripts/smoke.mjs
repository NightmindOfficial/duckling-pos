// Run after the React/server/Flutter builds and `npm run source`.
// Always uses an isolated temporary database, never a deployment's data directory.
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../apps/server/dist/app.js';
import { VERSION } from '../packages/contracts/dist/index.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const dir = await mkdtemp(path.join(os.tmpdir(), 'duckling-smoke-'));
let app;
try {
  ({ app } = await createApp({
    root,
    dataDir: dir,
    setupCode: 'isolated-smoke-only',
    scheduledBackups: false,
  }));
  const address = await app.listen({ host: '127.0.0.1', port: 0 });
  for (const route of [
    '/health',
    '/api/v1/health',
    '/api/v1/info',
    '/api/v1/bootstrap',
    '/',
    '/operations/',
    '/operations/flutter_bootstrap.js',
    '/operations/main.dart.js',
    '/operations/assets/assets/fonts/Roboto-Regular.ttf',
    '/operations/assets/assets/branding/logo-512.png',
    '/operations/assets/assets/branding/intro.webp',
    '/operations/assets/assets/branding/loading.webp',
    '/branding/logo.svg',
    '/branding/startup.js',
    '/branding/intro.mp4',
    '/branding/loading.mp4',
    '/source.zip',
    '/license.txt',
    '/notice.txt',
  ]) {
    const response = await fetch(`${address}${route}`);
    if (!response.ok) throw new Error(`${route}: HTTP ${response.status}`);
    if (route === '/api/v1/info') {
      if ((await response.json()).version !== VERSION) throw new Error('Unexpected server version');
    } else if (route === '/api/v1/bootstrap') {
      const snapshot = await response.json();
      if (snapshot.info.version !== VERSION || snapshot.accessError?.status !== 401)
        throw new Error('Unexpected public startup snapshot');
      if (snapshot.session || snapshot.catalog || snapshot.orders || snapshot.display)
        throw new Error('Public startup snapshot exposed private data');
    } else if (route === '/license.txt' || route === '/notice.txt') {
      const file = route === '/license.txt' ? 'LICENSE' : 'NOTICE';
      if (!response.headers.get('content-type')?.startsWith('text/plain'))
        throw new Error(`${route}: expected plain text`);
      if ((await response.text()) !== (await readFile(path.join(root, file), 'utf8')))
        throw new Error(`${route}: expected the complete ${file} file`);
    } else {
      await response.arrayBuffer();
    }
    console.info(`${route}: HTTP ${response.status}`);
  }
} finally {
  app?.server.closeAllConnections();
  await app?.close();
  if (
    path.dirname(path.resolve(dir)) !== path.resolve(os.tmpdir()) ||
    !path.basename(dir).startsWith('duckling-smoke-')
  )
    throw new Error('Unexpected temporary path');
  await rm(dir, { recursive: true, force: true });
}
