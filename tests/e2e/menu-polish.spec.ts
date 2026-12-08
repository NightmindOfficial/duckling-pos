import { test, expect, type Page } from '@playwright/test';
import { useOwnerSession } from './helpers/owner';
import { fillFlutterField } from './helpers/flutter';
import sharp from 'sharp';

const headers = { 'x-duckling-request': '1' };
test.use({ actionTimeout: 15000 });
let original: any;
let originalEspresso: any;
async function owner(page: Page) {
  await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  await useOwnerSession(page);
  original = await (await page.request.get('/api/v1/admin/settings')).json();
  originalEspresso = (await (await page.request.get('/api/v1/catalog')).json()).products.find(
    (p: any) => p.name === 'Espresso',
  );
  await configure(page, {
    isOpen: true,
    acceptanceMode: 'always',
    locale: 'en',
    detailedPreparation: false,
  });
  for (const order of await (await page.request.get('/api/v1/orders')).json())
    await transition(page, order.id, 'cancelled');
  await page.goto('/admin');
}
async function configure(page: Page, patch: object) {
  const current = await (await page.request.get('/api/v1/admin/settings')).json();
  const result = await page.request.put('/api/v1/admin/settings', {
    headers,
    data: { ...current, ...patch },
  });
  expect(result.ok(), await result.text()).toBeTruthy();
}
async function transition(page: Page, id: string, status: string) {
  const order = await (await page.request.get(`/api/v1/orders/${id}`)).json();
  const result = await page.request.post(`/api/v1/orders/${id}/status`, {
    headers,
    data: { version: order.version, status },
  });
  expect(result.ok(), await result.text()).toBeTruthy();
}
async function save(page: Page) {
  await page.getByRole('button', { name: 'Save settings', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
}
test.afterEach(async ({ page }) => {
  if (original) await configure(page, original);
  if (originalEspresso) {
    const { id, version, orderable, categoryUnavailable, ...data } = originalEspresso;
    const restored = await page.request.put(`/api/v1/admin/products/${id}`, { headers, data });
    expect(restored.ok(), await restored.text()).toBeTruthy();
  }
  original = undefined;
  originalEspresso = undefined;
});

test('signature picks, combined highlights and the library cropper survive product editing', async ({
  page,
  browser,
}) => {
  await owner(page);
  const catalog = await (await page.request.get('/api/v1/catalog')).json();
  const product = catalog.products.find((p: any) => p.name === 'Espresso');
  await page.getByRole('button', { name: 'Products', exact: true }).click();
  await page
    .locator(`[data-product-id="${product.id}"]`)
    .getByRole('button', { name: 'Edit product', exact: true })
    .click();
  const editor = page.getByRole('dialog', { name: 'Edit product', exact: true });
  await editor.getByLabel('Signature Picks', { exact: true }).check();
  await editor.getByRole('button', { name: 'Product highlights', exact: true }).click();
  await editor.getByRole('switch', { name: 'New', exact: true }).check();
  await editor.getByRole('switch', { name: 'Bestseller', exact: true }).check();
  await editor.getByRole('switch', { name: 'Limited', exact: true }).check();
  await editor.getByRole('button', { name: 'Product details', exact: true }).click();
  const image = await sharp({
    create: { width: 600, height: 400, channels: 3, background: '#37634c' },
  })
    .png()
    .toBuffer();
  await editor
    .getByLabel('Upload image', { exact: true })
    .setInputFiles({ name: 'espresso.png', mimeType: 'image/png', buffer: image });
  const cropper = page.getByRole('dialog', { name: 'Choose image focus', exact: true });
  await expect(cropper.locator('.reactEasyCrop_Container')).toBeVisible();
  await cropper.getByRole('slider', { name: 'Zoom', exact: true }).fill('1.5');
  await cropper.getByRole('button', { name: 'Use crop', exact: true }).click();
  await expect(cropper).toHaveCount(0);
  await expect(
    editor.getByRole('button', { name: 'Adjust image focus', exact: true }),
  ).toBeVisible();
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  const invitation = await (
    await page.request.post('/api/v1/admin/invitations', {
      headers,
      data: { label: 'Signature test' },
    })
  ).json();
  const context = await browser.newContext();
  await context.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const guest = await context.newPage();
  await guest.goto(invitation.url);
  const signature = guest.getByRole('region', { name: 'Signature Picks', exact: true });
  await expect(signature.getByRole('heading', { name: 'Espresso', exact: true })).toBeVisible();
  for (const text of ['New', 'Bestseller', 'Limited'])
    await expect(signature.getByText(text, { exact: true })).toBeVisible();
  expect(await guest.getByRole('heading', { name: 'Espresso', exact: true }).count()).toBe(2);
  const other = catalog.categories.find((category: any) => category.id !== product.categoryId);
  await guest.getByRole('button', { name: other.name, exact: true }).click();
  await expect(signature).toHaveCount(0);
  await context.close();
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
  await expect(page.getByText('Orders today', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Last seven days', exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/dashboard-refined.png', fullPage: true });
});

test('startup retries stay spaced and recovery uses the green toast', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  let offline = true;
  const probes: number[] = [];
  await page.route('**/api/v1/**', async (route) => {
    if (!offline) return route.continue();
    if (route.request().url().endsWith('/health')) probes.push(Date.now());
    return route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'Starting', code: 'STARTING' }),
    });
  });
  await page.goto('/login');
  const dialog = page.locator('.connection-dialog[open]');
  await expect(dialog).toBeVisible({ timeout: 14000 });
  await expect(page.locator('.access-page')).toHaveCSS('filter', 'blur(6px)');
  await dialog.evaluate(async (element) => {
    await Promise.all(
      element.getAnimations().map((animation) => animation.finished.catch(() => {})),
    );
  });
  expect(probes.length).toBeLessThanOrEqual(3);
  for (let i = 1; i < probes.length; i++)
    expect(probes[i]! - probes[i - 1]!).toBeGreaterThanOrEqual(9800);
  await page.screenshot({ path: 'test-results/connection-sheet.png' });
  offline = false;
  await expect(page.locator('.connection-restored-toast')).toContainText('Connection restored', {
    timeout: 14000,
  });
  await expect(dialog).toHaveCount(0);
  await page.screenshot({ path: 'test-results/connection-restored.png' });
});

test('POS account settings update a personal PIN and password, and unpriced carts omit the free label', async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  await owner(page);
  await configure(page, { pricesEnabled: false });
  await page.request.post('/api/v1/admin/users', {
    headers,
    data: { username: 'personal-barista', password: 'personal-password-123', role: 'barista' },
  });
  const context = await browser.newContext();
  const staff = await context.newPage();
  await staff.bringToFront();
  const login = await staff.request.post('/api/v1/login', {
    headers,
    data: { username: 'personal-barista', password: 'personal-password-123' },
  });
  expect(login.ok()).toBeTruthy();
  await staff.goto('/operations/');
  await staff.getByRole('button', { name: /^Account personal-barista/ }).click({ timeout: 60000 });
  await staff.getByText('Account settings', { exact: true }).click();
  async function enter(label: string, value: string) {
    const input = staff.getByRole('textbox', { name: label, exact: true });
    await fillFlutterField(input, value);
  }
  await enter('Current password', 'personal-password-123');
  await enter('New password', 'personal-password-changed-123');
  await enter('Repeat new password', 'personal-password-changed-123');
  await staff.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(
    staff.getByText('Password changed. Your other sessions were signed out.', { exact: true }),
  ).toBeVisible();
  await staff.getByRole('radio', { name: /PIN/ }).click();
  await enter('Current password', 'personal-password-changed-123');
  // Flutter retains hidden browser autofill inputs after leaving the password tab.
  const pinForm = staff.locator('flt-semantics-host').getByRole('textbox');
  await expect(pinForm).toHaveCount(7);
  for (const [index, digit] of [...'483927'].entries())
    await fillFlutterField(pinForm.nth(index + 1), digit, { blur: false });
  const savedPin = staff.waitForResponse(
    (response) => response.url().endsWith('/account/pin') && response.request().method() === 'PUT',
  );
  await staff.getByRole('button', { name: 'Save changes', exact: true }).click();
  const pinResponse = await savedPin;
  expect(pinResponse.ok(), await pinResponse.text()).toBeTruthy();
  expect(pinResponse.request().postDataJSON().pin).toBe('483927');
  await expect(staff.getByText('PIN updated.', { exact: true })).toBeVisible();
  await staff.getByRole('button', { name: 'Close', exact: true }).click();
  await staff
    .getByRole('button', { name: /^Espresso/ })
    .first()
    .click();
  await staff.getByRole('button', { name: 'Add to order', exact: true }).click();
  await expect(staff.getByText('Free of charge', { exact: true })).toHaveCount(0);
  let disconnected = true;
  const probes: number[] = [];
  await staff.route('**/api/v1/**', async (route) => {
    if (!disconnected) return route.continue();
    if (route.request().url().endsWith('/health')) probes.push(Date.now());
    return route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'Unavailable', code: 'UNAVAILABLE' }),
    });
  });
  await staff.evaluate(() => window.dispatchEvent(new Event('offline')));
  await expect(staff.getByText('Connection interrupted', { exact: false })).toBeVisible({
    timeout: 25000,
  });
  for (let i = 1; i < probes.length; i++)
    expect(probes[i]! - probes[i - 1]!).toBeGreaterThanOrEqual(3800);
  await staff.screenshot({ path: 'test-results/pos-connection-sheet.png' });
  disconnected = false;
  await expect(staff.getByRole('status', { name: 'Connection restored', exact: true })).toBeVisible(
    {
      timeout: 10000,
    },
  );
  await staff.screenshot({ path: 'test-results/pos-connection-restored.png' });
  await expect(staff.getByRole('button', { name: 'Submit order', exact: true })).toBeVisible();
  await context.close();
});

test('appearance tabs, persistent save controls, custom guest states and the prices package', async ({
  page,
  browser,
}) => {
  await owner(page);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Feature packages', exact: true }).click();
  await page.getByRole('switch', { name: 'Prices', exact: true }).check();
  await save(page);
  expect((await (await page.request.get('/api/v1/info')).json()).settings.pricesEnabled).toBe(true);
  await page.getByRole('button', { name: 'System', exact: true }).click();
  await expect(page.getByLabel('Show prices', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Appearance', exact: true }).click();
  await page.getByRole('button', { name: 'Placeholders', exact: true }).click();
  await page.getByLabel('Heading (English)', { exact: true }).fill('Your next cup starts here');
  await page.getByLabel('Text (English)', { exact: true }).fill('Choose something from our menu.');
  await page.getByLabel('Style', { exact: true }).selectOption('outlined');
  await page.getByLabel('Symbol', { exact: true }).selectOption('none');
  await page.getByLabel('Placeholder', { exact: true }).selectOption('invitation');
  await page.getByLabel('Heading (English)', { exact: true }).fill('Join us for coffee');
  await save(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Pickup display', exact: true }).click();
  await page.getByLabel('Language interval (seconds)', { exact: true }).scrollIntoViewIfNeeded();
  const box = await page.getByRole('button', { name: 'Saved', exact: true }).boundingBox();
  expect(box && box.y >= 0 && box.y + box.height <= 844 && box.x >= 0).toBeTruthy();
  await page.screenshot({ path: 'test-results/settings-floating-mobile.png' });
  const context = await browser.newContext();
  await context.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const guest = await context.newPage();
  await guest.goto('/');
  await expect(
    guest.getByRole('heading', { name: 'Join us for coffee', exact: true }),
  ).toBeVisible();
  const invitation = await (
    await page.request.post('/api/v1/admin/invitations', {
      headers,
      data: { label: 'Custom states' },
    })
  ).json();
  await guest.goto(invitation.url);
  const empty = guest.locator('.desktop-basket .guest-placeholder');
  await expect(empty).toHaveClass(/placeholder-outlined/);
  await expect(
    empty.getByRole('heading', { name: 'Your next cup starts here', exact: true }),
  ).toBeVisible();
  await expect(empty.locator('svg')).toHaveCount(0);
  await expect(
    guest.getByText(
      /YOUR NEIGHBOURHOOD COFFEE RITUAL|A LITTLE SOMETHING GOOD|Made for little cafés/,
    ),
  ).toHaveCount(0);
  await context.close();
});

test('product and option declarations update with the selection, and category periods disable ordering', async ({
  page,
  browser,
}) => {
  await owner(page);
  const catalog = await (await page.request.get('/api/v1/catalog')).json();
  const create = await page.request.post('/api/v1/admin/products', {
    headers,
    data: {
      name: 'Declaration test coffee',
      description: 'Recipe information',
      categoryId: catalog.categories[0].id,
      price: 250,
      available: true,
      archived: false,
      image: '',
      color: '#e4ebd9',
      sort: 100,
      tags: ['gluten-free'],

      groups: [
        {
          id: 'test-milk',
          name: 'Milk choice',
          min: 0,
          max: 1,
          options: [
            { id: 'test-cow', name: 'Cow milk', price: 0, tags: ['lactose-free'] },
            { id: 'test-nut', name: 'Nut milk', price: 0, tags: ['vegan'] },
          ],
        },
      ],
    },
  });
  expect(create.ok(), await create.text()).toBeTruthy();
  const product = await create.json();
  await page.getByRole('button', { name: 'Products', exact: true }).click();
  const card = page
    .locator('.admin-product')
    .filter({ has: page.getByRole('heading', { name: product.name, exact: true }) });
  await card.getByRole('button', { name: 'Edit product', exact: true }).click();
  const editor = page.getByRole('dialog');
  await editor.getByRole('button', { name: 'Product tags', exact: true }).click();
  await expect(editor.getByRole('checkbox', { name: 'Gluten-free', exact: true })).toBeChecked();
  await editor.getByRole('checkbox', { name: 'Organic', exact: true }).check();
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(editor).toHaveCount(0);
  const invitation = await (
    await page.request.post('/api/v1/admin/invitations', { headers, data: { label: 'Allergens' } })
  ).json();
  const context = await browser.newContext();
  await context.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const guest = await context.newPage();
  await guest.goto(invitation.url);
  await guest.getByRole('button', { name: new RegExp(`^${product.name}`) }).click();
  const detail = guest.getByRole('dialog', { name: product.name });
  const summary = detail.locator(':scope > .food-tags');
  await expect(summary).toContainText('Gluten-free');
  await expect(summary).not.toContainText('Lactose-free');
  await detail.getByRole('radio', { name: /^Cow milk/ }).check();
  await expect(summary).toContainText('Lactose-free');
  await expect(summary).not.toContainText('Vegan');
  await detail.getByRole('button', { name: 'Close', exact: true }).click();
  const day = new Intl.DateTimeFormat('en-US', {
    timeZone: original.timezone,
    weekday: 'short',
  }).format(new Date());
  const nextDay = (['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(day) + 1) % 7;
  await page.getByRole('button', { name: 'New category', exact: true }).click();
  const categoryEditor = page.getByRole('dialog');
  await categoryEditor.getByLabel('Name', { exact: true }).fill('Evening service');
  await categoryEditor.getByRole('button', { name: 'Add time period', exact: true }).click();
  await categoryEditor.getByLabel('Days 1', { exact: true }).selectOption(String(nextDay));
  await categoryEditor.getByRole('button', { name: 'Save', exact: true }).click();
  const current = await (await page.request.get('/api/v1/catalog')).json();
  const category = current.categories.find((category: any) => category.name === 'Evening service');
  expect(category.availability[0].days).toEqual([nextDay]);
  const latest = current.products.find((item: any) => item.id === product.id);
  const { id, version, orderable, categoryUnavailable, ...input } = latest;
  const update = await page.request.put(`/api/v1/admin/products/${id}`, {
    headers,
    data: { ...input, categoryId: category.id },
  });
  expect(update.ok(), await update.text()).toBeTruthy();
  const timedCard = guest
    .locator('.product-card')
    .filter({ has: guest.getByRole('heading', { name: product.name, exact: true }) });
  await expect(timedCard).toHaveClass(/time-unavailable/);
  await timedCard.click();
  await expect(
    guest.getByRole('heading', { name: 'Available at these times', exact: true }),
  ).toBeVisible();
  await guest.getByRole('button', { name: 'Got it', exact: true }).click();
  await guest.getByRole('button', { name: 'Evening service', exact: true }).click();
  await expect(guest.locator('.closed-category-placeholder')).toContainText('Opens in');
  await expect(guest.locator('.closed-category-placeholder .opening-countdown strong')).toHaveText(
    /\d+:\d{2}:\d{2}/,
  );
  await guest.screenshot({ path: 'test-results/category-opening-countdown.png' });
  await context.close();
});

test('paused POS orders require confirmation and the display preserves active tickets', async ({
  page,
}) => {
  test.setTimeout(150000);
  await owner(page);
  await configure(page, {
    isOpen: false,
    display: {
      ...original.display,
      showClosedNotice: true,
      closedTitle: 'Service paused',
      closedTitleEn: 'Service paused',
      closedText: 'Back soon',
      closedTextEn: 'Back soon',
      rotateLanguages: false,
    },
  });
  const operations = await page.context().newPage();
  await operations.goto('/operations/');
  await operations
    .getByRole('button', { name: 'New order', exact: true })
    .click({ timeout: 60000 });
  await expect(
    operations.getByText(
      'Guest ordering is paused. POS orders are still possible and need an extra confirmation.',
      { exact: true },
    ),
  ).toBeVisible();
  await operations
    .getByRole('button', { name: /^Espresso/ })
    .first()
    .click();
  await operations.getByRole('button', { name: 'Add to order', exact: true }).click();
  await operations.getByRole('button', { name: 'Submit order', exact: true }).click();
  await operations.getByRole('button', { name: 'Cancel', exact: true }).click();
  expect(await (await page.request.get('/api/v1/orders')).json()).toHaveLength(0);
  const display = await page.context().newPage();
  await display.goto('/operations/#/display');
  await expect(display.getByText('Service paused', { exact: true })).toBeVisible({
    timeout: 60000,
  });
  await expect(display.getByText('In preparation', { exact: true })).toHaveCount(0);
  await operations.getByRole('button', { name: 'Submit order', exact: true }).click();
  await operations.getByRole('button', { name: 'Send anyway', exact: true }).click();
  await expect(operations.getByText(/Order sent/)).toBeVisible();
  await expect(display.getByText('In preparation', { exact: true })).toBeVisible();
  await expect(display.getByText('Service paused', { exact: true })).toBeVisible();
  const orders = await (await page.request.get('/api/v1/orders')).json();
  expect(orders).toHaveLength(1);
  await transition(page, orders[0].id, 'cancelled');
  await expect(display.getByText('In preparation', { exact: true })).toHaveCount(0);
  await display.screenshot({ path: 'test-results/display-paused.png' });
  await operations.close();
  await display.close();
});
