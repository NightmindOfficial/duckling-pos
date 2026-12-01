import { test, expect, type Page } from '@playwright/test';

const headers = { 'x-duckling-request': '1' };
test.use({ actionTimeout: 15000 });
let originalSettings: any;
test.afterEach(async ({ page }) => {
  if (originalSettings)
    await page.request.put('/api/v1/admin/settings', {
      headers,
      data: originalSettings,
    });
  originalSettings = undefined;
});
async function owner(page: Page) {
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
  const settings = await (await page.request.get('/api/v1/admin/settings')).json();
  originalSettings = settings;
  const updated = await page.request.put('/api/v1/admin/settings', {
    headers,
    data: {
      ...settings,
      locale: 'en',
      pricesEnabled: false,
      isOpen: true,
      acceptanceMode: 'always',
    },
  });
  expect(updated.ok(), await updated.text()).toBeTruthy();
}
async function addEspresso(page: Page) {
  await page
    .getByRole('button', { name: /^Espresso/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Add to order', exact: true }).click();
}

test('guest carts merge identical positions, survive reload and clear when the session is gone', async ({
  page,
  browser,
}) => {
  await owner(page);
  const invitation = await (
    await page.request.post('/api/v1/admin/invitations', {
      headers,
      data: { label: 'Cart regression' },
    })
  ).json();
  const context = await browser.newContext();
  await context.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const guest = await context.newPage();
  await guest.goto(invitation.url);
  await addEspresso(guest);
  await addEspresso(guest);
  const rows = guest.locator('.desktop-basket .basket-line');
  await expect(rows).toHaveCount(1);
  await expect(rows.locator('.quantity > span')).toHaveText('2');
  await guest.reload();
  await expect(rows).toHaveCount(1);
  await expect(rows.locator('.quantity > span')).toHaveText('2');
  const expired = await guest.request.post('/api/v1/session/guest/expire', { headers });
  expect(expired.ok(), await expired.text()).toBeTruthy();
  await guest.reload();
  await expect(guest.locator('.invitation-panel .guest-placeholder')).toBeVisible();
  await expect(rows).toHaveCount(0);
  await expect
    .poll(() => guest.evaluate(() => JSON.parse(localStorage.getItem('duckling.cart')!).lines))
    .toEqual([]);
  // The same layout must keep its time-window control readable on narrow screens.
  const catalog = await (await page.request.get('/api/v1/catalog')).json();
  const espresso = catalog.products.find((product: any) => product.name === 'Espresso');
  const day = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    timeZone: catalog.settings.timezone,
  }).format(new Date());
  const nextDay = (['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(day) + 1) % 7;
  const updated = await page.request.put(`/api/v1/admin/products/${espresso.id}`, {
    headers,
    data: { ...espresso, availability: [{ days: [nextDay], start: '12:00', end: '13:00' }] },
  });
  expect(updated.ok(), await updated.text()).toBeTruthy();
  try {
    await guest.setViewportSize({ width: 390, height: 844 });
    await guest.goto(invitation.url);
    const timed = guest
      .locator('.product-card')
      .filter({
        has: guest.getByRole('heading', { name: 'Espresso', exact: true }),
      })
      .first();
    await expect(timed.locator('.product-add')).toContainText('Ordering periods');
    await timed.scrollIntoViewIfNeeded();
    await guest.screenshot({ path: 'test-results/time-window-mobile.png' });
    await timed.click();
    await expect(
      guest.getByRole('heading', { name: 'Available at these times', exact: true }),
    ).toBeVisible();
  } finally {
    await context.close();
    await page.request.put(`/api/v1/admin/products/${espresso.id}`, {
      headers,
      data: { ...espresso, version: (await updated.json()).version },
    });
  }
});

test('POS merges its saved cart, uses a compact note field and remembers sound across reloads', async ({
  page,
}) => {
  test.setTimeout(120000);
  await owner(page);
  await page.goto('/operations/');
  await expect(page.getByRole('button', { name: /^(Sound on|Tap to enable sound)$/ })).toBeVisible({
    timeout: 60000,
  });
  await addEspresso(page);
  await addEspresso(page);
  async function cart() {
    return page.evaluate(() => {
      const value = JSON.parse(localStorage.getItem('flutter.duckling.pos.cart') ?? 'null');
      return typeof value === 'string' ? JSON.parse(value) : value;
    });
  }
  await expect
    .poll(async () => (await cart())?.lines.map((line: any) => line.quantity))
    .toEqual([2]);
  const note = page.getByRole('textbox', { name: 'Order note', exact: true });
  await expect(note).toBeVisible();
  expect((await note.boundingBox())!.height).toBeLessThan(70);
  await expect(page.getByRole('button', { name: 'Sound on', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Sound on', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sound off', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Sound off', exact: true })).toBeVisible({
    timeout: 60000,
  });
  await expect
    .poll(async () => (await cart())?.lines.map((line: any) => line.quantity))
    .toEqual([2]);
  await page.screenshot({ path: 'test-results/pos-cart-refined.png' });
  await page.getByRole('button', { name: 'Sound off', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sound on', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: /^(Sound on|Tap to enable sound)$/ })).toBeVisible({
    timeout: 60000,
  });
});
