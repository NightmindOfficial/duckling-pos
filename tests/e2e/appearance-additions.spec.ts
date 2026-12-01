import { test, expect, type Page } from '@playwright/test';

test.use({ actionTimeout: 15000 });
const headers = { 'x-duckling-request': '1' };
let originalSettings: any;
async function owner(page: Page) {
  await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const info = await (await page.request.get('/api/v1/info')).json();
  const response = await page.request.post(`/api/v1/${info.setupRequired ? 'setup' : 'login'}`, {
    headers,
    data: {
      ...(info.setupRequired ? { code: 'e2e-setup-code-not-for-production' } : {}),
      username: 'owner',
      password: 'duckling-e2e-password-123',
    },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  originalSettings = await (await page.request.get('/api/v1/admin/settings')).json();
  for (const order of await (await page.request.get('/api/v1/orders')).json())
    await transition(page, order.id, 'cancelled');
  await configure(page, {
    isOpen: true,
    acceptanceMode: 'always',
    detailedPreparation: false,
    serviceTargetSeconds: 180,
  });
  await page.goto('/admin');
}
async function configure(page: Page, patch: object) {
  const current = await (await page.request.get('/api/v1/admin/settings')).json();
  const response = await page.request.put('/api/v1/admin/settings', {
    headers,
    data: { ...current, ...patch },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
}
async function transition(page: Page, id: string, status: string) {
  const order = await (await page.request.get(`/api/v1/orders/${id}`)).json();
  return page.request.post(`/api/v1/orders/${id}/status`, {
    headers,
    data: { version: order.version, status },
  });
}
async function create(page: Page) {
  const product = (await (await page.request.get('/api/v1/catalog')).json()).products.find(
    (p: any) => p.name === 'Espresso',
  );
  const response = await page.request.post('/api/v1/orders', {
    headers: { ...headers, 'idempotency-key': crypto.randomUUID() },
    data: {
      items: [
        { productId: product.id, version: product.version, quantity: 1, optionIds: [], note: '' },
      ],
      note: 'Original note',
    },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  return response.json();
}
test.afterEach(async ({ page }) => {
  if (originalSettings) await configure(page, originalSettings);
  originalSettings = undefined;
});

test('preparation additions keep originals read-only, block ready and require a barista decision', async ({
  page,
  browser,
}) => {
  await owner(page);
  const invitation = await (
    await page.request.post('/api/v1/admin/invitations', { headers, data: { label: 'Additions' } })
  ).json();
  const context = await browser.newContext();
  await context.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const guest = await context.newPage();
  await guest.goto(invitation.url);
  await expect(guest.getByRole('button', { name: /^Espresso/ })).toBeVisible();
  const result = await create(guest);
  await guest.goto(`/track#${result.trackingToken}`);
  const operations = await page.context().newPage();
  await operations.goto('/operations/#/kitchen');
  await operations.getByRole('button', { name: 'Küche', exact: true }).click({ timeout: 45000 });
  async function propose() {
    await guest.getByRole('button', { name: 'Add more', exact: true }).click();
    const editor = guest.getByRole('dialog', { name: 'Add more', exact: true });
    await expect(editor.locator('.original-order')).toContainText('Espresso');
    await expect(editor.locator('.original-order input')).toHaveCount(0);
    const blocked = await transition(page, result.order.id, 'ready');
    expect((await blocked.json()).code).toBe('ORDER_EDITING');
    await editor
      .getByRole('combobox', { name: 'Add a product', exact: true })
      .selectOption({ label: 'Espresso' });
    await guest
      .getByRole('dialog', { name: 'Espresso', exact: true })
      .getByRole('button', { name: 'Add to order', exact: true })
      .click();
    await editor.getByLabel('Note for additions', { exact: true }).fill('One more please');
    await editor.getByRole('button', { name: 'Request additions', exact: true }).click();
    await expect(editor).toHaveCount(0);
    await expect(
      guest.getByRole('button', { name: 'Additions awaiting approval', exact: true }),
    ).toBeDisabled();
    await expect(
      operations.getByRole('button', { name: 'Abholbereit', exact: true }),
    ).toBeDisabled();
  }
  await propose();
  const pending = await (await page.request.get(`/api/v1/orders/${result.order.id}`)).json();
  expect(pending.items).toEqual(result.order.items);
  await operations.getByRole('button', { name: 'Ergänzungen ablehnen', exact: true }).click();
  await expect(
    guest.getByText('Additions declined — your original order continues.', { exact: true }),
  ).toBeVisible();
  expect(
    (await (await page.request.get(`/api/v1/orders/${result.order.id}`)).json()).items,
  ).toEqual(result.order.items);
  await propose();
  await operations.getByRole('button', { name: 'Ergänzungen annehmen', exact: true }).click();
  await expect(guest.getByText('Additions accepted', { exact: true })).toBeVisible();
  await expect
    .poll(
      async () =>
        (await (await page.request.get(`/api/v1/orders/${result.order.id}`)).json()).items.length,
    )
    .toBe(2);
  await operations.getByRole('button', { name: 'Abholbereit', exact: true }).click();
  await expect(guest.getByRole('heading', { name: 'Ready for pickup', exact: true })).toBeVisible();
  await context.close();
});

test('appearance controls, invitation spacing, logo gradients and single-line receipt pickup codes', async ({
  page,
  browser,
}) => {
  await owner(page);
  await expect(page.getByRole('button', { name: 'Products', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open POS', exact: true }).first()).toHaveAttribute(
    'target',
    '_blank',
  );
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Appearance', exact: true }).click();
  await page.getByRole('button', { name: 'Guest ordering interface', exact: true }).click();
  const guestSettings = page
    .locator('.appearance-section')
    .filter({ has: page.getByRole('heading', { name: 'Guest ordering interface', exact: true }) });
  await guestSettings.getByLabel('Welcome heading', { exact: true }).fill('Coffee for everyone');
  await guestSettings
    .getByRole('combobox', { name: 'Product layout', exact: true })
    .selectOption('list');
  await guestSettings.getByLabel('Show search', { exact: true }).uncheck();
  await page.getByRole('button', { name: 'POS interface', exact: true }).click();
  const posSettings = page
    .locator('.appearance-section')
    .filter({ has: page.getByRole('heading', { name: 'POS interface', exact: true }) });
  await posSettings.getByLabel('Show product images', { exact: true }).uncheck();
  await posSettings.getByLabel('Show search', { exact: true }).uncheck();
  await posSettings
    .getByRole('combobox', { name: 'Navigation style', exact: true })
    .selectOption('compact');
  await page.getByRole('button', { name: 'Save settings', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Invitations', exact: true }).click();
  const form = page.locator('.invitation-form');
  await form.getByLabel('Invitation name', { exact: true }).fill('Whitespace');
  await form.getByLabel('Display name', { exact: true }).fill('Müller');
  await form.getByRole('button', { name: 'Create invitation', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
  await page
    .getByRole('row')
    .filter({ hasText: 'Whitespace' })
    .getByRole('button', { name: 'Edit', exact: true })
    .click();
  await page.setViewportSize({ width: 390, height: 844 });
  const modal = page.getByRole('dialog');
  expect(await modal.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy();
  await modal.getByLabel('Display name', { exact: true }).fill('Lena');
  await page.screenshot({ path: 'test-results/invitation-mobile.png', fullPage: false });
  await modal.getByRole('button', { name: 'Save', exact: true }).click();
  const invitation = (await (await page.request.get('/api/v1/admin/invitations')).json()).find(
    (i: any) => i.label === 'Whitespace',
  );
  const context = await browser.newContext();
  await context.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const guest = await context.newPage();
  await guest.goto(invitation.url);
  await expect(
    guest.getByRole('heading', { name: 'Coffee for everyone', exact: true }),
  ).toBeVisible();
  await expect(guest.getByLabel('Search menu', { exact: true })).toHaveCount(0);
  await expect(guest.locator('.product-placeholder svg')).toHaveCount(0);
  await expect(guest.locator('.product-placeholder').first()).toHaveCSS(
    'background-image',
    /linear-gradient/,
  );
  const upload = await page.request.post('/api/v1/admin/logos', {
    headers,
    multipart: {
      image: {
        name: 'small-logo.svg',
        mimeType: 'image/svg+xml',
        buffer: Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><circle cx="24" cy="24" r="18" fill="#204f40"/></svg>',
        ),
      },
    },
  });
  expect(upload.ok(), await upload.text()).toBeTruthy();
  const smallLogo = (await upload.json()).image;
  await configure(page, { smallLogo });
  await expect(guest.locator('.product-placeholder img').first()).toHaveAttribute('src', smallLogo);
  const operations = await page.context().newPage();
  await operations.goto('/operations/');
  await operations
    .getByRole('button', { name: 'Neue Bestellung', exact: true })
    .click({ timeout: 45000 });
  await expect(
    operations.getByRole('textbox', { name: 'Karte durchsuchen', exact: true }),
  ).toHaveCount(0);
  await operations.screenshot({ path: 'test-results/pos-customized.png', fullPage: false });
  await operations.close();
  const espressoGradient = await guest
    .getByRole('button', { name: /^Espresso/ })
    .locator('.product-placeholder')
    .evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(
    await guest
      .getByRole('button', { name: /^Cappuccino/ })
      .locator('.product-placeholder')
      .evaluate((el) => getComputedStyle(el).backgroundImage),
  ).toBe(espressoGradient);
  await configure(page, { accentColor: '#315f7b' });
  await expect
    .poll(() =>
      guest
        .getByRole('button', { name: /^Espresso/ })
        .locator('.product-placeholder')
        .evaluate((el) => getComputedStyle(el).backgroundImage),
    )
    .not.toBe(espressoGradient);
  const result = await create(guest);
  const current = await (await page.request.get('/api/v1/admin/settings')).json();
  await configure(page, { receipt: { ...current.receipt, paperWidth: '58' } });
  await guest.route('**/api/v1/tracking', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), pickupCode: 'Frankfurt am Main' },
    });
  });
  await guest.goto(`/receipt#${result.trackingToken}`);
  const code = guest.locator('.receipt h1');
  await expect(code).toHaveText('Frankfurt am Main');
  await expect(code).toHaveCSS('white-space', 'nowrap');
  expect(await code.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBeTruthy();
  await context.close();
});

test('display languages fade and idle guest sessions require their invitation again', async ({
  page,
  browser,
}) => {
  await owner(page);
  const current = await (await page.request.get('/api/v1/admin/settings')).json();
  await configure(page, {
    display: {
      ...current.display,
      rotateLanguages: true,
      languages: ['de', 'en'],
      languageIntervalSeconds: 5,
      title: 'Dein Kaffee wartet',
      titleEn: 'Your coffee is waiting',
    },
  });
  await configure(page, { name: 'Display Test Cafe', logo: '', smallLogo: '' });
  const operations = await page.context().newPage();
  await operations.goto('/operations/#/display');
  await expect(operations.getByText('Dein Kaffee wartet', { exact: false })).toBeVisible({
    timeout: 45000,
  });
  await expect(operations.getByText('Your coffee is waiting', { exact: false })).toBeVisible({
    timeout: 10000,
  });
  await expect(operations.getByLabel('Display Test Cafe', { exact: false })).toBeVisible();
  const logoUpload = await page.request.post('/api/v1/admin/logos', {
    headers,
    multipart: {
      image: {
        name: 'display-logo.svg',
        mimeType: 'image/svg+xml',
        buffer: Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 48"><rect width="160" height="48" rx="8" fill="#204f40"/><text x="16" y="31" fill="white" font-size="24">Display Cafe</text></svg>',
        ),
      },
    },
  });
  expect(logoUpload.ok(), await logoUpload.text()).toBeTruthy();
  await configure(page, { logo: (await logoUpload.json()).image });
  await expect(operations.getByRole('img', { name: /^Display Test Cafe/ })).toBeVisible();
  const brandLabel = await operations
    .getByRole('img', { name: /^Display Test Cafe/ })
    .getAttribute('aria-label');
  expect(brandLabel?.match(/Display Test Cafe/g)).toHaveLength(1);
  await expect(operations.getByText('Display Test Cafe', { exact: true })).toHaveCount(0);
  await operations.screenshot({ path: 'test-results/display-panels-desktop.png', fullPage: false });
  await operations.setViewportSize({ width: 360, height: 800 });
  await operations.screenshot({ path: 'test-results/display-panels-mobile.png', fullPage: false });
  const invitation = await (
    await page.request.post('/api/v1/admin/invitations', {
      headers,
      data: { label: 'Idle session' },
    })
  ).json();
  const context = await browser.newContext();
  await context.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const guest = await context.newPage();
  await guest.goto(invitation.url);
  await expect(guest.getByRole('button', { name: /^Espresso/ })).toBeVisible();
  await guest.clock.install();
  await guest.clock.fastForward(9 * 60000);
  await guest.getByRole('button', { name: /^Espresso/ }).click();
  await guest.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
  await guest.clock.fastForward(2 * 60000);
  await expect(guest.getByRole('button', { name: /^Espresso/ })).toBeVisible();
  await guest.clock.fastForward(8 * 60000 + 2000);
  await expect(
    guest.getByRole('heading', { name: 'Open your invitation', exact: true }),
  ).toBeVisible();
  await guest.reload();
  await expect(
    guest.getByRole('heading', { name: 'Open your invitation', exact: true }),
  ).toBeVisible();
  await guest.goto(invitation.url);
  await expect(guest.getByRole('button', { name: /^Espresso/ })).toBeVisible();
  await context.close();
});
