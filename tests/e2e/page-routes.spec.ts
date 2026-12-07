import { test, expect } from '@playwright/test';
import { useOwnerSession } from './helpers/owner';

test('configured installations leave setup and unknown pages offer a branded way back', async ({
  page,
}) => {
  await useOwnerSession(page);
  await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const setup = await page.request.get('/setup', { maxRedirects: 0 });
  expect(setup.status()).toBe(302);
  await page.goto('/setup');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { name: 'Welcome back', exact: true })).toBeVisible();
  await expect(page.getByLabel('Setup code', { exact: true })).toHaveCount(0);
  for (const url of ['/sdbaiabgs', '/admin/not-a-page']) {
    const response = await page.goto(url);
    expect(response?.status()).toBe(404);
    await expect(
      page.getByRole('heading', { name: 'Nothing brewing here.', exact: true }),
    ).toBeVisible();
    await expect(page).toHaveTitle(/^404 ·/);
    await expect(page.locator('#duckling-boot')).toHaveCount(0);
  }
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
    await expect(page.getByRole('link', { name: 'Back to menu', exact: true })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    await page.screenshot({ path: `test-results/not-found-${width}-en.png` });
  }
  await page.getByRole('link', { name: 'Back to menu', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page).not.toHaveTitle(/^404 ·/);
  await expect(page.locator('.not-found-page')).toHaveCount(0);
});
