import { expect, test } from '@playwright/test';
import { useOwnerSession } from './helpers/owner';

test('public access is optional and closing orders blocks guest cart additions immediately', async ({
  page,
  browser,
}) => {
  await useOwnerSession(page);
  const headers = { 'x-duckling-request': '1' };
  const original = await (await page.request.get('/api/v1/admin/settings')).json();
  const guest = await browser.newContext();
  await guest.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  try {
    await page.request.put('/api/v1/admin/settings', {
      headers,
      data: { ...original, publicAccessEnabled: false, isOpen: true },
    });
    const shop = await guest.newPage();
    await shop.goto('/');
    await expect(shop.getByRole('button', { name: /Espresso/ })).toHaveCount(0);
    const product = (await (await page.request.get('/api/v1/catalog')).json()).products.find(
      (item: { name: string }) => item.name === 'Espresso',
    );
    await shop.evaluate(
      (product) =>
        localStorage.setItem(
          'duckling.cart',
          JSON.stringify({
            key: crypto.randomUUID(),
            note: 'Expired cart',
            lines: [{ id: 'expired', product, quantity: 1, optionIds: [], note: '' }],
          }),
        ),
      product,
    );
    await page.request.put('/api/v1/admin/settings', {
      headers,
      data: { ...original, publicAccessEnabled: true, isOpen: true },
    });
    await shop.reload();
    const espresso = shop.getByRole('button', { name: /Espresso/ }).first();
    await expect(espresso).toBeEnabled();
    await expect(shop.locator('.desktop-basket .basket-line')).toHaveCount(0);
    await espresso.click();
    await expect(shop.getByRole('dialog')).toBeVisible();
    await page.request.put('/api/v1/admin/settings', {
      headers,
      data: { ...original, publicAccessEnabled: true, isOpen: false },
    });
    await expect(shop.getByRole('dialog')).toHaveCount(0);
    await expect(espresso).toBeDisabled();
    await page.request.put('/api/v1/admin/settings', {
      headers,
      data: { ...original, publicAccessEnabled: false, isOpen: true },
    });
    await expect(shop.getByRole('button', { name: /Espresso/ })).toHaveCount(0);
    await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
    await page.goto('/admin?tab=Access');
    await expect(page.getByRole('heading', { name: 'Access', exact: true })).toBeVisible();
    await expect(
      page.getByRole('switch', { name: 'Public menu access', exact: true }),
    ).not.toBeChecked();
    await expect(page.locator('.admin-header .connection')).toHaveCount(0);
    await page.screenshot({ path: 'test-results/admin-access-1.1-desktop.png', fullPage: false });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: 'test-results/admin-access-1.1-mobile.png', fullPage: false });
  } finally {
    await page.request.put('/api/v1/admin/settings', { headers, data: original });
    await guest.close();
  }
});
