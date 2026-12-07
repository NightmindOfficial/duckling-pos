import { test, expect, type Page } from '@playwright/test';
import { useOwnerSession } from './helpers/owner';
test.use({ actionTimeout: 15000 });
const headers = { 'x-duckling-request': '1' };
let previousSettings: any;
let previousEspresso: any;
test.afterEach(async ({ page }) => {
  if (previousSettings) await settings(page, previousSettings);
  if (previousEspresso) {
    const { id, version, ...data } = previousEspresso;
    const response = await page.request.put(`/api/v1/admin/products/${id}`, { headers, data });
    expect(response.ok(), await response.text()).toBeTruthy();
  }
  previousSettings = previousEspresso = undefined;
});
async function owner(page: Page) {
  await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  await useOwnerSession(page);
  previousSettings = await (await page.request.get('/api/v1/admin/settings')).json();
  previousEspresso = (await (await page.request.get('/api/v1/catalog')).json()).products.find(
    (p: any) => p.name === 'Espresso',
  );
  const orders = await (await page.request.get('/api/v1/orders')).json();
  for (const order of orders) await transition(page, order.id, 'cancelled');
  await page.goto('/admin');
}
async function settings(page: Page, patch: object) {
  const current = await (await page.request.get('/api/v1/admin/settings')).json();
  const response = await page.request.put('/api/v1/admin/settings', {
    headers,
    data: { ...current, ...patch },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
}
async function espresso(page: Page, groups: any[] = []) {
  const products = (await (await page.request.get('/api/v1/catalog')).json()).products;
  const { id, version, ...product } = products.find((p: any) => p.name === 'Espresso');
  const response = await page.request.put(`/api/v1/admin/products/${id}`, {
    headers,
    data: { ...product, available: true, archived: false, groups },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  return response.json();
}
async function create(page: Page, product: any) {
  const response = await page.request.post('/api/v1/orders', {
    headers: { ...headers, 'idempotency-key': crypto.randomUUID() },
    data: {
      items: [
        { productId: product.id, version: product.version, quantity: 1, optionIds: [], note: '' },
      ],
      note: '',
    },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  return response.json();
}
async function transition(page: Page, id: string, status: string) {
  const order = await (await page.request.get(`/api/v1/orders/${id}`)).json();
  const response = await page.request.post(`/api/v1/orders/${id}/status`, {
    headers,
    data: { version: order.version, status },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  return response.json();
}
async function save(page: Page) {
  const response = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/v1/admin/settings') && response.request().method() === 'PUT',
  );
  await page.getByRole('button', { name: /^(Save settings|Saved)$/ }).click();
  expect((await response).ok()).toBeTruthy();
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
}

test('catalog editor, invitation greeting/count, numeric codes, receipts and paused checkout work together', async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  await owner(page);
  await espresso(page);
  await settings(page, {
    acceptanceMode: 'manual',
    detailedPreparation: true,
    isOpen: true,
    serviceTargetSeconds: 120,
  });
  await page.reload();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Pickup codes', exact: true }).click();
  await page.getByLabel('Pickup code mode').selectOption('numbers');
  await page.getByLabel('Number of digits').selectOption('2');
  await page.getByLabel('Reset numbers').selectOption('daily');
  await page.getByLabel('Default prefix', { exact: true }).fill('N-');
  const posPrefix = page
    .locator('.prefix-setting')
    .filter({ has: page.locator('legend', { hasText: 'POS prefix' }) });
  await posPrefix.getByRole('checkbox').check();
  await posPrefix.getByRole('textbox').fill('P-');
  const guestPrefix = page
    .locator('.prefix-setting')
    .filter({ has: page.locator('legend', { hasText: 'Guest invitation prefix' }) });
  await guestPrefix.getByRole('checkbox').check();
  await guestPrefix.getByRole('textbox').fill('G-');
  await save(page);
  await page.getByRole('button', { name: 'Preparation estimates', exact: true }).click();
  await page.getByLabel('Target service time (minutes)').fill('2');
  await save(page);
  await page.getByRole('button', { name: 'Receipts', exact: true }).click();
  await page.getByLabel('Show pickup code', { exact: true }).check();
  await page.getByLabel('Show order number', { exact: true }).check();
  await save(page);
  await page.getByRole('button', { name: 'Products', exact: true }).click();
  await page.getByLabel('Search products', { exact: true }).fill('Espresso');
  const espressoCard = page
    .locator('.admin-product')
    .filter({ has: page.getByRole('heading', { name: 'Espresso', exact: true }) });
  await expect(espressoCard).toHaveCount(1);
  await espressoCard.getByRole('button', { name: 'Edit product', exact: true }).click();
  const editor = page.getByRole('dialog');
  await expect(editor.getByLabel(/Preparation time/)).toHaveCount(0);
  await editor.getByRole('button', { name: /^Options/ }).click();
  await editor.getByRole('button', { name: 'Add group', exact: true }).click();
  await editor.getByLabel('Option group', { exact: true }).fill('Milk');
  await editor.getByRole('button', { name: 'Add option', exact: true }).click();
  const firstOption = editor.locator('.option-management-row').nth(0);
  await firstOption.getByLabel('Option name', { exact: true }).fill('Oat milk');
  await firstOption.getByLabel('Available', { exact: true }).uncheck();
  await editor.getByRole('button', { name: 'Add option', exact: true }).click();
  const secondOption = editor.locator('.option-management-row').nth(1);
  await secondOption.getByLabel('Option name', { exact: true }).fill('Regular milk');
  await secondOption.getByLabel('Default active', { exact: true }).check();
  await page.screenshot({ path: 'test-results/product-options-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await editor.locator('.editor-body').evaluate((body) => body.scrollWidth <= body.clientWidth),
  ).toBeTruthy();
  const saveBounds = await editor.getByRole('button', { name: 'Save', exact: true }).boundingBox();
  expect(saveBounds!.y).toBeGreaterThanOrEqual(0);
  expect(saveBounds!.y + saveBounds!.height).toBeLessThanOrEqual(844);
  await page.screenshot({ path: 'test-results/product-options-mobile.png', fullPage: true });
  await page.setViewportSize({ width: 1280, height: 720 });
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(editor).toHaveCount(0);
  await page.screenshot({ path: 'test-results/catalog-service.png', fullPage: true });
  const operations = await page.context().newPage();
  await operations.goto('/operations/');
  await operations
    .getByRole('button', { name: 'Neue Bestellung', exact: true })
    .click({ timeout: 45000 });
  await operations.getByRole('button', { name: 'Verfügbarkeit', exact: true }).click();
  await operations
    .getByRole('button', { name: /^Espresso/ })
    .getByRole('button', { name: 'Optionen verwalten', exact: true })
    .click();
  const oatSwitch = operations.getByRole('switch', { name: /Oat milk/ });
  await expect(oatSwitch).not.toBeChecked();
  await oatSwitch.click();
  await expect(oatSwitch).toBeChecked();
  await oatSwitch.click();
  await expect(oatSwitch).not.toBeChecked();
  await operations.getByRole('button', { name: 'Schließen', exact: true }).click();
  await operations.close();
  await page.getByRole('button', { name: 'Access', exact: true }).click();
  const form = page.locator('.invitation-form');
  await form.getByLabel('Invitation name', { exact: true }).fill('Service test');
  await form.getByLabel('Display name', { exact: true }).fill('Jörg');
  await form.getByRole('checkbox', { name: 'Use a specific prefix', exact: true }).check();
  await form.getByRole('textbox', { name: 'Invitation pickup prefix', exact: true }).fill('VIP-');
  await form.getByRole('button', { name: 'Create invitation', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Copy link', exact: true })
    .getByRole('button', { name: 'Close', exact: true })
    .click();
  const inviteRow = page.getByRole('row').filter({ hasText: 'Service test' });
  await expect(inviteRow).toContainText('Jörg');
  const invitation = (await (await page.request.get('/api/v1/admin/invitations')).json()).find(
    (i: any) => i.label === 'Service test',
  );
  const guestContext = await browser.newContext();
  await guestContext.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const guest = await guestContext.newPage();
  await guest.goto(invitation.url);
  await expect(guest.locator('.guest-greeting')).toHaveText(
    /Good (morning|afternoon|evening), Jörg!/,
  );
  await guest.getByRole('button', { name: 'Espresso', exact: true }).first().click();
  const picker = guest.getByRole('dialog');
  await expect(picker.getByRole('radio', { name: /Oat milk/ })).toBeDisabled();
  await expect(picker.getByRole('radio', { name: /Regular milk/ })).toBeChecked();
  await picker.getByRole('button', { name: 'Add to order' }).click();
  await guest.locator('.desktop-basket').getByRole('button', { name: 'Review order' }).click();
  await settings(page, { isOpen: false });
  await expect(guest.getByRole('dialog')).toHaveCount(0);
  await expect(guest.locator('.ordering-paused-placeholder')).toContainText(
    'The café is taking a break.',
  );
  await expect(guest.locator('.desktop-basket')).not.toBeVisible();
  expect(
    await guest.evaluate(() => JSON.parse(localStorage.getItem('duckling.cart')!).lines),
  ).toEqual([]);
  const reviewOrder = guest
    .locator('.desktop-basket')
    .getByRole('button', { name: 'Review order' });
  await settings(page, { isOpen: true });
  await guest.getByRole('button', { name: 'Espresso', exact: true }).first().click();
  await guest.getByRole('dialog').getByRole('button', { name: 'Add to order' }).click();
  await expect(reviewOrder).toBeEnabled();
  await reviewOrder.click();
  await guest.getByRole('button', { name: 'Place order', exact: true }).click();
  await expect(guest).toHaveURL(/\/track#/);
  await expect(guest.locator('.pickup-code')).toHaveText('VIP-00');
  const order = await (
    await guest.request.get('/api/v1/tracking', {
      headers: { 'x-order-token': new URL(guest.url()).hash.slice(1) },
    })
  ).json();
  expect(order.orderNumber).toMatch(/^\d{14}-VIP-00$/);
  await expect(guest.locator('.order-reference')).toContainText(order.orderNumber);
  await expect(inviteRow).toContainText('1');
  await transition(page, order.id, 'accepted');
  await transition(page, order.id, 'preparing');
  await expect(guest.getByRole('timer')).toHaveText(/~ \d+ min/);
  await expect(guest.getByRole('timer')).not.toContainText(':');
  await guest.getByRole('link', { name: 'Open receipt' }).click();
  await expect(guest.locator('.receipt h1')).toHaveText('VIP-00');
  await expect(guest.locator('.receipt .order-reference')).toContainText(order.orderNumber);
  await inviteRow.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Display name', { exact: true }).fill('');
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await guest.goto('/');
  await expect(guest.locator('.guest-greeting')).toHaveCount(0);
  await guestContext.close();
});

test('city codes, nonlinear tracking, pickup reminders, quiet ready/collected staff actions and transient toasts', async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  await owner(page);
  const current = await (await page.request.get('/api/v1/admin/settings')).json();
  await settings(page, {
    detailedPreparation: false,
    isOpen: true,
    serviceTargetSeconds: 10,
    pickup: { ...current.pickup, mode: 'phrases', phraseList: 'cities', phraseLocale: 'en' },
  });
  const p = await espresso(page);
  const operations = await page.context().newPage();
  await operations.addInitScript(() => {
    const Base = window.AudioContext;
    (window as any).__notes = [];
    (window as any).AudioContext = class extends Base {
      createOscillator() {
        const node = super.createOscillator();
        (window as any).__notes.push(node);
        return node;
      }
    };
  });
  await operations.goto('/operations/');
  await operations
    .getByRole('button', { name: 'Neue Bestellung', exact: true })
    .click({ timeout: 45000 });
  const result = await create(page, p);
  expect(result.order.pickupCode).toMatch(/^[\p{L} .'-]+$/u);
  expect(result.order.orderNumber).toMatch(/^\d{14}-.+/);
  await expect(operations.getByText(/Neue Bestellung eingegangen/).first()).toBeVisible();
  await expect(operations.getByText(/Neue Bestellung eingegangen/).first()).not.toBeVisible({
    timeout: 7000,
  });
  await operations.getByRole('button', { name: 'Bestellungen', exact: true }).click();
  await expect(operations.getByLabel(result.order.orderNumber, { exact: false })).toBeVisible();
  await expect
    .poll(
      () =>
        operations.evaluate(() =>
          (window as any).__notes.some(
            (node: OscillatorNode) => Math.round(node.frequency.value) === 784,
          ),
        ),
      { timeout: 12000 },
    )
    .toBeTruthy();
  await expect
    .poll(
      () =>
        operations.evaluate(() =>
          (window as any).__notes.some((node: OscillatorNode) => node.frequency.value === 880),
        ),
      { timeout: 16000 },
    )
    .toBeTruthy();
  const guestContext = await browser.newContext();
  await guestContext.addInitScript(() => {
    localStorage.setItem('duckling.locale', 'en');
    const Base = window.AudioContext;
    (window as any).__chimes = 0;
    (window as any).AudioContext = class extends Base {
      createOscillator() {
        (window as any).__chimes++;
        return super.createOscillator();
      }
    };
  });
  const tracker = await guestContext.newPage();
  await tracker.goto(`/track#${result.trackingToken}`);
  const soundControl = tracker.locator('.tracker-sound');
  await expect(soundControl).toBeVisible();
  if ((await soundControl.getAttribute('aria-pressed')) !== 'true') await soundControl.click();
  await expect(soundControl).toHaveAttribute('aria-pressed', 'true');
  await expect(tracker.getByRole('timer')).toContainText('continuing');
  const ring = tracker.getByRole('progressbar');
  await expect(ring).toBeVisible();
  const initial = await ring.getAttribute('aria-valuenow');
  expect(Number(initial)).toBeLessThan(100);
  await tracker.clock.install();
  await tracker.clock.fastForward(120000);
  await expect(ring).toHaveAttribute('aria-valuenow', /^(8\d|90)$/);
  const staffBefore = await operations.evaluate(() => (window as any).__notes.length);
  await transition(page, result.order.id, 'ready');
  await expect(
    tracker.getByRole('heading', { name: 'Ready for pickup', exact: true }),
  ).toBeVisible();
  await expect.poll(() => tracker.evaluate(() => (window as any).__chimes)).toBe(3);
  await expect(operations.getByLabel('Abholbereit', { exact: false }).first()).toBeVisible();
  expect(await operations.evaluate(() => (window as any).__notes.length)).toBe(staffBefore);
  await tracker.clock.fastForward(25000);
  await expect.poll(() => tracker.evaluate(() => (window as any).__chimes)).toBe(6);
  await operations.getByRole('button', { name: 'Gastraumanzeige', exact: true }).click();
  await expect(operations.getByText(result.order.pickupCode, { exact: true })).toBeVisible();
  await expect(operations.getByText(result.order.orderNumber, { exact: true })).toHaveCount(0);
  await transition(page, result.order.id, 'completed');
  await expect(tracker.getByRole('heading', { name: 'Collected', exact: true })).toBeVisible();
  await tracker.clock.fastForward(30000);
  expect(await tracker.evaluate(() => (window as any).__chimes)).toBe(6);
  expect(await operations.evaluate(() => (window as any).__notes.length)).toBe(staffBefore);
  await guestContext.close();
});
