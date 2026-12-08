import { afterEach, expect, it } from 'vitest';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createApp } from './app.js';

const cleanup: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const fn of cleanup.splice(0).reverse()) await fn();
});
async function fixture() {
  const root = await mkdtemp(path.join(os.tmpdir(), 'duckling-page-routes-'));
  cleanup.push(() => rm(root, { recursive: true, force: true }));
  const webRoot = path.join(root, 'apps/web/dist');
  await mkdir(path.join(webRoot, 'assets'), { recursive: true });
  await writeFile(
    path.join(webRoot, 'index.html'),
    '<html><body><div id="root"></div></body></html>',
  );
  await writeFile(path.join(webRoot, 'assets/app.js'), 'window.application = true;');
  const { app, store } = await createApp({
    root,
    dataDir: path.join(root, 'data'),
    setupCode: 'test-setup-code-123456',
    scheduledBackups: false,
  });
  cleanup.push(() => app.close());
  return { app, store };
}

it('serves initial setup, then redirects its page and rejects further owner creation', async () => {
  const { app, store } = await fixture();
  expect((await app.inject({ url: '/setup' })).statusCode).toBe(200);
  const payload = {
    code: 'test-setup-code-123456',
    username: 'owner',
    password: 'a-long-test-password',
  };
  const headers = { 'x-duckling-request': '1' };
  expect(
    (await app.inject({ method: 'POST', url: '/api/v1/setup', headers, payload })).statusCode,
  ).toBe(200);
  for (const url of ['/setup', '/setup/', '/setup?unused=1']) {
    const response = await app.inject({ url });
    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe('/login');
    expect(response.headers['cache-control']).toBe('no-store');
  }
  const second = await app.inject({ method: 'POST', url: '/api/v1/setup', headers, payload });
  expect(second.statusCode).toBe(409);
  expect(second.json().code).toBe('ALREADY_CONFIGURED');
  expect(store.sqlite.prepare('SELECT COUNT(*) AS count FROM users').get()).toEqual({ count: 1 });
});

it('distinguishes browser 404s from known pages and missing API endpoints or assets', async () => {
  const { app } = await fixture();
  for (const url of ['/', '/invite', '/track', '/receipt', '/login', '/admin'])
    expect((await app.inject({ url })).statusCode).toBe(200);
  for (const url of ['/sdbaiabgs', '/admin/not-a-page', '/lost.html?x=1']) {
    const response = await app.inject({ url, headers: { accept: 'text/html' } });
    expect(response.statusCode).toBe(404);
    expect(response.headers['content-type']).toContain('text/html');
    expect(response.body).toContain('id="root"');
  }
  for (const url of [
    '/api/v1/not-found',
    '/assets/missing.js',
    '/branding/missing.svg',
    '/media/missing.png',
    '/operations/missing.js',
  ]) {
    const response = await app.inject({ url, headers: { accept: 'text/html' } });
    expect(response.statusCode).toBe(404);
    expect(response.json().code).toBe('NOT_FOUND');
  }
  expect((await app.inject({ url: '/assets/app.js' })).body).toBe('window.application = true;');
});
