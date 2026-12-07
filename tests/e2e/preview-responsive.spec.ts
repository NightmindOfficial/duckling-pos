import { expect, test } from '@playwright/test';
import { useOwnerSession } from './helpers/owner';

const headers = { 'x-duckling-request': '1' };

test('saved link previews are visible to crawlers without JavaScript and keep admin browser titles', async ({
  page,
  browser,
}) => {
  await useOwnerSession(page);
  await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const original = await (await page.request.get('/api/v1/admin/settings')).json();
  const crawler = await browser.newContext({ javaScriptEnabled: false });
  try {
    await page.goto('/admin');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByLabel('Preview title', { exact: true }).fill('Coffee & company — welcome!');
    await page
      .getByLabel('Preview description', { exact: true })
      .fill('Choose your favourite. Your café, your pause.');
    await expect(page.getByLabel('Link preview example')).toContainText(
      'Coffee & company — welcome!',
    );
    await page.getByRole('button', { name: 'Save settings', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
    await expect(page).toHaveTitle(/^Admin Interface/);
    const preview = await crawler.newPage();
    for (const route of ['/', '/invite#private-invitation-token']) {
      const response = await preview.goto(route);
      expect(response!.headers()['cache-control']).toBe('no-store');
      await expect(preview.locator('meta[property="og:title"]')).toHaveAttribute(
        'content',
        'Coffee & company — welcome!',
      );
      await expect(preview.locator('meta[property="og:description"]')).toHaveAttribute(
        'content',
        'Choose your favourite. Your café, your pause.',
      );
      await expect(preview.locator('meta[name="twitter:title"]')).toHaveCount(1);
      expect(await response!.text()).not.toContain('private-invitation-token');
    }
    expect(new URL(preview.url()).hash).toBe('#private-invitation-token');
    await page.getByLabel('Preview title', { exact: true }).fill('Updated for the next share');
    await page.getByRole('button', { name: 'Save settings', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
    await preview.reload();
    await expect(preview.locator('meta[property="og:title"]')).toHaveAttribute(
      'content',
      'Updated for the next share',
    );
  } finally {
    await crawler.close();
    await page.request.put('/api/v1/admin/settings', { headers, data: original });
  }
});

test('tablet POS keeps a side cart while phone portrait has usable search and a full-screen cart', async ({
  page,
}) => {
  await useOwnerSession(page);
  const original = await (await page.request.get('/api/v1/admin/settings')).json();
  try {
    await page.request.put('/api/v1/admin/settings', {
      headers,
      data: { ...original, locale: 'en', isOpen: true, pickupDisplayEnabled: true },
    });
    await page.setViewportSize({ width: 393, height: 852 });
    await page.goto('/operations/');
    const search = page.getByRole('textbox', { name: 'Search menu', exact: true });
    await expect(search).toBeVisible({ timeout: 60000 });
    const searchBox = await search.boundingBox();
    expect(searchBox!.width).toBeGreaterThan(200);
    await expect(page.getByRole('button', { name: 'Availability', exact: true })).toBeVisible();
    await page
      .getByRole('button', { name: /^Espresso/ })
      .first()
      .click();
    await page.getByRole('button', { name: 'Add to order', exact: true }).click();
    await page.getByRole('button', { name: 'View order', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Order', exact: true })).toBeVisible();
    await expect(page.getByRole('group', { name: /^Espresso / }).first()).toBeVisible();
    await page.screenshot({ path: 'test-results/pos-phone-cart-1.1.png' });
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await page.screenshot({ path: 'test-results/pos-phone-portrait-1.1.png' });
    for (const size of [
      { width: 1024, height: 768 },
      { width: 1280, height: 800 },
    ]) {
      await page.setViewportSize(size);
      await expect(page.getByRole('button', { name: 'View order', exact: true })).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Order', exact: true })).toBeVisible();
    }
    await page.screenshot({ path: 'test-results/pos-tablet-landscape-1.1.png' });
    await page.setViewportSize({ width: 800, height: 1280 });
    await expect(page.getByRole('button', { name: 'View order', exact: true })).toBeVisible();
    await page.screenshot({ path: 'test-results/pos-tablet-portrait-1.1.png' });
  } finally {
    await page.request.put('/api/v1/admin/settings', { headers, data: original });
  }
});
