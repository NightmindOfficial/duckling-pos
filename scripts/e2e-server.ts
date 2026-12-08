import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../apps/server/src/app.js';
import { seed } from '../tests/fixtures/menu.js';
const dir = await mkdtemp(path.join(os.tmpdir(), 'duckling-e2e-'));
const { app, store } = await createApp({
  dataDir: dir,
  root: process.cwd(),
  origin: process.env.DUCKLING_E2E_ORIGIN ?? 'http://127.0.0.1:4173',
  setupCode: 'e2e-setup-code-not-for-production',
  scheduledBackups: false,
  // The suite creates many sessions on one loopback IP; production retains its normal budget.
  rateLimitMax: 10000,
  sourceUrl: '/source.zip',
});
// Test data is explicit and never part of first-time installation.
seed(store);
store.settings = { ...store.settings, isOpen: true, pickupDisplayEnabled: true };
let closing = false;
const close = () => {
  if (closing) return;
  closing = true;
  void app
    .close()
    .then(() => {
      if (
        path.dirname(path.resolve(dir)) !== path.resolve(os.tmpdir()) ||
        !path.basename(dir).startsWith('duckling-e2e-')
      )
        throw new Error('Unexpected test data path');
      return rm(dir, { recursive: true, force: true });
    })
    .finally(() => process.exit(0));
};
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, close);
process.on('message', (message) => {
  if (message === 'shutdown') close();
});
const address = await app.listen({
  host: '127.0.0.1',
  port: Number(process.env.DUCKLING_E2E_PORT ?? 4173),
});
process.send?.({ type: 'listening', address });
console.info(`Duckling E2E server ${address}`);
