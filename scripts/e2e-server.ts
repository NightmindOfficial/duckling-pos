import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../apps/server/src/app.js';
const dir = await mkdtemp(path.join(os.tmpdir(), 'duckling-e2e-'));
const { app } = await createApp({
  dataDir: dir,
  root: process.cwd(),
  origin: 'http://127.0.0.1:4173',
  setupCode: 'e2e-setup-code-not-for-production',
  scheduledBackups: false,
  sourceUrl: '/source.zip',
});
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => {
    void app
      .close()
      .then(() => rm(dir, { recursive: true, force: true }))
      .finally(() => process.exit(0));
  });
await app.listen({ host: '127.0.0.1', port: 4173 });
console.info('Duckling E2E server http://127.0.0.1:4173');
