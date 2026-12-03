import { test, expect, type Page } from '@playwright/test';

const headers = { 'x-duckling-request': '1' };
test.use({ actionTimeout: 15000 });
let original: any;
const categories: string[] = [];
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
  const updated = await page.request.put('/api/v1/admin/settings', {
    headers,
    data: {
      ...original,
      locale: 'en',
      isOpen: true,
      acceptanceMode: 'manual',
      autoRejectAfterMinutes: 0,
      pricesEnabled: true,
      orderMethodsEnabled: true,
      detailedPreparation: true,
      takeawayDiscountEnabled: true,
      takeawayDiscountPercent: 1000,
      appearance: {
        ...original.appearance,
        tracker: {
          ...original.appearance.tracker,
          success: { ...original.appearance.tracker.success, enabled: true, durationSeconds: 2 },
        },
        pos: { ...original.appearance.pos, showClock: true },
      },
    },
  });
  expect(updated.ok(), await updated.text()).toBe(true);
}
async function product(page: Page, name: string, extra: object = {}) {
  const category = await (
    await page.request.post('/api/v1/admin/categories', {
      headers,
      data: { name, sort: -100, color: '#e4def3', availability: [] },
    })
  ).json();
  categories.push(category.id);
  const result = await page.request.post('/api/v1/admin/products', {
    headers,
    data: {
      name,
      categoryId: category.id,
      description: 'Made for a focused check.',
      price: 500,
      available: true,
      archived: false,
      image: '',
      color: '#e4def3',
      sort: -100,
      groups: [],
      ...extra,
    },
  });
  expect(result.ok(), await result.text()).toBeTruthy();
  return result.json();
}
test.afterEach(async ({ page }) => {
  await page.context().setOffline(false);
  const catalog = await (await page.request.get('/api/v1/catalog')).json();
  const ids = new Set(
    catalog.products.filter((p: any) => categories.includes(p.categoryId)).map((p: any) => p.id),
  );
  for (const order of await (await page.request.get('/api/v1/orders')).json()) {
    if (
      ['pending', 'accepted', 'preparing', 'ready'].includes(order.status) &&
      order.items.some((i: any) => ids.has(i.productId))
    )
      await page.request.post(`/api/v1/orders/${order.id}/status`, {
        headers,
        data: { status: 'cancelled', version: order.version },
      });
  }
  for (const id of categories.splice(0))
    await page.request.delete(`/api/v1/admin/categories/${id}`, {
      headers,
      data: {
        products: catalog.products
          .filter((p: any) => p.categoryId === id)
          .map((p: any) => ({ id: p.id, version: p.version })),
      },
    });
  if (original) await page.request.put('/api/v1/admin/settings', { headers, data: original });
});

async function checkSpinner(page: Page) {
  await page.context().setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  const orbit = page.locator('.connection-dialog[open] .connection-orbit');
  await expect(orbit).toBeVisible({ timeout: 20000 });
  await expect(orbit).toHaveCSS('animation-name', 'connection-spin');
  expect(
    await orbit.evaluate((node) => node.getAnimations()[0]!.effect!.getTiming().iterations),
  ).toBe(Infinity);
  const movement = await orbit.evaluate(async (node) => {
    const before = getComputedStyle(node).transform;
    for (let i = 0; i < 5; i++)
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    return [before, getComputedStyle(node).transform];
  });
  expect(movement[0]).not.toBe(movement[1]);
  await page.context().setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.locator('.connection-dialog[open]')).toHaveCount(0, { timeout: 20000 });
}

test('checkout handoff and nested edits release scrolling, pending method changes explain incompatible items', async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  await setup(page);
  const flex = await product(page, 'Flexible coffee', {
    quantityLimits: { maximum: null, perServiceMode: true, dineIn: 4, takeaway: 1 },
    groups: [
      {
        id: 'cup',
        name: 'Cup',
        min: 0,
        max: 1,
        options: [{ id: 'china', name: 'China', price: 0, serviceModes: ['dine-in'] }],
      },
    ],
  });
  const restricted = await product(page, 'Ceramic coffee', { serviceModes: ['dine-in'] });
  const invite = await (
    await page.request.post('/api/v1/admin/invitations', {
      headers,
      data: { label: 'Final fixes' },
    })
  ).json();
  const context = await browser.newContext({ viewport: { width: 393, height: 852 } });
  await context.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const guest = await context.newPage();
  try {
    await guest.goto(invite.url);
    await expect(guest.locator('.shop-header a[href="/login"]')).toHaveCount(0);
    await expect(
      guest.locator('.footer').getByRole('link', { name: 'Login', exact: true }),
    ).toBeVisible();
    await expect(guest.locator('.license-button svg')).toHaveCount(0);
    for (const p of [flex, restricted]) {
      await guest.getByRole('button', { name: p.name, exact: true }).click();
      const picker = guest.getByRole('dialog', { name: p.name, exact: true });
      if (p.id === flex.id)
        await picker.getByRole('button', { name: 'Quantity', exact: true }).click();
      await picker.getByRole('button', { name: /^Add to order/ }).click();
    }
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
    await expect(guest.locator('.order-success')).toBeVisible();
    await expect(guest).toHaveURL(/\/track#/);
    await expect(guest.locator('.order-success')).toHaveCount(0);
    await expect.poll(() => guest.evaluate(() => document.body.style.overflow)).not.toBe('hidden');
    await guest.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(() => guest.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await guest.getByRole('button', { name: 'Edit order', exact: true }).click();
    const editor = guest.getByRole('dialog', { name: 'Edit order', exact: true });
    await editor.getByRole('radio', { name: 'To take away', exact: true }).check();
    await expect(editor).toContainText('Some items are unavailable for this order method.');
    await expect(editor).toContainText('maximum 1 per order');
    await expect(editor.getByRole('button', { name: 'Save changes', exact: true })).toBeDisabled();
    await editor
      .locator('.method-line-conflict')
      .getByRole('button', { name: 'Remove', exact: true })
      .click();
    await editor.getByRole('spinbutton', { name: 'Quantity', exact: true }).fill('1');
    await editor.getByRole('combobox').selectOption(flex.id);
    const nested = guest.getByRole('dialog', { name: flex.name, exact: true });
    await nested.getByRole('button', { name: 'Close', exact: true }).click();
    expect(await guest.evaluate(() => document.body.style.overflow)).toBe('hidden');
    const saving = guest.waitForResponse(
      (response) =>
        response.url().endsWith('/tracking/edit') && response.request().method() === 'PUT',
    );
    await editor.getByRole('button', { name: 'Save changes', exact: true }).click();
    const response = await saving;
    expect(response.ok(), await response.text()).toBe(true);
    expect(await response.json()).toMatchObject({ serviceMode: 'takeaway', total: 450 });
    await expect(editor).toHaveCount(0);
    await expect.poll(() => guest.evaluate(() => document.body.style.overflow)).not.toBe('hidden');
    await guest.getByRole('link', { name: 'Order again', exact: true }).click();
    await checkSpinner(guest);
    await guest.screenshot({ path: 'test-results/guest-final-fixes.png', fullPage: true });
  } finally {
    await context.setOffline(false);
    await context.close();
  }
});

test('history filters and page controls replace infinite loading, and the admin connection indicator rotates', async ({
  page,
}) => {
  test.setTimeout(120000);
  await setup(page);
  const p = await product(page, 'Archive drink');
  for (let i = 0; i < 28; i++) {
    if (i === 14)
      await page.request.post('/api/v1/login', {
        headers,
        data: { username: 'owner', password: 'duckling-e2e-password-123' },
      });
    const response = await page.request.post('/api/v1/orders', {
      headers: { ...headers, 'idempotency-key': crypto.randomUUID() },
      data: {
        items: [{ productId: p.id, version: p.version, quantity: 1, optionIds: [], note: '' }],
        note: '',
        serviceMode: 'dine-in',
        closedOrderingConfirmed: true,
      },
    });
    expect(response.ok(), await response.text()).toBe(true);
    const { order } = await response.json();
    await page.request.post(`/api/v1/orders/${order.id}/status`, {
      headers,
      data: { status: 'cancelled', version: order.version },
    });
  }
  await page.goto('/admin');
  await page.getByRole('button', { name: 'History', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Search orders', exact: true }).fill(p.name);
  await page.getByRole('combobox', { name: 'Source', exact: true }).selectOption('pos');
  await page.getByRole('button', { name: 'Apply filters', exact: true }).click();
  await expect(page.locator('.history-panel .panel-heading')).toContainText('of 28 orders');
  await expect(page.locator('.history-panel tbody tr')).toHaveCount(25);
  await page.getByRole('combobox', { name: 'Entries per page', exact: true }).selectOption('10');
  await expect(page.locator('.history-panel tbody tr')).toHaveCount(10);
  await page.getByRole('button', { name: 'Page 3', exact: true }).click();
  await expect(page.locator('.history-panel tbody tr')).toHaveCount(8);
  await expect(page.getByRole('button', { name: 'Next page', exact: true })).toBeDisabled();
  await page.getByRole('searchbox', { name: 'Search orders', exact: true }).fill('No such drink');
  await page.getByRole('button', { name: 'Apply filters', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'No matching orders', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
  await expect(page.locator('.history-panel tbody tr')).toHaveCount(10);
  expect(
    await page
      .locator('.sidebar-bottom .copyright')
      .evaluate((node) => parseFloat(getComputedStyle(node).fontSize)),
  ).toBeGreaterThanOrEqual(14);
  await page.screenshot({ path: 'test-results/history-pagination.png', fullPage: true });
  await page.setViewportSize({ width: 393, height: 852 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(393);
  await page.screenshot({ path: 'test-results/history-mobile.png', fullPage: true });
  await page.setViewportSize({ width: 1280, height: 720 });
  await checkSpinner(page);
});

test('POS has neutral dark surfaces, seconds, aligned toolbar controls and translated account actions', async ({
  page,
}) => {
  await setup(page);
  const settings = await (await page.request.get('/api/v1/admin/settings')).json();
  await page.request.put('/api/v1/admin/settings', {
    headers,
    data: { ...settings, accentColor: '#8055b8' },
  });
  await page.goto('/operations/');
  await expect(page.getByRole('textbox', { name: 'Search menu', exact: true })).toBeVisible({
    timeout: 60000,
  });
  await expect(page.getByText(/^\d{2}:\d{2}:\d{2}$/)).toBeVisible();
  await page.getByRole('button', { name: 'Switch to dark mode', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Switch to light mode', exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: 'test-results/neutral-pos-dark.png' });
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  const account = page.getByRole('button', { name: /Konto.*owner/ });
  await account.hover();
  const settingsButton = page.getByRole('button', { name: 'Kontoeinstellungen', exact: true });
  await settingsButton.focus();
  await settingsButton.press('Enter');
  await expect(
    page.getByRole('button', { name: 'Änderungen speichern', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save changes', exact: true })).toHaveCount(0);
  await page.getByRole('radio', { name: 'PIN', exact: true }).click();
  await expect(page.getByText('PIN festlegen', { exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/account-actions-german.png' });
});

test('incoming POS notifications use the business accent in dark mode and still open the order board', async ({
  page,
  browser,
}) => {
  await setup(page);
  const settings = await (await page.request.get('/api/v1/admin/settings')).json();
  const updated = await page.request.put('/api/v1/admin/settings', {
    headers,
    data: { ...settings, accentColor: '#734b96' },
  });
  expect(updated.ok(), await updated.text()).toBe(true);
  const p = await product(page, 'Toast coffee');
  const invitation = await (
    await page.request.post('/api/v1/admin/invitations', {
      headers,
      data: { label: 'Toast preview' },
    })
  ).json();
  await page.goto('/operations/');
  await expect(page.getByRole('textbox', { name: 'Search menu', exact: true })).toBeVisible({
    timeout: 60000,
  });
  const dark = page.getByRole('button', { name: 'Switch to dark mode', exact: true });
  if (await dark.isVisible()) await dark.click();
  await expect(
    page.getByRole('button', { name: 'Switch to light mode', exact: true }),
  ).toBeVisible();
  const guest = await browser.newContext();
  try {
    const origin = new URL(page.url()).origin;
    const redeemed = await guest.request.post(`${origin}/api/v1/invitations/redeem`, {
      headers,
      data: { code: invitation.code },
    });
    expect(redeemed.ok(), await redeemed.text()).toBe(true);
    const created = await guest.request.post(`${origin}/api/v1/orders`, {
      headers: { ...headers, 'idempotency-key': crypto.randomUUID() },
      data: {
        items: [{ productId: p.id, version: p.version, quantity: 1, optionIds: [], note: '' }],
        note: '',
        serviceMode: 'dine-in',
      },
    });
    expect(created.ok(), await created.text()).toBe(true);
    await expect(page.getByText(/^New order received:/)).toBeVisible();
    await page.screenshot({ path: 'test-results/pos-accent-notification-dark.png' });
    await page.getByRole('button', { name: 'View', exact: true }).click();
    await expect(page).toHaveURL(/#\/orders$/);
    await expect(page.getByText(/^New order received:/)).toHaveCount(0);
  } finally {
    await guest.close();
  }
});
