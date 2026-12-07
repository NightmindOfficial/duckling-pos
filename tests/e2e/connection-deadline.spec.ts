import { expect, test } from '@playwright/test';
import { useOwnerSession } from './helpers/owner';

for (const path of ['/', '/admin']) {
  test(`reconnection stops after two minutes on ${path} and resumes only after reload`, async ({
    page,
  }) => {
    await useOwnerSession(page);
    await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
    await page.clock.install();
    let unavailable = false;
    const probes: number[] = [];
    let requests = 0;
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/api/v1/')) requests++;
    });
    await page.route('**/api/v1/**', async (route) => {
      if (!unavailable) return route.continue();
      if (route.request().url().endsWith('/health'))
        probes.push(await page.evaluate(() => Date.now()));
      return route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: '{"error":"Unavailable"}',
      });
    });
    const cachedAnimation = page.waitForResponse(
      (response) => response.url().endsWith('/branding/loading.mp4') && response.ok(),
    );
    await page.goto(path);
    await cachedAnimation;
    await page.clock.runFor(2000);
    await expect(page.locator('.app-startup')).toHaveCount(0);
    unavailable = true;
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await page.clock.runFor(10000);
    await expect.poll(() => probes.length).toBeGreaterThanOrEqual(1);
    await page.clock.runFor(10000);
    await expect.poll(() => probes.length).toBeGreaterThanOrEqual(2);
    const dialog = page.getByRole('dialog', { name: 'Connection interrupted', exact: true });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('video')).toHaveAttribute('src', /^blob:/);
    await expect(dialog.getByRole('button', { name: 'Reload page', exact: true })).toHaveCount(0);
    await page.clock.runFor(120001);
    const reload = dialog.getByRole('button', { name: 'Reload page', exact: true });
    await expect(reload).toBeVisible();
    await expect(dialog).toContainText(
      'We could not reconnect. Please reload the page to try again.',
    );
    await expect(dialog.locator('video')).toHaveCount(0);
    const stoppedAt = probes.length;
    await page.clock.runFor(16000);
    const stoppedRequests = requests;
    unavailable = false;
    await page.evaluate(() => {
      window.dispatchEvent(new Event('online'));
      window.dispatchEvent(new Event('focus'));
    });
    await page.clock.runFor(60000);
    expect(probes).toHaveLength(stoppedAt);
    expect(requests).toBe(stoppedRequests);
    await expect(reload).toBeVisible();
    await Promise.all([page.waitForEvent('load'), reload.click()]);
    await expect(page.locator('.connection-dialog[open]')).toHaveCount(0);
    if (path === '/admin')
      await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeVisible();
  });
}
