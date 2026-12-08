import { test, expect, type Page, type BrowserContext } from '@playwright/test';
const origin = 'http://127.0.0.1:4173';
const owner = { username: 'owner', password: 'duckling-e2e-password-123' };
const protection = { 'x-duckling-request': '1' };
test.use({ actionTimeout: 15000 });
let originalSettings: any;
test.afterEach(async ({ page }) => {
  if (originalSettings)
    await page.request.put('/api/v1/admin/settings', {
      headers: protection,
      data: originalSettings,
    });
  originalSettings = undefined;
});
async function english(context: BrowserContext) {
  await context.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
}
async function signIn(page: Page) {
  await english(page.context());
  const info = await (await page.request.get('/api/v1/info')).json();
  await page.goto(info.setupRequired ? '/setup' : '/login');
  if (info.setupRequired)
    await page.getByLabel('Setup code').fill('e2e-setup-code-not-for-production');
  await page.getByLabel('Username', { exact: true }).fill(owner.username);
  await page.getByLabel('Password', { exact: true }).fill(owner.password);
  await page
    .getByRole('button', {
      name: info.setupRequired ? 'Create owner account' : 'Sign in',
      exact: true,
    })
    .click();
  await expect(page).toHaveURL(/\/admin/);
  const settings = await (await page.request.get('/api/v1/admin/settings')).json();
  originalSettings = settings;
  await page.request.put('/api/v1/admin/settings', {
    headers: protection,
    data: {
      ...settings,
      locale: 'en',
      acceptanceMode: 'manual',
      isOpen: true,
      detailedPreparation: false,
      orderMethodsEnabled: false,
    },
  });
}
async function invite(page: Page) {
  const response = await page.request.post('/api/v1/admin/invitations', {
    headers: protection,
    data: { label: `E2E ${Date.now()}` },
  });
  expect(response.ok()).toBeTruthy();
  return (await response.json()).url as string;
}
async function addEspresso(page: Page) {
  await page.getByRole('button', { name: /^Espresso/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Add to order' }).click();
}

test('invitation → checkout → Flutter preparation → pickup → printable receipt', async ({
  page,
  browser,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await signIn(page);
  await page.getByRole('button', { name: 'Access', exact: true }).click();
  await page.getByLabel('Invitation name').fill('Coffee together');
  await page.getByRole('button', { name: 'Create invitation' }).click();
  const share = await page.locator('.share-link').inputValue();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  const guestContext = await browser.newContext();
  await english(guestContext);
  const guest = await guestContext.newPage();
  guest.on('pageerror', (error) => errors.push(error.message));
  await guest.goto(share);
  await guest.getByRole('button', { name: /^Flat White/ }).click();
  const picker = guest.getByRole('dialog');
  await expect(picker.getByRole('button', { name: 'Add to order' })).toBeDisabled();
  await picker.getByLabel('Oat milk', { exact: true }).check();
  await picker.getByLabel('Note', { exact: true }).fill('Extra lovely please');
  await picker.getByRole('button', { name: 'Add to order' }).click();
  await guest.reload();
  await expect(guest.locator('.desktop-basket')).toContainText('Oat milk');
  await guest.screenshot({ path: 'test-results/shop-desktop.png', fullPage: true });
  await guest.locator('.desktop-basket').getByRole('button', { name: 'Review order' }).click();
  await guest.getByRole('dialog').getByRole('button', { name: 'Place order' }).click();
  await expect(guest.getByRole('heading', { name: 'Awaiting acceptance' })).toBeVisible();
  const token = new URL(guest.url()).hash.slice(1);
  const order = await (
    await guest.request.get('/api/v1/tracking', { headers: { 'x-order-token': token } })
  ).json();
  const operations = await page.context().newPage();
  operations.on('pageerror', (error) => errors.push(error.message));
  await operations.goto('/operations/');
  await operations.getByRole('button', { name: /^Orders(?:,|$)/ }).click({ timeout: 45000 });
  await operations.getByRole('button', { name: 'Accept', exact: true }).last().click();
  await operations.getByRole('button', { name: /^Kitchen(?:,|$)/ }).click();
  await expect(guest.getByRole('heading', { name: 'In preparation' })).toBeVisible();
  await operations.getByRole('button', { name: 'Mark ready', exact: true }).last().click();
  await expect(guest.getByRole('heading', { name: 'Ready for pickup' })).toBeVisible();
  await operations.screenshot({ path: 'test-results/kitchen-desktop.png', fullPage: true });
  const pair = await (
    await page.request.post('/api/v1/admin/displays', { headers: protection })
  ).json();
  const displayContext = await browser.newContext();
  const display = await displayContext.newPage();
  await display.goto(pair.url);
  await expect(display.getByText(order.pickupCode, { exact: true })).toBeVisible({
    timeout: 45000,
  });
  await expect(display.getByText('Flat White', { exact: true })).toHaveCount(0);
  await display.screenshot({ path: 'test-results/pickup-desktop.png', fullPage: true });
  await operations.getByRole('button', { name: 'Collected', exact: true }).last().click();
  await expect(guest.getByRole('heading', { name: 'Collected' })).toBeVisible();
  await expect(display.getByText(order.pickupCode, { exact: true })).toHaveCount(0);
  await guest.getByRole('link', { name: 'Open receipt' }).click();
  await expect(guest.getByText('Order confirmation', { exact: true })).toBeVisible();
  await expect(guest.getByText('Extra lovely please', { exact: false })).toBeVisible();
  await guest.emulateMedia({ media: 'print' });
  await expect(guest.locator('.print-controls')).not.toBeVisible();
  expect(errors).toEqual([]);
  await displayContext.close();
  await guestContext.close();
});

test('an ambiguous checkout survives reload and is never duplicated', async ({ page, browser }) => {
  await signIn(page);
  const link = await invite(page);
  const context = await browser.newContext();
  await english(context);
  const guest = await context.newPage();
  await guest.goto(link);
  await addEspresso(guest);
  const before = (await (await page.request.get('/api/v1/orders?history=true')).json()).length;
  let first = true;
  const submissions: { key: string | undefined; body: string | null }[] = [];
  await guest.route('**/api/v1/orders', async (route) => {
    submissions.push({
      key: route.request().headers()['idempotency-key'],
      body: route.request().postData(),
    });
    if (first) {
      first = false;
      await route.fetch();
      await route.abort('failed');
    } else await route.continue();
  });
  await guest.locator('.desktop-basket').getByRole('button', { name: 'Review order' }).click();
  await guest.getByRole('dialog').getByRole('button', { name: 'Place order' }).click();
  await expect(
    guest.getByRole('dialog', { name: 'Connection interrupted', exact: true }),
  ).not.toBeVisible({ timeout: 15000 });
  await expect(guest.getByRole('dialog', { name: 'Check your order', exact: true })).toContainText(
    'Your order may have arrived.',
  );
  const settings = await (await page.request.get('/api/v1/admin/settings')).json();
  await page.request.put('/api/v1/admin/settings', {
    headers: protection,
    data: { ...settings, isOpen: false },
  });
  await guest.reload();
  await expect(guest.locator('.desktop-basket')).not.toBeVisible();
  await guest
    .locator('.pending-checkout-recovery')
    .getByRole('button', { name: 'Check order again' })
    .click();
  await expect(guest).toHaveURL(/\/track#/);
  expect(submissions).toHaveLength(2);
  expect(submissions[1]).toEqual(submissions[0]);
  await page.request.put('/api/v1/admin/settings', { headers: protection, data: settings });
  const after = (await (await page.request.get('/api/v1/orders?history=true')).json()).length;
  expect(after).toBe(before + 1);
  guest.once('dialog', (dialog) => dialog.accept());
  await guest.getByRole('button', { name: 'Cancel order', exact: true }).click();
  await expect(guest.getByRole('heading', { name: 'Cancelled', exact: true })).toBeVisible();
  await expect(guest.locator('.tracker-art-cancelled')).toBeVisible();
  await guest.screenshot({ path: 'test-results/tracking-cancelled.png', fullPage: true });
  await context.close();
});

test('mobile shop stays within 360px and supports the complete cart', async ({ page, browser }) => {
  await signIn(page);
  const link = await invite(page);
  const context = await browser.newContext({
    viewport: { width: 360, height: 800 },
    isMobile: true,
    hasTouch: true,
  });
  await english(context);
  const mobile = await context.newPage();
  await mobile.goto(link);
  await addEspresso(mobile);
  expect(
    await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBe(true);
  await mobile.screenshot({ path: 'test-results/shop-mobile.png', fullPage: true });
  await mobile.locator('.mobile-basket-button').click();
  await mobile.getByRole('dialog').getByRole('button', { name: 'Review order' }).click();
  await mobile.getByRole('dialog').last().getByRole('button', { name: 'Place order' }).click();
  await expect(mobile.getByRole('heading', { name: 'Awaiting acceptance' })).toBeVisible();
  expect(
    await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBe(true);
  await context.close();
});

test('admin edits the catalog and a barista creates a POS order', async ({ page, browser }) => {
  await signIn(page);
  await page.getByRole('button', { name: 'Products', exact: true }).click();
  await page.getByRole('button', { name: 'New category', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Name', { exact: true }).fill('Seasonal');
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'New product', exact: true }).click();
  const editor = page.getByRole('dialog');
  await editor.getByLabel('Name', { exact: true }).fill('Cortado');
  await editor.getByLabel('Description', { exact: true }).fill('A small seasonal favourite.');
  await editor
    .getByRole('combobox', { name: 'Category', exact: true })
    .selectOption({ label: 'Seasonal' });
  await editor.getByLabel(/^Price/).fill('4.20');
  await editor.getByRole('button', { name: /^Options/ }).click();
  await editor.getByRole('button', { name: 'Add group', exact: true }).click();
  await editor.getByLabel('Option group', { exact: true }).fill('Milk');
  await editor.getByLabel('Minimum', { exact: true }).fill('1');
  await editor.getByRole('button', { name: 'Add option', exact: true }).click();
  await editor.getByRole('textbox', { name: 'Option name', exact: true }).last().fill('Oat milk');
  await editor.getByLabel(/^Extra price/).fill('0.30');
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(editor).toHaveCount(0);
  const row = page
    .locator('.admin-product')
    .filter({ has: page.getByRole('heading', { name: 'Cortado', exact: true }) });
  await expect(row).toContainText('€4.20');
  await row.getByLabel('Available', { exact: true }).uncheck();
  await expect(row.getByRole('switch', { name: 'Available', exact: true })).not.toBeChecked();
  await row.getByRole('switch', { name: 'Available', exact: true }).check();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: 'test-results/admin-menu.png', fullPage: true });
  await page.getByRole('button', { name: 'Team', exact: true }).click();
  await page.getByLabel('Username', { exact: true }).fill('e2e-barista');
  await page.getByLabel('Password', { exact: true }).fill('barista-e2e-password-123');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('cell', { name: 'e2e-barista', exact: false })).toBeVisible();
  const context = await browser.newContext({ viewport: { width: 1024, height: 768 } });
  await english(context);
  const staff = await context.newPage();
  await staff.goto('/login');
  await staff.getByLabel('Username', { exact: true }).fill('e2e-barista');
  await staff.getByLabel('Password', { exact: true }).fill('barista-e2e-password-123');
  await staff.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(staff.getByRole('button', { name: 'New order', exact: true })).toBeVisible({
    timeout: 45000,
  });
  await staff
    .getByRole('button', { name: /^Espresso/ })
    .first()
    .click({ timeout: 45000 });
  await expect(staff.getByRole('button', { name: 'Add to order', exact: true })).toBeVisible();
  await staff.screenshot({ path: 'test-results/pos-product-dialog.png', fullPage: true });
  await staff.getByRole('button', { name: 'Add to order', exact: true }).click();
  await staff.getByRole('button', { name: 'Submit order', exact: true }).click();
  await expect(staff.getByRole('button', { name: 'Open receipt', exact: true })).toBeVisible();
  await staff.screenshot({ path: 'test-results/pos-tablet.png', fullPage: true });
  const denied = await staff.request.get('/api/v1/admin/users');
  expect(denied.status()).toBe(403);
  await page.screenshot({ path: 'test-results/admin-team.png', fullPage: true });
  await context.close();
});
