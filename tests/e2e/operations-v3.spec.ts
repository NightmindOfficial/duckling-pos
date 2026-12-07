import { test, expect, type Page } from '@playwright/test';
import { useOwnerSession } from './helpers/owner';

const headers = { 'x-duckling-request': '1' };
async function owner(page: Page) {
  await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  await useOwnerSession(page);
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/admin/);
}
async function settings(page: Page, patch: object) {
  const current = await (await page.request.get('/api/v1/admin/settings')).json();
  const response = await page.request.put('/api/v1/admin/settings', {
    headers,
    data: { ...current, ...patch },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
}
async function product(page: Page, patch: object) {
  const catalog = await (await page.request.get('/api/v1/catalog')).json();
  const espresso = catalog.products.find((p: any) => p.name === 'Espresso');
  const { id, version, ...data } = espresso;
  const response = await page.request.put(`/api/v1/admin/products/${id}`, {
    headers,
    data: { ...data, ...patch },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  return await response.json();
}
async function create(page: Page, p: any, quantity = 1) {
  const response = await page.request.post('/api/v1/orders', {
    headers: { ...headers, 'idempotency-key': crypto.randomUUID() },
    data: {
      items: [{ productId: p.id, version: p.version, quantity, optionIds: [], note: '' }],
      note: '',
    },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  return response.json();
}
async function transition(page: Page, id: string, status: string) {
  const current = await (await page.request.get(`/api/v1/orders/${id}`)).json();
  const response = await page.request.post(`/api/v1/orders/${id}/status`, {
    headers,
    data: { version: current.version, status },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  return response.json();
}
async function clear(page: Page) {
  const active = await (await page.request.get('/api/v1/orders')).json();
  for (const o of active) await transition(page, o.id, 'cancelled');
}

test('tracking-only editing, queue locks, preparation ring and semantic colours', async ({
  page,
  browser,
}) => {
  await owner(page);
  await expect(page).toHaveTitle(/^Admin Interface/);
  await clear(page);
  await settings(page, {
    acceptanceMode: 'manual',
    detailedPreparation: true,
    isOpen: true,
    accentColor: '#694f78',
    serviceTargetSeconds: 90,
  });
  const p = await product(page, { groups: [], available: true });
  const invitation = await (
    await page.request.post('/api/v1/admin/invitations', { headers, data: { label: 'V3 editing' } })
  ).json();
  const guestContext = await browser.newContext();
  const guest = await guestContext.newPage();
  await guest.goto(invitation.url);
  await expect(guest.getByRole('button', { name: 'Espresso', exact: true }).first()).toBeVisible();
  const created = await create(guest, p);
  const context = await browser.newContext();
  await context.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const tracker = await context.newPage();
  await tracker.goto(`/track#${created.trackingToken}`);
  await tracker.getByRole('button', { name: 'Edit order', exact: true }).click();
  await tracker.getByLabel('Quantity', { exact: true }).fill('2');
  const locked = await (await page.request.get(`/api/v1/orders/${created.order.id}`)).json();
  expect(locked.editingUntil).toBeTruthy();
  const blocked = await page.request.post(`/api/v1/orders/${created.order.id}/status`, {
    headers,
    data: { version: locked.version, status: 'accepted' },
  });
  expect((await blocked.json()).code).toBe('ORDER_EDITING');
  await tracker.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(tracker.getByRole('dialog')).toHaveCount(0);
  const editedEstimate = (
    await (await page.request.get(`/api/v1/orders/${created.order.id}`)).json()
  ).preparationSeconds;
  expect(editedEstimate).toBeGreaterThan(created.order.preparationSeconds);
  expect(editedEstimate).toBeLessThan(created.order.preparationSeconds * 2);
  await transition(page, created.order.id, 'accepted');
  await tracker.getByRole('button', { name: 'Edit order', exact: true }).click();
  await tracker.getByLabel('Order note', { exact: true }).fill('Auch wartend bearbeitbar');
  await tracker.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(tracker.getByRole('dialog')).toHaveCount(0);
  await transition(page, created.order.id, 'preparing');
  await expect(tracker.getByRole('progressbar')).toBeVisible();
  await expect(tracker.locator('.tracker-layer.visible')).toHaveCSS('opacity', '1');
  await expect(tracker.getByRole('timer')).toContainText(/~ \d+ min/);
  await expect(tracker.getByRole('button', { name: 'Add more', exact: true })).toBeEnabled();
  await tracker.screenshot({ path: 'test-results/tracking-timer.png', fullPage: true });
  await transition(page, created.order.id, 'ready');
  await expect(tracker.locator('.tracker-art-ready')).toHaveCSS('color', 'rgb(36, 98, 66)');
  await expect(tracker.locator('.tracker-layer.visible')).toHaveCount(1);
  await transition(page, created.order.id, 'completed');
  await expect(tracker.locator('.tracking-card h2')).toHaveCSS('color', 'rgb(36, 98, 66)');
  const noEstimate = await product(page, {});
  const second = await create(guest, noEstimate);
  await transition(page, second.order.id, 'accepted');
  await transition(page, second.order.id, 'preparing');
  await tracker.goto(`/track#${second.trackingToken}`);
  await expect(tracker.getByRole('heading', { name: 'In preparation', exact: true })).toBeVisible();
  await expect(tracker.getByRole('progressbar')).toBeVisible();
  await transition(page, second.order.id, 'cancelled');
  await expect(tracker.locator('.tracking-card h2')).toHaveCSS('color', 'rgb(150, 60, 52)');
  await context.close();
  await guestContext.close();
});

test('grid drag ordering, optional defaults and numbered archive pages', async ({ page }) => {
  test.setTimeout(120000);
  await owner(page);
  await clear(page);
  await settings(page, {
    acceptanceMode: 'manual',
    detailedPreparation: false,
    serviceTargetSeconds: 8,
  });
  await page.getByRole('button', { name: 'Products', exact: true }).click();
  const first = page.locator('.admin-product').nth(0),
    second = page.locator('.admin-product').nth(1);
  const firstId = await first.getAttribute('data-product-id'),
    secondId = await second.getAttribute('data-product-id');
  const a = await first.locator('.product-drag-handle').boundingBox(),
    b = await second.locator('.product-drag-handle').boundingBox();
  await page.mouse.move(a!.x + 20, a!.y + 20);
  await page.mouse.down();
  await page.mouse.move(b!.x + 20, b!.y + 20, { steps: 8 });
  await page.mouse.up();
  await expect
    .poll(async () => {
      const catalog = await (await page.request.get('/api/v1/catalog')).json();
      return catalog.products
        .sort((a: any, b: any) => a.sort - b.sort)
        .slice(0, 2)
        .map((p: any) => p.id);
    })
    .toEqual([secondId, firstId]);
  const p = await product(page, {
    groups: [
      {
        id: 'extras-v3',
        name: 'Extras',
        min: 0,
        max: 2,
        options: [
          { id: 'a-v3', name: 'Extra A', price: 0, defaultActive: true },
          { id: 'b-v3', name: 'Extra B', price: 0, defaultActive: true },
        ],
      },
    ],
  });
  await page.reload();
  await page.getByRole('button', { name: 'Products', exact: true }).click();
  const espresso = page
    .locator('.admin-product')
    .filter({ has: page.getByRole('heading', { name: 'Espresso', exact: true }) });
  await espresso.getByRole('button', { name: 'Edit product' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Options/ })
    .click();
  await expect(page.getByLabel('Preparation time (seconds, optional)')).toHaveCount(0);
  await expect(page.getByLabel('Default active')).toHaveCount(2);
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/admin-menu-v3.png', fullPage: true });
  // Use two checkout sessions so the intentional 20/minute checkout limit remains enforced.
  const current = await product(page, { groups: [] });
  const context = page.context();
  await page.close();
  for (let i = 0; i < 32; i++) {
    if (i === 16)
      await page.request.post('/api/v1/login', {
        headers,
        data: { username: 'owner', password: 'duckling-e2e-password-123' },
      });
    const result = await create(page, current);
    await transition(page, result.order.id, 'cancelled');
  }
  const archive = await context.newPage();
  await archive.goto('/admin');
  await archive.getByRole('button', { name: 'History', exact: true }).click();
  await expect(archive.locator('tbody tr')).toHaveCount(25);
  await archive.getByRole('combobox', { name: 'Entries per page', exact: true }).selectOption('10');
  await expect(archive.locator('tbody tr')).toHaveCount(10);
  const firstRow = await archive.locator('tbody tr').first().textContent();
  await archive.getByRole('button', { name: 'Next page', exact: true }).click();
  await expect(archive.locator('tbody tr')).toHaveCount(10);
  await expect(archive.locator('tbody tr').first()).not.toHaveText(firstRow!);
  expect(p.groups[0].options.every((o: any) => o.defaultActive)).toBe(true);
});

test('physical PIN autosubmit, distinct audio, countdown urgency, tracking link, pairing and immersive display', async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  await owner(page);
  await clear(page);
  await settings(page, {
    acceptanceMode: 'manual',
    detailedPreparation: false,
    serviceTargetSeconds: 8,
  });
  const users = await (await page.request.get('/api/v1/admin/users')).json(),
    user = users.find((u: any) => u.username === 'owner');
  await page.request.put(`/api/v1/admin/users/${user.id}/pin`, {
    headers,
    data: { pin: '648392' },
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const ops = await context.newPage();
  await ops.addInitScript(() => {
    const Base = window.AudioContext;
    (window as any).__notes = [];
    (window as any).AudioContext = class extends Base {
      createOscillator() {
        const oscillator = super.createOscillator();
        (window as any).__notes.push(oscillator);
        return oscillator;
      }
    };
  });
  await ops.goto('/operations/');
  await ops
    .getByRole('radio', { name: 'PIN-Schnellanmeldung', exact: true })
    .click({ timeout: 45000 });
  await expect(ops.getByRole('radio', { name: 'PIN-Schnellanmeldung', exact: true })).toBeChecked();
  await expect(ops.getByRole('button', { name: '1', exact: true })).toBeVisible();
  await ops.keyboard.type('648392', { delay: 100 });
  await expect(ops.getByRole('button', { name: /^Konto owner/ })).toBeVisible();
  await expect(ops).toHaveTitle(/^Operations/);
  await ops.getByRole('button', { name: 'Bestellungen', exact: true }).click();
  const p = await product(page, { groups: [] });
  const result = await create(page, p);
  await expect(ops.getByRole('button', { name: 'Tracking öffnen', exact: true })).toBeVisible();
  const [tracking] = await Promise.all([
    context.waitForEvent('page'),
    ops.getByRole('button', { name: 'Tracking öffnen', exact: true }).click(),
  ]);
  await expect(tracking).toHaveURL(/\/track#/);
  await ops.bringToFront();
  await ops.mouse.move(0, 0);
  await expect(ops.getByRole('group', { name: /Voraussichtlich noch.*-00:/ }).first()).toBeVisible({
    timeout: 20000,
  });
  await ops.screenshot({ path: 'test-results/pos-timer-overdue.png', fullPage: true });
  await expect.poll(() => ops.evaluate(() => (window as any).__notes.length)).toBeGreaterThan(0);
  const before = await ops.evaluate(() => (window as any).__notes.length);
  await transition(page, result.order.id, 'cancelled');
  await expect
    .poll(() => ops.evaluate(() => (window as any).__notes.length))
    .toBeGreaterThan(before);
  const notes = await ops.evaluate(() =>
    (window as any).__notes.slice(-3).map((o: OscillatorNode) => o.frequency.value),
  );
  expect(notes).toEqual([523.25, 392, 261.6300048828125]);
  await ops.getByRole('button', { name: 'Gastraumanzeige', exact: true }).click();
  await ops.getByRole('button', { name: 'Anzeige koppeln', exact: true }).click();
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await ops.getByRole('button', { name: 'Link kopieren', exact: true }).click();
  await expect(ops.getByRole('button', { name: 'Kopiert', exact: true })).toBeVisible();
  const pairing = await ops.evaluate(() => navigator.clipboard.readText());
  expect(pairing).toMatch(/\/operations\/#\/pair\//);
  const pairedContext = await browser.newContext();
  const paired = await pairedContext.newPage();
  await paired.goto(pairing);
  await expect(paired.getByRole('button', { name: 'Vollbild', exact: true })).toBeVisible({
    timeout: 45000,
  });
  await expect(paired.getByRole('button', { name: 'Neue Bestellung', exact: true })).toHaveCount(0);
  await pairedContext.close();
  await ops.bringToFront();
  await ops.getByRole('button', { name: 'Schließen', exact: true }).click();
  await ops.getByRole('button', { name: 'Vollbild', exact: true }).click();
  await expect.poll(() => ops.evaluate(() => document.fullscreenElement !== null)).toBe(true);
  await expect(ops.getByRole('button', { name: 'Neue Bestellung', exact: true })).toHaveCount(0);
  await ops.screenshot({ path: 'test-results/pickup-immersive.png', fullPage: true });
  await ops.evaluate(() => document.exitFullscreen());
  await expect(ops.getByRole('button', { name: 'Neue Bestellung', exact: true })).toBeVisible();
  await context.close();
});

test('connection dialogs recover across admin, guest, tracking and Flutter without discarding input', async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  await owner(page);
  await clear(page);
  await settings(page, { acceptanceMode: 'manual', isOpen: true });
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByLabel('Subtitle', { exact: true }).fill('Noch nicht gespeichert');
  const p = await product(page, { groups: [] });
  const result = await create(page, p);
  const ops = await page.context().newPage();
  await ops.goto('/operations/');
  await expect(ops.getByRole('button', { name: 'Espresso', exact: true })).toBeVisible({
    timeout: 45000,
  });
  const tracker = await page.context().newPage();
  await tracker.goto(`/track#${result.trackingToken}`);
  await expect(tracker.locator('.tracking-card')).toBeVisible();
  await page.context().setOffline(true);
  // Network emulation does not reliably notify background tabs. Exercise the real event handlers.
  for (const screen of [page, tracker, ops])
    await screen.evaluate(() => window.dispatchEvent(new Event('offline')));
  await expect(page.getByRole('dialog', { name: 'Connection interrupted' })).toBeVisible({
    timeout: 25000,
  });
  await expect(tracker.getByRole('dialog', { name: 'Connection interrupted' })).toBeVisible({
    timeout: 25000,
  });
  await expect(ops.getByText(/^(Verbindung unterbrochen|Connection interrupted)/)).toBeVisible({
    timeout: 25000,
  });
  await page.screenshot({ path: 'test-results/connection-dialog.png', fullPage: true });
  await page.context().setOffline(false);
  for (const screen of [page, tracker, ops])
    await screen.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.getByRole('dialog', { name: 'Connection interrupted' })).not.toBeVisible({
    timeout: 20000,
  });
  await expect(ops.getByText(/^(Verbindung unterbrochen|Connection interrupted)/)).not.toBeVisible({
    timeout: 20000,
  });
  await expect(page.getByLabel('Subtitle', { exact: true })).toHaveValue('Noch nicht gespeichert');
  const invitation = await (
    await page.request.post('/api/v1/admin/invitations', {
      headers,
      data: { label: 'Reconnect guest' },
    })
  ).json();
  const guestContext = await browser.newContext();
  await guestContext.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const guest = await guestContext.newPage();
  await guest.goto(invitation.url);
  await guest.getByRole('button', { name: 'Espresso', exact: true }).first().click();
  await guest.getByRole('dialog').getByRole('button', { name: 'Add to order' }).click();
  await guestContext.setOffline(true);
  await guest.evaluate(() => window.dispatchEvent(new Event('offline')));
  await expect(guest.getByRole('dialog', { name: 'Connection interrupted' })).toBeVisible({
    timeout: 25000,
  });
  await guestContext.setOffline(false);
  await guest.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(guest.getByRole('dialog', { name: 'Connection interrupted' })).not.toBeVisible({
    timeout: 20000,
  });
  await expect(guest.locator('.basket')).toContainText('Espresso');
  await guestContext.close();
});
