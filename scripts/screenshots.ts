import { chromium, expect, type BrowserContext, type Page } from '@playwright/test';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createApp } from '../apps/server/src/app.js';
import { seed } from '../tests/fixtures/menu.js';

// Render the built clients with isolated sample data, never the development database.
const root = process.cwd();
const output = path.join(root, 'docs/screenshots/readme');
const data = await mkdtemp(path.join(os.tmpdir(), 'duckling-screenshots-'));
const reservation = createServer();
await new Promise<void>((resolve) => reservation.listen(0, '127.0.0.1', resolve));
const address = reservation.address();
if (!address || typeof address === 'string') throw new Error('No screenshot port');
const origin = `http://127.0.0.1:${address.port}`;
await new Promise<void>((resolve) => reservation.close(() => resolve()));
const { app, store } = await createApp({
  root,
  dataDir: data,
  origin,
  setupCode: 'screenshots-only-not-for-installations',
  scheduledBackups: false,
  rateLimitMax: 10000,
});
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
try {
  seed(store);
  store.settings = {
    ...store.settings,
    name: 'Birch',
    subtitle: '',
    locale: 'en',
    accentColor: '#275e52',
    isOpen: true,
    publicAccessEnabled: true,
    pricesEnabled: true,
    orderMethodsEnabled: true,
    pickupDisplayEnabled: true,
    acceptanceMode: 'manual',
    invitationAcceptance: undefined,
    autoRejectAfterMinutes: 0,
    serviceTargetSeconds: 480,
    detailedPreparation: false,
    display: {
      ...store.settings.display,
      title: 'Order pickup',
      titleEn: 'Order pickup',
      subtitle: 'Watch for your pickup code.',
      subtitleEn: 'Watch for your pickup code.',
      footer: 'Thank you for stopping by.',
      footerEn: 'Thank you for stopping by.',
    },
  };
  for (const product of store.products()) {
    const { id, version, ...input } = product;
    store.sqlite.prepare('UPDATE products SET data=? WHERE id=?').run(
      JSON.stringify({
        ...input,
        signature: ['Flat White', 'Matcha Latte'].includes(product.name),
        highlights: product.name === 'Matcha Latte' ? ['new'] : [],
        tags: product.name === 'Butter Croissant' ? ['vegetarian'] : [],
      }),
      id,
    );
  }
  await app.listen({ host: '127.0.0.1', port: address.port });
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const context = async () => {
    const result = await browser!.newContext({
      baseURL: origin,
      viewport: { width: 1440, height: 960 },
      locale: 'en-GB',
      reducedMotion: 'reduce',
    });
    await result.addInitScript(() => {
      localStorage.setItem('duckling.locale', 'en');
      localStorage.setItem('flutter.duckling.language', JSON.stringify('en'));
    });
    return result;
  };
  const owner = await context();
  async function request(client: BrowserContext, route: string, body: object, method = 'POST') {
    const response = await client.request.fetch(`/api/v1/${route}`, {
      method,
      headers: { 'x-duckling-request': '1', 'idempotency-key': randomUUID() },
      data: body,
    });
    if (!response.ok()) throw new Error(`${route}: ${await response.text()}`);
    return response.json();
  }
  await request(owner, 'setup', {
    code: 'screenshots-only-not-for-installations',
    username: 'Alex',
    password: 'screenshots-password-not-for-use',
  });
  const invitation = await request(owner, 'admin/invitations', { label: 'Guests' });
  const guests = await context();
  await request(guests, 'invitations/redeem', { code: invitation.code });
  const catalog = store.products();
  async function order(
    client: BrowserContext,
    name: string,
    note: string,
    serviceMode = 'dine-in',
  ) {
    const product = catalog.find((p) => p.name === name)!;
    const result = await request(client, 'orders', {
      items: [
        {
          productId: product.id,
          version: product.version,
          quantity: 1,
          optionIds: product.groups.some((g) => g.id === 'milk') ? ['whole'] : [],
          note: '',
        },
      ],
      note,
      serviceMode,
    });
    return { ...result.order, trackingToken: result.trackingToken };
  }
  await order(guests, 'Cappuccino', 'For the corner table.');
  const tracked = await order(guests, 'Flat White', 'For the window table.');
  await request(owner, `orders/${tracked.id}/status`, {
    version: tracked.version,
    status: 'accepted',
  });
  await order(owner, 'Espresso', '');
  const ready = await order(owner, 'Butter Croissant', '', 'takeaway');
  await request(owner, `orders/${ready.id}/status`, { version: ready.version, status: 'ready' });
  await mkdir(output, { recursive: true });
  async function capture(page: Page, name: string) {
    await expect(page.locator('#duckling-boot')).toHaveCount(0, { timeout: 60000 });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: path.join(output, `${name}.png`),
      animations: 'disabled',
    });
    console.info(`Captured ${name}`);
  }
  const pos = await owner.newPage();
  await pos.goto('/operations/');
  await pos.getByRole('button', { name: 'New order', exact: true }).click({ timeout: 60000 });
  await pos.getByRole('button', { name: 'Flat White', exact: true }).click();
  await pos.getByRole('radio', { name: 'Whole milk', exact: true }).click();
  await pos.getByRole('button', { name: 'Add to order', exact: true }).click();
  await pos.getByRole('button', { name: 'Butter Croissant', exact: true }).click();
  await pos.getByRole('button', { name: 'Add to order', exact: true }).click();
  await capture(pos, 'pos-light');
  await pos.getByRole('button', { name: 'Switch to dark mode', exact: true }).click();
  await expect(
    pos.getByRole('button', { name: 'Switch to light mode', exact: true }),
  ).toBeVisible();
  await capture(pos, 'pos-dark');
  await pos.getByRole('button', { name: 'Switch to light mode', exact: true }).click();
  await pos.getByRole('button', { name: 'Kitchen', exact: true }).click();
  await expect(pos.getByText('Ready for pickup', { exact: true })).toBeVisible();
  await capture(pos, 'kitchen');

  const guest = await guests.newPage();
  await guest.setViewportSize({ width: 1440, height: 1200 });
  await guest.goto('/');
  await guest
    .getByRole('button', { name: /^Flat White/ })
    .first()
    .click();
  await guest
    .getByRole('dialog')
    .getByLabel(/Oat milk/)
    .check();
  await guest
    .getByRole('dialog')
    .getByRole('button', { name: /Add to order/ })
    .click();
  await capture(guest, 'guest-menu');
  await guest.setViewportSize({ width: 390, height: 844 });
  await guest.locator('.mobile-basket-button').click();
  await capture(guest, 'guest-mobile');
  await guest.goto(`/track#${tracked.trackingToken}`);
  await guest.setViewportSize({ width: 1280, height: 960 });
  await expect(guest.locator('.tracking-page')).toBeVisible();
  await capture(guest, 'tracking');

  const admin = await owner.newPage();
  await admin.goto('/admin');
  await admin.getByRole('button', { name: 'Products', exact: true }).click();
  await expect(admin.locator('.admin-products').first()).toBeVisible();
  await capture(admin, 'administration');
  const pair = await request(owner, 'admin/displays', {});
  const displayContext = await context();
  const display = await displayContext.newPage();
  await display.goto(pair.url);
  await expect(display.getByText('Ready for pickup', { exact: true })).toBeVisible({
    timeout: 60000,
  });
  await capture(display, 'pickup-display');
} finally {
  await browser?.close();
  app.server.closeAllConnections();
  await app.close();
  if (
    path.dirname(data) !== path.resolve(os.tmpdir()) ||
    !path.basename(data).startsWith('duckling-screenshots-')
  )
    throw new Error('Unexpected screenshot data path');
  await rm(data, { recursive: true, force: true });
}
