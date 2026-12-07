import { test, expect } from '@playwright/test';
import { createServer, type ProxyOptions } from 'vite';
import { fileURLToPath } from 'node:url';
import config from '../../apps/web/vite.config';
import { useOwnerSession } from './helpers/owner';

test('Vite redirects closed setup and serves the same branded 404 as production', async ({
  page,
  baseURL,
}) => {
  await useOwnerSession(page);
  await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const proxy = Object.fromEntries(
    Object.entries(config.server!.proxy!).map(([route, options]) => [
      route,
      { ...(typeof options === 'string' ? {} : (options as ProxyOptions)), target: baseURL },
    ]),
  );
  const vite = await createServer({
    ...config,
    configFile: false,
    root: fileURLToPath(new URL('../../apps/web', import.meta.url)),
    server: { ...config.server, proxy, host: '127.0.0.1', port: 0, strictPort: false },
  });
  try {
    await vite.listen();
    const address = vite.httpServer!.address();
    if (!address || typeof address === 'string') throw new Error('Missing Vite port');
    const origin = `http://127.0.0.1:${address.port}`;
    const setup = await page.request.get(`${origin}/setup`, { maxRedirects: 0 });
    expect(setup.status()).toBe(302);
    await page.goto(`${origin}/setup`);
    await expect(page).toHaveURL(`${origin}/login`);
    await expect(page.getByRole('heading', { name: 'Welcome back', exact: true })).toBeVisible();
    const response = await page.goto(`${origin}/sdbaiabgs`);
    expect(response?.status()).toBe(404);
    await expect(
      page.getByRole('heading', { name: 'Nothing brewing here.', exact: true }),
    ).toBeVisible();
    await expect(page).toHaveTitle(/^404 ·/);
    expect((await page.request.get(`${origin}/branding/logo.svg`)).status()).toBe(200);
    expect((await page.request.get(`${origin}/api/v1/missing`)).status()).toBe(404);
    await page.getByRole('link', { name: 'Back to menu', exact: true }).click();
    await expect(page).toHaveURL(`${origin}/`);
    await expect(page).not.toHaveTitle(/^404 ·/);
  } finally {
    await vite.close();
  }
});
