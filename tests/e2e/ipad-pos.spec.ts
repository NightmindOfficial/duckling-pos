import { expect, test } from '@playwright/test';
import { useOwnerSession } from './helpers/owner';

test('iPad touch enables media-based POS tones and recovers after playback is blocked', async ({
  page,
  browser,
}) => {
  await useOwnerSession(page);
  const headers = { 'x-duckling-request': '1' };
  const original = await (await page.request.get('/api/v1/admin/settings')).json();
  await page.request.put('/api/v1/admin/settings', {
    headers,
    data: { ...original, locale: 'en', isOpen: true },
  });
  const context = await browser.newContext({
    storageState: await page.context().storageState(),
    userAgent:
      'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/132.0.0.0 Mobile/15E148 Safari/604.1',
    hasTouch: true,
    isMobile: true,
    viewport: { width: 1180, height: 820 },
  });
  await context.addInitScript(() => {
    const state = window as typeof window & { posTones: string[]; blockNextTone: boolean };
    state.posTones = [];
    state.blockNextTone = false;
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      const path = new URL(this.src).pathname;
      if (state.blockNextTone && path.endsWith('/created.wav')) {
        state.blockNextTone = false;
        return Promise.reject(new DOMException('Playback was interrupted', 'NotAllowedError'));
      }
      return play.call(this).then(() => {
        state.posTones.push(path);
      });
    };
  });
  const ipad = await context.newPage();
  let orderId: string | undefined;
  try {
    await ipad.goto('/operations/');
    await expect(ipad.getByRole('textbox', { name: 'Search menu', exact: true })).toBeVisible({
      timeout: 60000,
    });
    await ipad.touchscreen.tap(500, 35);
    await expect(ipad.getByRole('button', { name: 'Sound on', exact: true })).toBeVisible();
    await ipad.getByRole('button', { name: 'Sound on', exact: true }).tap();
    await ipad.getByRole('button', { name: 'Sound off', exact: true }).tap();
    const played = () =>
      ipad.evaluate(
        () =>
          (window as typeof window & { posTones: string[] }).posTones.filter((path) =>
            path.endsWith('/created.wav'),
          ).length,
      );
    await expect.poll(played).toBeGreaterThan(0);
    await ipad.evaluate(() => {
      (window as typeof window & { blockNextTone: boolean }).blockNextTone = true;
    });
    const product = (await (await page.request.get('/api/v1/catalog')).json()).products.find(
      (item: { name: string }) => item.name === 'Espresso',
    );
    const created = await page.request.post('/api/v1/orders', {
      headers: { ...headers, 'idempotency-key': crypto.randomUUID() },
      data: {
        items: [
          { productId: product.id, version: product.version, quantity: 1, optionIds: [], note: '' },
        ],
        note: '',
        closedOrderingConfirmed: true,
      },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
    orderId = (await created.json()).order.id;
    await expect(
      ipad.getByRole('button', { name: 'Tap to enable sound', exact: true }),
    ).toBeVisible();
    const before = await played();
    await ipad.getByRole('button', { name: 'Tap to enable sound', exact: true }).tap();
    await expect(ipad.getByRole('button', { name: 'Sound on', exact: true })).toBeVisible();
    await expect.poll(played).toBeGreaterThan(before);
  } finally {
    await context.close();
    if (orderId) {
      const order = await (await page.request.get(`/api/v1/orders/${orderId}`)).json();
      await page.request.post(`/api/v1/orders/${orderId}/status`, {
        headers,
        data: { version: order.version, status: 'cancelled' },
      });
    }
    await page.request.put('/api/v1/admin/settings', { headers, data: original });
  }
});
