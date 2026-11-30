// Isolated local Firefox/Vite measurements. Never opens the deployment database.
import { firefox } from '@playwright/test';
import { createServer, type ProxyOptions } from 'vite';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createServer as reservePort } from 'node:net';
import { createApp } from '../apps/server/src/app.js';
import config from '../apps/web/vite.config.js';

const dir = await mkdtemp(path.join(os.tmpdir(), 'duckling-profile-'));
const reserved = reservePort();
await new Promise<void>((resolve) => reserved.listen(0, '127.0.0.1', resolve));
const selected = reserved.address();
if (!selected || typeof selected === 'string') throw new Error('No free port');
const origin = `http://127.0.0.1:${selected.port}`;
await new Promise<void>((resolve) => reserved.close(() => resolve()));
const { app } = await createApp({
  root: process.cwd(),
  dataDir: dir,
  origin,
  setupCode: 'isolated-profile-only',
  scheduledBackups: false,
});
const backend = await app.listen({ host: '127.0.0.1', port: 0 });
const proxy = Object.fromEntries(
  Object.entries(config.server!.proxy!).map(([route, options]) => [
    route,
    {
      ...(typeof options === 'string' ? {} : (options as ProxyOptions)),
      target: backend,
    },
  ]),
);
const devStarted = performance.now();
const vite = await createServer({
  ...config,
  configFile: false,
  root: path.resolve('apps/web'),
  optimizeDeps: { ...config.optimizeDeps, force: true },
  server: { ...config.server, proxy, host: '127.0.0.1', port: selected.port, strictPort: true },
});
let browser: Awaited<ReturnType<typeof firefox.launch>> | undefined;
try {
  await vite.listen();
  const address = vite.httpServer!.address();
  if (!address || typeof address === 'string') throw new Error('No Vite address');
  const devServerReadyMs = Math.round(performance.now() - devStarted);
  async function post(route: string, body: object, cookie?: string) {
    const result = await fetch(`${backend}/api/v1${route}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-duckling-request': '1',
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    });
    if (!result.ok) throw new Error(`${route}: ${result.status}`);
    return { data: await result.json(), cookie: result.headers.get('set-cookie')?.split(';')[0] };
  }
  const owner = await post('/setup', {
    code: 'isolated-profile-only',
    username: 'owner',
    password: 'profile-password-123',
  });
  const invitation = await post('/admin/invitations', { label: 'Profile' }, owner.cookie);
  const guest = await post('/invitations/redeem', { code: invitation.data.code });
  browser = await firefox.launch();
  const measurements = [];
  for (const [name, route, cookie] of [
    ['guest', '/', guest.cookie],
    ['operations', '/operations/', owner.cookie],
  ] as const) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await context.addCookies([
      { name: 'duckling_session', value: cookie!.split('=')[1]!, url: origin },
    ]);
    const page = await context.newPage();
    const requests: { path: string; start: number; ms?: number }[] = [];
    const pending = new Map();
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/api/')) {
        const item = { path: new URL(request.url()).pathname, start: performance.now() };
        requests.push(item);
        pending.set(request, item);
      }
    });
    page.on('requestfinished', (request) => {
      const item = pending.get(request);
      if (item) item.ms = Math.round(performance.now() - item.start);
    });
    const started = performance.now();
    await page.goto(origin + route);
    await page
      .getByRole('button', { name: 'Espresso', exact: name === 'operations' })
      .first()
      .waitFor({ timeout: 60000 });
    const readyMs = Math.round(performance.now() - started);
    const interacted = performance.now();
    await page
      .getByRole('button', { name: 'Espresso', exact: name === 'operations' })
      .first()
      .click();
    await page.getByRole('button', { name: 'Hinzufügen', exact: true }).waitFor();
    const dialogMs = Math.round(performance.now() - interacted);
    await page.waitForTimeout(5000); // A fixed sampling window for idle request counts.
    const resource = await page.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .map((e) => ({ path: new URL(e.name).pathname, ms: Math.round(e.duration) }))
        .sort((a, b) => b.ms - a.ms)
        .slice(0, 5),
    );
    const result = {
      name,
      devServerReadyMs,
      readyMs,
      dialogMs,
      apiRequests: requests.length,
      endpoints: Object.fromEntries(
        [...new Set(requests.map((r) => r.path))].map((p) => [
          p,
          requests.filter((r) => r.path === p).length,
        ]),
      ),
      slowest: resource,
    };
    measurements.push(result);
    console.info(JSON.stringify(result));
    await context.close();
  }
  await writeFile(
    process.env.PROFILE_OUTPUT ?? 'test-results/performance.json',
    JSON.stringify(measurements, null, 2) + '\n',
  );
} finally {
  await browser?.close();
  await vite.close();
  app.server.closeAllConnections();
  await app.close();
  if (
    path.dirname(dir) !== path.resolve(os.tmpdir()) ||
    !path.basename(dir).startsWith('duckling-profile-')
  )
    throw new Error('Unexpected temporary directory');
  await rm(dir, { recursive: true, force: true });
}
