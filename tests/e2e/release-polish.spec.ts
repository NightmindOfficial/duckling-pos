import { test, expect, type Page } from '@playwright/test';

const headers = { 'x-duckling-request': '1' };
test.use({ actionTimeout: 15000 });
let original: any;
const created: string[] = [];
async function setup(page: Page) {
  await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const info = await (await page.request.get('/api/v1/info')).json();
  const login = await page.request.post(`/api/v1/${info.setupRequired ? 'setup' : 'login'}`, {
    headers,
    data: {
      ...(info.setupRequired ? { code: 'e2e-setup-code-not-for-production' } : {}),
      username: 'owner',
      password: 'duckling-e2e-password-123',
    },
  });
  expect(login.ok(), await login.text()).toBeTruthy();
  original = await (await page.request.get('/api/v1/admin/settings')).json();
  await page.request.put('/api/v1/admin/settings', {
    headers,
    data: {
      ...original,
      locale: 'en',
      isOpen: true,
      acceptanceMode: 'always',
      pricesEnabled: true,
      orderMethodsEnabled: false,
      appearance: {
        ...original.appearance,
        tracker: {
          ...original.appearance.tracker,
          success: { ...original.appearance.tracker.success, enabled: false },
        },
      },
    },
  });
}
async function category(page: Page, name: string) {
  const catalog = await (await page.request.get('/api/v1/catalog')).json();
  const response = await page.request.post('/api/v1/admin/categories', {
    headers,
    data: {
      name,
      color: '#cce8e7',
      sort: Math.max(-1, ...catalog.categories.map((c: any) => c.sort)) + 1,
      availability: [],
    },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const result = await response.json();
  created.push(result.id);
  return result;
}
async function product(page: Page, categoryId: string) {
  const response = await page.request.post('/api/v1/admin/products', {
    headers,
    data: {
      name: 'Release polish coffee',
      description: 'Prepared with care.',
      categoryId,
      price: 0,
      available: true,
      archived: false,
      image: '',
      color: '#cce8e7',
      sort: 100,
      groups: [
        {
          id: 'cup',
          name: 'Cup',
          min: 0,
          max: 1,
          options: [{ id: 'own-cup', name: 'Own cup', price: 0 }],
        },
      ],
    },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  return response.json();
}
test.afterEach(async ({ page }) => {
  const catalogBeforeCleanup = await (await page.request.get('/api/v1/catalog')).json();
  const productIds = new Set(
    catalogBeforeCleanup.products
      .filter((p: any) => created.includes(p.categoryId))
      .map((p: any) => p.id),
  );
  for (const order of await (await page.request.get('/api/v1/orders')).json()) {
    if (
      ['pending', 'accepted', 'preparing', 'ready'].includes(order.status) &&
      order.items.some((item: any) => productIds.has(item.productId))
    )
      await page.request.post(`/api/v1/orders/${order.id}/status`, {
        headers,
        data: { status: 'cancelled', version: order.version },
      });
  }
  for (const id of created.splice(0)) {
    const catalog = await (await page.request.get('/api/v1/catalog')).json();
    await page.request.delete(`/api/v1/admin/categories/${id}`, {
      headers,
      data: {
        products: catalog.products
          .filter((p: any) => p.categoryId === id)
          .map((p: any) => ({ id: p.id, version: p.version })),
      },
    });
  }
  if (original) await page.request.put('/api/v1/admin/settings', { headers, data: original });
});

test('category keyboard ordering, expanded palette, natural price typing and admin license dialog', async ({
  page,
}) => {
  await setup(page);
  const first = await category(page, 'Early drinks');
  const second = await category(page, 'Late drinks');
  const item = await product(page, first.id);
  await page.goto('/admin');
  await page.getByRole('button', { name: 'Products', exact: true }).click();
  await page.locator('.category-management summary').click();
  const handle = page.getByRole('button', { name: 'Move category Late drinks', exact: true });
  await handle.focus();
  await handle.press('Space');
  await expect(page.locator('.category-order-list .is-dragging')).toHaveCount(1);
  await handle.press('ArrowUp');
  await expect(
    page.getByRole('status').filter({ hasText: `over droppable area ${first.id}` }),
  ).toBeVisible();
  const reordered = page.waitForResponse(
    (response) =>
      response.url().endsWith('/admin/categories/reorder') &&
      response.request().method() === 'POST',
  );
  await handle.press('Space');
  expect((await reordered).ok()).toBe(true);
  await expect
    .poll(async () => {
      const list = (await (await page.request.get('/api/v1/catalog')).json()).categories;
      return (
        list.findIndex((c: any) => c.id === second.id) <
        list.findIndex((c: any) => c.id === first.id)
      );
    })
    .toBe(true);
  await page
    .locator('.category-order-list .category-chip')
    .getByText(first.name, { exact: true })
    .click();
  const categoryEditor = page.getByRole('dialog', { name: 'Edit category', exact: true });
  await expect(categoryEditor.getByRole('radio')).toHaveCount(24);
  await categoryEditor.getByRole('radio', { name: '#f3d4d6', exact: true }).check();
  await categoryEditor.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(categoryEditor).toHaveCount(0);
  await page
    .locator(`[data-product-id="${item.id}"]`)
    .getByRole('button', { name: 'Edit product', exact: true })
    .click();
  const editor = page.getByRole('dialog', { name: 'Edit product', exact: true });
  const price = editor.getByRole('textbox', { name: 'Price (EUR)', exact: true });
  await price.click();
  await price.pressSequentially('3,40');
  await expect(price).toHaveValue('3,40');
  await editor.getByRole('button', { name: /^Options/ }).click();
  const extra = editor.getByRole('textbox', { name: 'Extra price (EUR)', exact: true });
  await extra.click();
  await extra.pressSequentially('-0,50');
  await expect(extra).toHaveValue('-0,50');
  await editor.getByRole('button', { name: 'Change price sign', exact: true }).click();
  await expect(extra).toHaveValue(/^0[.,]50$/);
  await editor.getByRole('button', { name: 'Change price sign', exact: true }).click();
  await editor.screenshot({ path: 'test-results/natural-price-input.png' });
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(editor).toHaveCount(0);
  const saved = (await (await page.request.get('/api/v1/catalog')).json()).products.find(
    (p: any) => p.id === item.id,
  );
  expect(saved.price).toBe(340);
  expect(saved.groups[0].options[0].price).toBe(-50);
  await expect(page.locator('a[href*="source.zip"]')).toHaveCount(0);
  await expect(page.locator('.sidebar-meta')).not.toContainText('Source-available');
  await page.getByRole('button', { name: 'License', exact: true }).click();
  const license = page.getByRole('dialog', { name: 'License', exact: true });
  await expect(license.locator('.license-document')).toContainText(
    'Duckling POS Source-Available License 1.0',
  );
  await license.getByRole('button', { name: 'Third-party notices', exact: true }).click();
  await expect(license.locator('.license-document')).toContainText('sharp/libvips');
  await license.getByRole('button', { name: 'Close', exact: true }).click();
  await page.screenshot({ path: 'test-results/category-order-admin.png', fullPage: true });
});

test('guest hours, wrapping categories, mobile picker, license retry and tracking stay in the same tab', async ({
  page,
  browser,
}) => {
  await setup(page);
  const settings = await (await page.request.get('/api/v1/admin/settings')).json();
  await page.request.put('/api/v1/admin/settings', {
    headers,
    data: {
      ...settings,
      acceptanceMode: 'schedule',
      outsideSchedule: 'automatic',
      acceptanceSchedule: [
        { days: [0, 6], start: '23:00', end: '02:00', mode: 'manual' },
        { days: [1], start: '15:00', end: '18:00', mode: 'automatic' },
        { days: [1], start: '09:00', end: '12:00', mode: 'automatic' },
      ],
    },
  });
  const drinks = await category(page, 'Guest test drinks');
  const item = await product(page, drinks.id);
  for (let n = 0; n < 8; n++) await category(page, `Seasonal selection ${n + 1}`);
  const invitation = await (
    await page.request.post('/api/v1/admin/invitations', {
      headers,
      data: { label: 'Release polish' },
    })
  ).json();
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const guest = await context.newPage();
  try {
    await guest.goto(invitation.url);
    const hours = guest
      .locator('.shop-header')
      .getByRole('button', { name: 'Opening hours', exact: true });
    await expect(hours).toBeVisible();
    expect((await hours.boundingBox())!.x).toBeLessThan(
      (await guest.getByRole('button', { name: 'Switch language', exact: true }).boundingBox())!.x,
    );
    await expect(
      guest.locator('.footer').getByRole('button', { name: 'Opening hours' }),
    ).toHaveCount(0);
    await hours.click();
    const opening = guest.getByRole('dialog', { name: 'Opening hours', exact: true });
    await expect(opening.locator('.opening-hours-row').nth(0)).toContainText('09:00–12:00');
    await expect(opening.locator('.opening-hours-row').nth(1)).toContainText('15:00–18:00');
    await expect(opening.locator('.opening-hours-row').nth(2)).toContainText('Sat–Sun');
    await opening.getByRole('button', { name: 'Close', exact: true }).click();
    const tabs = guest.locator('.desktop-category-tabs');
    const first = await tabs.getByRole('button').first().boundingBox();
    const last = await tabs.getByRole('button').last().boundingBox();
    expect(last!.y).toBeGreaterThan(first!.y);
    expect(await tabs.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await guest.screenshot({ path: 'test-results/category-wrap-desktop.png', fullPage: true });
    await guest.setViewportSize({ width: 393, height: 852 });
    await guest.getByRole('button', { name: 'Categories: All', exact: true }).click();
    const picker = guest.getByRole('dialog', { name: 'Categories', exact: true });
    await picker.getByRole('button', { name: drinks.name, exact: true }).click();
    await expect(picker).toHaveCount(0);
    await expect(
      guest.getByRole('button', { name: `Categories: ${drinks.name}`, exact: true }),
    ).toBeVisible();
    expect(await guest.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      393,
    );
    await guest.screenshot({ path: 'test-results/category-picker-mobile.png', fullPage: true });
    await guest.getByRole('button', { name: item.name, exact: true }).click();
    await guest
      .getByRole('dialog')
      .getByRole('button', { name: /^Add to order/ })
      .click();
    await guest.locator('.mobile-basket-button').click();
    await guest
      .getByRole('dialog')
      .getByRole('button', { name: 'Review order', exact: true })
      .click();
    await guest
      .getByRole('dialog')
      .last()
      .getByRole('button', { name: 'Place order', exact: true })
      .click();
    await expect(guest).toHaveURL(/\/track#/);
    const tracking = guest.url();
    const again = guest.getByRole('link', { name: 'Order again', exact: true });
    await expect(again).not.toHaveAttribute('target', '_blank');
    await again.click();
    await guest.getByRole('button', { name: /Your active orders/ }).click();
    const track = guest.locator('.active-orders-panel a').first();
    await expect(track).not.toHaveAttribute('target', '_blank');
    await track.click();
    await expect(guest).toHaveURL(tracking);
    expect(context.pages()).toHaveLength(1);
    await guest.getByRole('link', { name: 'Order again', exact: true }).click();
    await guest.route('**/license.txt', (route) => route.fulfill({ status: 503 }));
    await guest.getByRole('button', { name: 'License', exact: true }).click();
    const license = guest.getByRole('dialog', { name: 'License', exact: true });
    await expect(license).toContainText('The license could not be loaded.');
    await guest.unroute('**/license.txt');
    await license.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(license.locator('.license-document')).toContainText(
      'Duckling POS Source-Available License 1.0',
    );
    await license.screenshot({ path: 'test-results/license-mobile.png' });
    await expect(guest.locator('a[href*="source.zip"]')).toHaveCount(0);
    expect(context.pages()).toHaveLength(1);
  } finally {
    await context.close();
  }
});

test('POS reads the license in a dialog without opening a browser tab', async ({ page }) => {
  await setup(page);
  await page.goto('/operations/');
  const account = page.getByRole('button', { name: /Account.*owner/ });
  await expect(account).toBeVisible({ timeout: 60000 });
  await account.hover();
  const license = page.getByRole('button', { name: 'License', exact: true });
  await license.focus();
  await license.press('Enter');
  await expect(page.getByText(/^Duckling POS Source-Available License 1.0/)).toBeVisible();
  expect(page.context().pages()).toHaveLength(1);
  await page.screenshot({ path: 'test-results/pos-license-dialog.png' });
});
