import { test, expect } from '@playwright/test';
import { createServer, type ProxyOptions } from 'vite';
import { fileURLToPath } from 'node:url';
import config from '../../apps/web/vite.config';

test('development proxy reaches health from React and Flutter, even without Internet connectivity', async ({
  page,
  context,
  baseURL,
}, testInfo) => {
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
    if (!address || typeof address === 'string') throw new Error('Vite did not open a TCP port');
    const origin = `http://127.0.0.1:${address.port}`;
    for (const route of ['/health', '/api/v1/health']) {
      const response = await page.request.get(`${origin}${route}`);
      expect(response.status()).toBe(200);
      expect(response.headers()['content-type']).toContain('application/json');
      expect(await response.json()).toEqual({ ok: true });
    }
    for (const [route, title] of [
      ['/license.txt', 'Duckling POS Source-Available License 1.0'],
      ['/notice.txt', 'Duckling POS'],
    ]) {
      const response = await page.request.get(`${origin}${route}`);
      expect(response.status()).toBe(200);
      expect(response.headers()['content-type']).toContain('text/plain');
      expect(await response.text()).toContain(title);
    }
    // OS Internet indicators can be false while a self-hosted LAN server is reachable.
    await context.addInitScript(() =>
      Object.defineProperty(navigator, 'onLine', { get: () => false }),
    );
    const first = page.waitForResponse((response) => response.url() === `${origin}/api/v1/info`);
    await page.goto(`${origin}/login`);
    expect((await first).ok()).toBe(true);
    await expect(
      page.getByRole('textbox', { name: /Benutzername|Username/, exact: true }),
    ).toBeVisible();
    const periodic = page.waitForResponse(
      (response) => response.url() === `${origin}/api/v1/health`,
    );
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    expect((await periodic).ok()).toBe(true);
    await expect(page.locator('.connection-dialog')).not.toBeVisible();
    const operations = await context.newPage();
    try {
      const health = operations.waitForResponse(
        (response) => response.url().includes('/api/v1/bootstrap'),
        { timeout: 45000 },
      );
      await operations.goto(`${origin}/operations/`);
      await operations.bringToFront();
      await expect(
        operations.getByRole('radio', { name: 'PIN-Schnellanmeldung', exact: true }),
      ).toBeVisible({ timeout: 45000 });
      expect((await health).ok()).toBe(true);
      const connectionDialog = operations.getByRole('dialog', {
        name: 'Verbindung unterbrochen',
        exact: true,
      });
      await expect(connectionDialog).toHaveCount(0);
      await context.setOffline(true);
      await expect(page.locator('.connection-dialog')).toBeVisible({ timeout: 25000 });
      await expect(connectionDialog).toBeVisible({
        timeout: 25000,
      });
      await context.setOffline(false);
      await expect(page.locator('.connection-dialog')).not.toBeVisible({ timeout: 15000 });
      await expect(connectionDialog).toHaveCount(0, {
        timeout: 20000,
      });
    } catch (error) {
      await testInfo.attach('operations-connection-failure', {
        body: await operations.screenshot({
          path: 'test-results/operations-connection-failure.png',
        }),
        contentType: 'image/png',
      });
      await testInfo.attach('operations-accessibility', {
        body: await operations.locator('body').ariaSnapshot(),
        contentType: 'text/plain',
      });
      throw error;
    } finally {
      await operations.close();
    }
  } finally {
    await vite.close();
  }
});
