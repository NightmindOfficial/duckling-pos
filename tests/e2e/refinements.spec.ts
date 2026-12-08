import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import { useOwnerSession } from './helpers/owner';
const protection = { 'x-duckling-request': '1' };
test.use({ actionTimeout: 15000 });
async function english(context: BrowserContext) {
  await context.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
}
async function owner(page: Page) {
  await english(page.context());
  await useOwnerSession(page);
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/admin/);
}
async function invite(page: Page) {
  return await (
    await page.request.post('/api/v1/admin/invitations', {
      headers: protection,
      data: { label: `Refinements ${Date.now()}` },
    })
  ).json();
}
async function settings(page: Page, change: Record<string, unknown>) {
  const current = await (await page.request.get('/api/v1/admin/settings')).json();
  const response = await page.request.put('/api/v1/admin/settings', {
    headers: protection,
    data: { ...current, ...change },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
}
async function order(page: Page) {
  const catalog = await (await page.request.get('/api/v1/catalog')).json();
  const espresso = catalog.products.find((p: any) => p.name === 'Espresso');
  const response = await page.request.post('/api/v1/orders', {
    headers: { ...protection, 'idempotency-key': crypto.randomUUID() },
    data: {
      items: [
        { productId: espresso.id, version: espresso.version, quantity: 1, optionIds: [], note: '' },
      ],
      closedOrderingConfirmed: true,
      note: '',
    },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  return await response.json();
}

test('business logos, theme, receipt preview, schedules and remembered tracking', async ({
  page,
  browser,
}) => {
  await owner(page);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByLabel('Business name', { exact: true }).fill('Café Füchschen');
  await page.getByLabel('Subtitle', { exact: true }).fill('Kaffee & Gesellschaft');
  await page.getByLabel('Full logo', { exact: true }).setInputFiles({
    name: 'test-cafe.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 48"><rect width="160" height="48" fill="#204f40"/><text x="12" y="30" fill="white" font-size="22">Test Café</text></svg>',
    ),
  });
  await page
    .getByRole('dialog', { name: 'Choose image focus' })
    .getByRole('button', { name: 'Use original', exact: true })
    .click();
  await expect(page.locator('.logo-stage img')).toHaveCount(1);
  await page.getByLabel('Small logo (optional)', { exact: true }).setInputFiles({
    name: 'test-symbol.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><circle cx="24" cy="24" r="20" fill="#204f40"/></svg>',
    ),
  });
  const cropper = page.getByRole('dialog', { name: 'Choose image focus' });
  const zoom = cropper.getByRole('slider', { name: 'Zoom', exact: true });
  await zoom.focus();
  for (let i = 0; i < 5; i++) await zoom.press('ArrowRight');
  await expect(zoom).toHaveValue('1.25');
  await cropper.getByRole('button', { name: 'Use crop', exact: true }).click();
  await expect(cropper).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Save settings', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Save settings', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Appearance', exact: true }).click();
  await page.getByLabel('Theme colour').fill('#204f40');
  await page.getByLabel('Theme colour').fill('#694f78');
  await page.getByRole('button', { name: 'Save settings', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(page.locator('.primary').first()).toHaveCSS('background-color', 'rgb(105, 79, 120)');
  await page.getByRole('button', { name: 'Order acceptance', exact: true }).click();
  await page.getByLabel('Acceptance mode').selectOption('schedule');
  await page.getByRole('button', { name: 'Add time period' }).click();
  await page.getByLabel('Days 1', { exact: true }).selectOption('1');
  await page.getByLabel('From 1', { exact: true }).fill('09:00');
  await page.getByLabel('Until 1', { exact: true }).fill('18:00');
  await page.getByRole('button', { name: 'Save settings', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Receipts', exact: true }).click();
  await page.getByRole('combobox', { name: 'Receipt logo', exact: true }).selectOption('small');
  await page.getByLabel('Paper width').selectOption('58');
  await page.getByLabel('Footer text').fill('Danke & bis bald!');
  await expect(page.locator('.receipt-preview')).toContainText('Danke & bis bald!');
  await page.getByRole('button', { name: 'Save settings', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: 'test-results/settings-receipt.png', fullPage: true });
  const data = await (await page.request.get('/api/v1/admin/settings')).json();
  expect(data.logo).toMatch(/\.svg$/);
  expect(data.smallLogo).toMatch(/\.svg$/);
  expect((await page.request.get(data.logo)).ok()).toBeTruthy();
  const croppedSvg = await (await page.request.get(data.smallLogo)).text();
  const viewBox = croppedSvg
    .match(/viewBox="([^"]+)"/)![1]!
    .split(/\s+/)
    .map(Number);
  expect(viewBox[2]).toBeLessThan(48);
  expect(viewBox[3]).toBeLessThan(48);
  const invitation = await invite(page),
    guestContext = await browser.newContext();
  await english(guestContext);
  const guest = await guestContext.newPage();
  await guest.goto(invitation.url);
  await expect(guest.getByRole('button', { name: 'Espresso', exact: true }).first()).toBeVisible();
  await guest.getByRole('button', { name: 'Opening hours' }).click();
  await expect(guest.getByRole('dialog')).toContainText('09:00–18:00');
  await guest.getByRole('button', { name: 'Close', exact: true }).click();
  // Use manual acceptance for the edit/tracking flow regardless of the test's current weekday.
  await settings(page, { acceptanceMode: 'manual' });
  await guest.getByRole('button', { name: 'Espresso', exact: true }).first().click();
  await guest.getByRole('dialog').getByRole('button', { name: 'Add to order' }).click();
  await guest.locator('.desktop-basket').getByRole('button', { name: 'Review order' }).click();
  await guest.getByRole('dialog').getByRole('button', { name: 'Place order' }).click();
  await expect(guest.getByRole('heading', { name: 'Awaiting acceptance' })).toBeVisible();
  const tracking = guest.url();
  await expect(guest.getByRole('link', { name: 'Order again' })).not.toHaveAttribute(
    'target',
    '_blank',
  );
  await guest.goto('/');
  await guest.getByRole('button', { name: /Your active orders/ }).click();
  await expect(guest.locator('.active-orders-panel')).toContainText('Waiting for acceptance');
  await guest.goto(tracking);
  await guest.getByRole('link', { name: 'Open receipt' }).click();
  await expect(guest.locator('.receipt')).toContainText('Danke & bis bald!');
  await expect(guest.locator('.receipt img')).toHaveAttribute('src', data.smallLogo);
  await guest.screenshot({ path: 'test-results/receipt-custom.png', fullPage: true });
  await guestContext.close();
});

test('Unicode team names, PIN login in admin and Flutter, avatar logout and POS availability', async ({
  page,
  browser,
}) => {
  await owner(page);
  await page.getByRole('button', { name: 'Team', exact: true }).click();
  await page.getByLabel('Username', { exact: true }).fill('Mäx Müller');
  await page.getByLabel('Password', { exact: true }).fill('staff-password-123');
  await page.getByRole('combobox', { name: 'Role', exact: true }).selectOption('barista');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  const row = page
    .getByRole('row')
    .filter({ has: page.getByRole('cell', { name: 'Mäx Müller', exact: false }) });
  await row.getByRole('button', { name: 'Set PIN' }).click();
  await page.getByLabel('Your 6-digit PIN').fill('483726');
  await page.getByRole('button', { name: 'Save PIN' }).click();
  await expect(row.getByRole('button', { name: 'Change PIN' })).toBeVisible();
  const users = await (await page.request.get('/api/v1/admin/users')).json();
  const admin = users.find((u: any) => u.username === 'owner');
  await page.request.put(`/api/v1/admin/users/${admin.id}/pin`, {
    headers: protection,
    data: { pin: '581947' },
  });
  await page.locator('.account-menu summary').click();
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.getByRole('button', { name: 'Quick PIN login' }).click();
  for (const [i, digit] of [...'581947'].entries())
    await page.getByLabel(`PIN digit ${i + 1}`, { exact: true }).fill(digit);
  await expect(page).toHaveURL(/\/admin/);
  const staffContext = await browser.newContext({ viewport: { width: 1024, height: 768 } });
  const staff = await staffContext.newPage();
  await staff.goto('/operations/');
  await staff
    .getByRole('radio', { name: 'PIN-Schnellanmeldung', exact: true })
    .click({ timeout: 45000 });
  await staff.screenshot({ path: 'test-results/pin-login.png', fullPage: true });
  for (const digit of '483726')
    await staff.getByRole('button', { name: digit, exact: true }).click();
  await expect(staff.getByRole('button', { name: /^Konto Mäx Müller/ })).toBeVisible();
  await staff.getByRole('button', { name: 'Verfügbarkeit', exact: true }).click();
  await staff.getByRole('button', { name: 'Espresso', exact: true }).click();
  await expect
    .poll(async () => {
      const cat = await (await page.request.get('/api/v1/catalog')).json();
      return cat.products.find((p: any) => p.name === 'Espresso').available;
    })
    .toBe(false);
  await staff.screenshot({ path: 'test-results/pos-availability.png', fullPage: true });
  await staff.getByRole('button', { name: 'Espresso', exact: true }).click();
  await staff.getByRole('button', { name: 'Verfügbarkeit', exact: true }).click();
  await staff.getByRole('button', { name: /^Konto/ }).hover();
  const signOut = staff.getByRole('button', { name: 'Abmelden', exact: true });
  await signOut.focus();
  await signOut.press('Enter');
  await expect(staff.getByRole('radio', { name: 'Passwort', exact: true })).toBeVisible();
  await staffContext.close();
});

test('pending guest edits lock staff actions, audio runs, visual alert appears and revoked invitations disappear', async ({
  page,
  browser,
}) => {
  await owner(page);
  await settings(page, {
    acceptanceMode: 'manual',
    isOpen: true,
    detailedPreparation: false,
    locale: 'de',
  });
  const active = await (await page.request.get('/api/v1/orders')).json();
  for (const o of active)
    await page.request.post(`/api/v1/orders/${o.id}/status`, {
      headers: protection,
      data: { version: o.version, status: 'cancelled' },
    });
  const invitation = await invite(page),
    guestContext = await browser.newContext();
  await english(guestContext);
  const guest = await guestContext.newPage();
  await guest.goto(invitation.url);
  await expect(guest.getByRole('button', { name: 'Espresso', exact: true }).first()).toBeVisible();
  const created = await order(guest);
  await guest.goto(`/track#${created.trackingToken}`);
  const operations = await page.context().newPage();
  await operations.addInitScript(() => {
    (window as any).__didGesture = false;
    window.addEventListener(
      'pointerdown',
      () => {
        (window as any).__didGesture = true;
      },
      { capture: true },
    );
    const Base = window.AudioContext;
    (window as any).__audioContexts = [];
    (window as any).__chimeStarts = 0;
    (window as any).AudioContext = class extends Base {
      constructor(...args: any[]) {
        super(...args);
        (window as any).__audioContexts.push(this);
      }
      forcedLocked = true;
      get state() {
        return this.forcedLocked ? 'suspended' : super.state;
      }
      async resume() {
        await super.resume();
        if ((window as any).__didGesture) this.forcedLocked = false;
      }
      createOscillator() {
        (window as any).__chimeStarts++;
        return super.createOscillator();
      }
    };
  });
  await operations.goto('/operations/#/orders');
  const enableSound = operations.getByRole('button', { name: 'Ton freigeben', exact: true });
  await expect(enableSound).toBeVisible({ timeout: 45000 });
  await enableSound.hover();
  await operations.mouse.down();
  // Audio can unlock and repaint the button while the original press is held.
  await expect(operations.getByRole('button', { name: 'Ton an', exact: true })).toBeVisible();
  await operations.mouse.up();
  await expect
    .poll(() => operations.evaluate(() => localStorage.getItem('flutter.duckling.soundEnabled')))
    .toBe('true');
  await expect(operations.getByRole('button', { name: 'Ton an', exact: true })).toBeVisible();
  expect(
    await operations.evaluate(() =>
      (window as any).__audioContexts.some((context: AudioContext) => context.state === 'running'),
    ),
  ).toBeTruthy();
  const initialChimes = await operations.evaluate(() => (window as any).__chimeStarts);
  await guest.getByRole('button', { name: 'Edit order', exact: true }).click();
  await expect(guest.getByRole('dialog')).toContainText('Your order is reserved while you edit.');
  await expect(operations.getByRole('button', { name: 'Annehmen', exact: true })).toBeDisabled();
  await guest.getByLabel('Quantity', { exact: true }).fill('2');
  await guest.getByLabel('Order note', { exact: true }).fill('Bitte zusammen servieren.');
  await guest.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(guest.getByRole('dialog')).toHaveCount(0);
  await expect(operations.getByText(/Neue oder geänderte Bestellung/).first()).toBeVisible();
  await expect
    .poll(() => operations.evaluate(() => (window as any).__chimeStarts))
    .toBeGreaterThanOrEqual(initialChimes + 3);
  await expect(operations.getByRole('button', { name: 'Annehmen', exact: true })).toBeEnabled();
  await operations.getByRole('button', { name: 'Annehmen', exact: true }).click();
  await expect(guest.getByRole('button', { name: 'Add more', exact: true })).toBeEnabled();
  await expect(guest.getByRole('heading', { name: 'In preparation', exact: true })).toBeVisible();
  await operations.screenshot({ path: 'test-results/kitchen-alert.png', fullPage: true });
  await operations.getByRole('button', { name: 'Neue Bestellung', exact: true }).click();
  await order(guest);
  await expect(operations.getByText(/Neue Bestellung eingegangen/).first()).toBeVisible();
  await page.request.delete(`/api/v1/admin/invitations/${invitation.id}`, { headers: protection });
  await guest.goto(invitation.url);
  await expect(guest.getByRole('heading', { name: 'Invalid invitation' })).toBeVisible();
  const listed = await (await page.request.get('/api/v1/admin/invitations')).json();
  expect(listed.some((i: any) => i.id === invitation.id)).toBe(false);
  await guestContext.close();
});

test('day-group rules reject overlaps and pickup remains readable from phone to 4K', async ({
  page,
  browser,
}) => {
  await owner(page);
  // Give this intensive settings/display scenario its own session request budget.
  // The dedicated PIN route also keeps the password-login IP limit intact.
  const members = await (await page.request.get('/api/v1/admin/users')).json();
  const account = members.find((member: any) => member.username === 'owner');
  const pin = await page.request.put(`/api/v1/admin/users/${account.id}/pin`, {
    headers: protection,
    data: { pin: '926405' },
  });
  expect(pin.ok(), await pin.text()).toBeTruthy();
  const login = await page.request.post('/api/v1/login/pin', {
    headers: protection,
    data: { pin: '926405' },
  });
  expect(login.ok(), await login.text()).toBeTruthy();
  await settings(page, {
    acceptanceMode: 'schedule',
    acceptanceSchedule: [],
    outsideSchedule: 'closed',
  });
  await page.reload();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Order acceptance', exact: true }).click();
  await page.getByRole('button', { name: 'Add time period' }).click();
  await page.getByLabel('Days 1', { exact: true }).selectOption('1,2,3,4,5');
  await page.getByLabel('From 1', { exact: true }).fill('09:00');
  await page.getByLabel('Until 1', { exact: true }).fill('12:00');
  await page.getByRole('button', { name: 'Add time period' }).click();
  await page.getByLabel('Days 2', { exact: true }).selectOption('5,6,0');
  await page.getByLabel('From 2', { exact: true }).fill('11:00');
  await page.getByLabel('Until 2', { exact: true }).fill('18:00');
  await page.getByLabel('During this period 2', { exact: true }).selectOption('manual');
  await expect(
    page.getByText('This period overlaps another period. Adjust the days or times.').first(),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Business details', exact: true }).click();
  await page.getByRole('button', { name: 'Save settings', exact: true }).click();
  await expect(page.locator('.settings-form .error-box')).toContainText('Opening hours overlap');
  await page.getByLabel('Days 2', { exact: true }).selectOption('6,0');
  await page.getByRole('button', { name: 'Save settings', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: 'test-results/settings-hours.png', fullPage: true });
  const active = await (await page.request.get('/api/v1/orders')).json();
  for (const item of active)
    await page.request.post(`/api/v1/orders/${item.id}/status`, {
      headers: protection,
      data: { version: item.version, status: 'cancelled' },
    });
  const created = await order(page);
  const pair = await (
    await page.request.post('/api/v1/admin/displays', { headers: protection })
  ).json();
  const displayContext = await browser.newContext({ viewport: { width: 360, height: 800 } });
  const display = await displayContext.newPage();
  const errors: string[] = [];
  display.on('pageerror', (error) => errors.push(error.message));
  await display.goto(pair.url);
  await expect(display.getByText('Achte auf deinen Abholcode.', { exact: true })).toBeVisible({
    timeout: 45000,
  });
  await expect(display.getByText('Hier ist noch alles ruhig.', { exact: true })).toHaveCount(0);
  await expect(display.getByText('Nothing here yet.', { exact: true })).toHaveCount(0);
  await display.screenshot({ path: 'test-results/pickup-mobile.png', fullPage: true });
  const titleBefore = await display
    .getByText('Achte auf deinen Abholcode.', { exact: true })
    .boundingBox();
  const response = await page.request.post(`/api/v1/orders/${created.order.id}/status`, {
    headers: protection,
    data: { version: created.order.version, status: 'ready' },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  await expect(display.getByText(created.order.pickupCode, { exact: true })).toBeVisible();
  expect(
    (await display.getByText('Achte auf deinen Abholcode.', { exact: true }).boundingBox())!.y,
  ).toBe(titleBefore!.y);
  await display.setViewportSize({ width: 3840, height: 2160 });
  await display.screenshot({ path: 'test-results/pickup-4k.png', fullPage: true });
  expect(errors).toEqual([]);
  await displayContext.close();
});
