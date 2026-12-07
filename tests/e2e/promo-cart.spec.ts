import { expect, test } from '@playwright/test';
import { useOwnerSession } from './helpers/owner';

const headers = { 'x-duckling-request': '1' };
test.use({ actionTimeout: 15000 });

test('category promos label the category, retain exclusive automatic codes and explain free products', async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  await useOwnerSession(page);
  const original = await (await page.request.get('/api/v1/admin/settings')).json();
  const context = await browser.newContext();
  await context.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const prefix = `CATEGORY${Date.now()}`,
    auto = `${prefix}AUTO`,
    manual = `${prefix}MANUAL`,
    freeCode = `${prefix}FREE`;
  let freeProduct: any;
  try {
    await page.request.put('/api/v1/admin/settings', {
      headers,
      data: {
        ...original,
        locale: 'en',
        publicAccessEnabled: true,
        isOpen: true,
        acceptanceMode: 'manual',
        pricesEnabled: true,
        promoCodesEnabled: true,
        orderMethodsEnabled: false,
        appearance: {
          ...original.appearance,
          tracker: {
            ...original.appearance.tracker,
            success: { ...original.appearance.tracker.success, enabled: false },
          },
        },
      },
    });
    const catalog = await (await page.request.get('/api/v1/catalog')).json();
    const coffee = catalog.categories.find((c: any) => c.name === 'Coffee');
    const response = await page.request.post('/api/v1/admin/products', {
      headers,
      data: {
        name: `Free coffee ${prefix}`,
        categoryId: coffee.id,
        description: 'A test gift',
        price: 0,
        available: true,
        archived: false,
        image: '',
        color: '#ffffff',
        sort: 1000,
        groups: [],
      },
    });
    expect(response.ok(), await response.text()).toBe(true);
    freeProduct = await response.json();
    const base = {
      description: '',
      type: 'amount',
      value: 50,
      minimum: 0,
      maximumDiscount: null,
      maximumUses: null,
      startsAt: null,
      endsAt: null,
      productIds: [],
      invitationIds: [],
      enabled: true,
      combinable: true,
    };
    for (const offer of [
      {
        ...base,
        code: auto,
        categoryIds: [coffee.id],
        automatic: true,
        combinable: false,
        showOnProducts: true,
      },
      { ...base, code: manual },
      { ...base, code: freeCode, productIds: [freeProduct.id] },
    ]) {
      expect(
        (await page.request.post('/api/v1/admin/promotions', { headers, data: offer })).ok(),
      ).toBe(true);
    }
    const guest = await context.newPage();
    await guest.goto('/');
    await expect(
      guest
        .locator('.menu-category-group')
        .filter({ has: guest.getByRole('heading', { name: /Coffee/ }) })
        .locator('.menu-category-title .category-promo-badge'),
    ).toBeVisible();
    const espresso = guest.getByRole('button', { name: 'Espresso', exact: true }).first();
    await expect(espresso.locator('.guest-promo-badge')).toHaveCount(0);
    await espresso.click();
    await guest
      .getByRole('dialog')
      .getByRole('button', { name: /^Add to order/ })
      .click();
    const basket = guest.locator('.desktop-basket');
    await expect(basket.locator('.promo-applied')).toContainText(auto);
    await basket.getByLabel('Promo code', { exact: true }).fill(manual);
    await basket.getByRole('button', { name: 'Apply', exact: true }).click();
    await expect(basket.locator('.error-box')).toContainText(auto);
    await expect(basket.locator('.error-box')).toContainText('existing codes stay selected');
    await expect(basket.locator('.promo-applied')).toHaveCount(1);
    await expect(basket.locator('.promo-applied')).toContainText(auto);
    await guest.screenshot({ path: 'test-results/category-promo-conflict-en.png' });
    await basket.getByRole('button', { name: 'Remove item', exact: true }).click();
    await guest.getByRole('button', { name: freeProduct.name, exact: true }).click();
    await guest
      .getByRole('dialog')
      .getByRole('button', { name: /^Add to order/ })
      .click();
    await basket.getByLabel('Promo code', { exact: true }).fill(freeCode);
    await basket.getByRole('button', { name: 'Apply', exact: true }).click();
    await expect(basket.locator('.promo-applied')).toContainText('already free');
    await expect(basket.locator('.promo-applied')).not.toContainText('requires eligible products');
    await basket.getByRole('button', { name: 'Review order', exact: true }).click();
    const sent = guest.waitForResponse(
      (r) => r.url().endsWith('/api/v1/orders') && r.request().method() === 'POST',
    );
    await guest
      .getByRole('dialog')
      .getByRole('button', { name: 'Place order', exact: true })
      .click();
    const result = await (await sent).json();
    expect(result.order.total).toBe(0);
    expect(result.order.discounts).toEqual([]);
    await guest.goto(`/receipt#${result.trackingToken}`);
    await expect(guest.locator('.discount-line')).toHaveCount(0);
  } finally {
    await context.close();
    const offers = await (await page.request.get('/api/v1/admin/promotions')).json();
    for (const offer of offers.filter((p: any) => p.code.startsWith(prefix)))
      await page.request.delete(`/api/v1/admin/promotions/${offer.id}`, {
        headers,
        data: { version: offer.version },
      });
    if (freeProduct)
      await page.request.delete(`/api/v1/admin/products/${freeProduct.id}`, {
        headers,
        data: { version: freeProduct.version },
      });
    await page.request.put('/api/v1/admin/settings', { headers, data: original });
  }
});

test('POS cancels a real ticket with the Test order preset through the confirmation dialog', async ({
  page,
}) => {
  test.setTimeout(120000);
  await useOwnerSession(page);
  await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const original = await (await page.request.get('/api/v1/admin/settings')).json();
  try {
    await page.request.put('/api/v1/admin/settings', {
      headers,
      data: {
        ...original,
        locale: 'en',
        isOpen: true,
        publicAccessEnabled: true,
        pricesEnabled: false,
        promoCodesEnabled: false,
        orderMethodsEnabled: false,
      },
    });
    for (const order of await (await page.request.get('/api/v1/orders')).json()) {
      if (['pending', 'accepted', 'preparing', 'ready'].includes(order.status))
        await page.request.post(`/api/v1/orders/${order.id}/status`, {
          headers,
          data: { version: order.version, status: 'cancelled' },
        });
    }
    const catalog = await (await page.request.get('/api/v1/catalog')).json();
    const product = catalog.products.find((p: any) => p.name === 'Espresso');
    const placed = await page.request.post('/api/v1/orders', {
      headers: { ...headers, 'idempotency-key': `test-cancellation-${Date.now()}` },
      data: {
        channel: 'pos',
        items: [
          { productId: product.id, version: product.version, quantity: 1, optionIds: [], note: '' },
        ],
        note: 'Cancellation regression',
      },
    });
    expect(placed.ok(), await placed.text()).toBe(true);
    const result = await placed.json();
    await page.goto('/operations/');
    await page.getByRole('button', { name: 'Orders', exact: true }).click({ timeout: 60000 });
    await page.getByText('Cancel order', { exact: true }).click();
    await page.getByRole('button', { name: /^Reason \(optional\)/ }).click();
    await page.getByRole('menuitem', { name: 'Test order', exact: true }).click();
    const changed = page.waitForResponse(
      (r) =>
        r.url().endsWith(`/orders/${result.order.id}/status`) && r.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Confirm', exact: true }).click();
    const cancelled = await changed;
    expect(cancelled.status(), await cancelled.text()).toBe(200);
    expect(await cancelled.json()).toMatchObject({
      status: 'cancelled',
      statusReason: 'Test order',
    });
    const tracked = await (
      await page.request.get('/api/v1/tracking', {
        headers: { 'x-order-token': result.trackingToken },
      })
    ).json();
    expect(tracked).toMatchObject({ status: 'cancelled', statusReason: 'Test order' });
  } finally {
    await page.request.put('/api/v1/admin/settings', { headers, data: original });
  }
});

test('invitation-only acceptance hides public rules, supports Mon–Thu and saves promotion visibility controls', async ({
  page,
}) => {
  await useOwnerSession(page);
  await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const original = await (await page.request.get('/api/v1/admin/settings')).json();
  const code = `CONTROLS${Date.now()}`;
  try {
    await page.request.put('/api/v1/admin/settings', {
      headers,
      data: {
        ...original,
        locale: 'en',
        publicAccessEnabled: false,
        invitationAcceptance: undefined,
        pricesEnabled: true,
        promoCodesEnabled: true,
      },
    });
    await page.goto('/admin');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Order acceptance', exact: true }).click();
    await expect(page.getByRole('tab', { name: 'Public ordering', exact: true })).toHaveCount(0);
    await expect(
      page.getByRole('switch', { name: 'Use the public rules for invitations', exact: true }),
    ).toHaveCount(0);
    await page
      .getByRole('combobox', { name: 'Acceptance mode', exact: true })
      .selectOption('schedule');
    await page.getByRole('button', { name: 'Add time period', exact: true }).click();
    await page.getByRole('combobox', { name: 'Days 1', exact: true }).selectOption('1,2,3,4');
    await expect(page.locator('.acceptance-settings')).toContainText('menu header');
    await expect(page.locator('.acceptance-settings')).not.toContainText('footer');
    await page.getByRole('button', { name: 'Save settings', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
    expect(
      (await (await page.request.get('/api/v1/admin/settings')).json()).acceptanceSchedule[0].days,
    ).toEqual([1, 2, 3, 4]);
    await page
      .getByRole('navigation', { name: 'Settings', exact: true })
      .getByRole('button', { name: 'Promo codes', exact: true })
      .click();
    await page.getByRole('button', { name: 'New promo code', exact: true }).click();
    await page.getByLabel('Code', { exact: true }).fill(code);
    for (const name of ['Show on guest product cards', 'Apply automatically']) {
      const toggle = page.getByRole('switch', { name, exact: true });
      await expect(toggle).not.toBeChecked();
      await toggle.check();
    }
    await page.getByRole('tab', { name: 'Eligibility', exact: true }).click();
    await page.getByRole('combobox', { name: 'Applies to', exact: true }).selectOption('selected');
    await page.getByRole('checkbox', { name: 'Entire category: Coffee', exact: true }).check();
    await page.getByRole('button', { name: 'Save promo code', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Promo code management' })).toContainText(code);
    const saved = (await (await page.request.get('/api/v1/admin/promotions')).json()).find(
      (p: any) => p.code === code,
    );
    expect(saved).toMatchObject({
      automatic: true,
      showOnProducts: true,
      productIds: [],
      categoryIds: [expect.any(String)],
    });
  } finally {
    const offers = await (await page.request.get('/api/v1/admin/promotions')).json();
    for (const offer of offers.filter((p: any) => p.code === code))
      await page.request.delete(`/api/v1/admin/promotions/${offer.id}`, {
        headers,
        data: { version: offer.version },
      });
    await page.request.put('/api/v1/admin/settings', { headers, data: original });
  }
});

test('guest cart explains pending codes, applies automatic and method discounts, and clears immediately when ordering closes', async ({
  page,
  browser,
}) => {
  test.setTimeout(150000);
  await useOwnerSession(page);
  const original = await (await page.request.get('/api/v1/admin/settings')).json();
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const prefix = `CART${Date.now()}`;
  const code = `${prefix}PRODUCT`,
    automatic = `${prefix}AUTO`,
    future = `${prefix}FUTURE`;
  const guest = await context.newPage();
  let releaseQuote: (() => void) | undefined;
  const errors: string[] = [];
  guest.on('pageerror', (e) => errors.push(e.message));
  const settings = {
    ...original,
    locale: 'en',
    publicAccessEnabled: true,
    isOpen: true,
    acceptanceMode: 'manual',
    invitationAcceptance: undefined,
    pricesEnabled: true,
    promoCodesEnabled: true,
    orderMethodsEnabled: true,
    takeawayDiscountEnabled: true,
    takeawayDiscountPercent: 1000,
    methodDiscountMode: 'dine-in',
    appearance: {
      ...original.appearance,
      tracker: {
        ...original.appearance.tracker,
        success: { ...original.appearance.tracker.success, enabled: false },
      },
    },
  };
  try {
    await page.request.put('/api/v1/admin/settings', { headers, data: settings });
    const catalog = await (await page.request.get('/api/v1/catalog')).json();
    const espresso = catalog.products.find((p: any) => p.name === 'Espresso');
    const base = {
      description: '',
      type: 'amount',
      value: 100,
      minimum: 0,
      maximumDiscount: null,
      maximumUses: null,
      startsAt: null,
      endsAt: null,
      productIds: [],
      invitationIds: [],
      enabled: true,
      combinable: true,
    };
    for (const offer of [
      {
        ...base,
        code,
        minimum: 500,
        productIds: [espresso.id],
        serviceModes: ['takeaway'],
        showOnProducts: true,
      },
      { ...base, code: automatic, value: 20, minimum: 100, automatic: true },
      { ...base, code: future, startsAt: new Date(Date.now() + 86400000).toISOString() },
    ])
      expect(
        (await page.request.post('/api/v1/admin/promotions', { headers, data: offer })).ok(),
      ).toBe(true);
    await guest.goto('/');
    const product = guest.getByRole('button', { name: 'Espresso', exact: true }).first();
    await expect(product.locator('.guest-promo-badge')).toBeVisible();
    await product.click();
    const picker = guest.getByRole('dialog');
    await expect(picker.getByRole('checkbox', { name: new RegExp(code) })).toBeChecked();
    await picker.getByRole('checkbox', { name: new RegExp(code) }).uncheck();
    await expect(picker.getByRole('checkbox', { name: new RegExp(code) })).not.toBeChecked();
    await picker.getByRole('checkbox', { name: new RegExp(code) }).check();
    await picker.getByRole('button', { name: /^Add to order/ }).click();
    const basket = guest.locator('.desktop-basket');
    const offer = basket.locator('.promo-applied').filter({ hasText: code });
    await expect(offer.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '240');
    await expect(offer).toContainText('5.00');
    await expect(offer).toContainText('2.60');
    await offer.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(offer).toHaveCount(0);
    await basket.getByLabel('Promo code', { exact: true }).fill(code);
    await basket.getByRole('button', { name: 'Apply', exact: true }).click();
    await expect(offer.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '240');

    const auto = basket.locator('.promo-applied').filter({ hasText: automatic });
    await expect(auto).toContainText('Automatically applied');
    await expect(auto.getByRole('button', { name: 'Remove', exact: true })).toHaveCount(0);
    await basket.getByLabel('Promo code', { exact: true }).fill(future);
    await basket.getByRole('button', { name: 'Apply', exact: true }).click();
    await expect(basket).toContainText('valid from');
    await expect(basket).toContainText(new Date(Date.now() + 86400000).getUTCFullYear().toString());
    await basket.getByRole('radio', { name: 'For here', exact: true }).check();
    await expect(offer).toContainText('only available for takeaway');
    await expect(basket.locator('.basket-total')).toContainText('1.98');
    await basket.getByRole('radio', { name: 'To take away', exact: true }).check();
    await basket.getByRole('button', { name: 'Increase quantity', exact: true }).click();
    await basket.getByRole('button', { name: 'Increase quantity', exact: true }).click();
    await expect(offer.getByRole('progressbar')).toHaveCount(0);
    await expect(basket.locator('.line-promo-saving')).toContainText('1.00');
    await expect(basket.locator('.basket-total')).toContainText('6.00');
    await basket.getByRole('radio', { name: 'For here', exact: true }).check();
    await expect(basket.locator('.basket-total')).toContainText('6.30');
    await guest.screenshot({ path: 'test-results/pending-promos-cart-en.png' });
    await basket.getByRole('button', { name: 'Review order', exact: true }).click();
    const sent = guest.waitForResponse(
      (r) => r.url().endsWith('/api/v1/orders') && r.request().method() === 'POST',
    );
    await guest
      .getByRole('dialog')
      .getByRole('button', { name: 'Place order', exact: true })
      .click();
    const result = await (await sent).json();
    expect(result.order.total).toBe(630);
    expect(result.order.discounts.map((d: any) => [d.source, d.amount])).toEqual([
      ['promo', 20],
      ['dine-in', 70],
    ]);
    await guest.goto(`/receipt#${result.trackingToken}`);
    await expect(guest.getByText(code, { exact: false })).toHaveCount(0);
    await guest.goto('/');
    await guest.getByRole('button', { name: 'Espresso', exact: true }).first().click();
    await guest
      .getByRole('dialog')
      .getByRole('button', { name: /^Add to order/ })
      .click();
    await expect(basket.locator('.basket-line')).toHaveCount(1);
    await guest.setViewportSize({ width: 393, height: 852 });
    await guest.locator('.mobile-basket-button').click();
    const mobile = guest.getByRole('dialog', { name: 'Your order', exact: true });
    await expect(mobile.locator('.promo-applied').filter({ hasText: automatic })).toBeVisible();
    expect(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(await mobile.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    await guest.screenshot({ path: 'test-results/promo-mobile-basket-en.png' });
    let quoteStarted!: () => void, quoteFinished!: () => void;
    const started = new Promise<void>((resolve) => (quoteStarted = resolve));
    const finished = new Promise<void>((resolve) => (quoteFinished = resolve));
    const gate = new Promise<void>((resolve) => (releaseQuote = resolve));
    await guest.route('**/api/v1/promotions/quote', async (route) => {
      const response = await route.fetch();
      quoteStarted();
      await gate;
      try {
        await route.fulfill({ response });
      } finally {
        quoteFinished();
      }
    });
    await mobile
      .locator('.promo-applied')
      .filter({ hasText: code })
      .getByRole('button', { name: 'Remove', exact: true })
      .click();
    await mobile.getByLabel('Promo code', { exact: true }).fill(code);
    await mobile.getByRole('button', { name: 'Apply', exact: true }).click();
    await started;
    await page.request.put('/api/v1/admin/settings', {
      headers,
      data: { ...settings, isOpen: false },
    });
    await expect(basket).toHaveCount(0);
    await expect(guest.locator('.mobile-basket-button')).toHaveCount(0);
    await expect
      .poll(() =>
        guest.evaluate(
          () => JSON.parse(localStorage.getItem('duckling.cart') ?? '{}').lines?.length,
        ),
      )
      .toBe(0);
    releaseQuote!();
    await finished;
    await expect(mobile).toHaveCount(0);
    const cleared = await guest.evaluate(() =>
      JSON.parse(localStorage.getItem('duckling.cart') ?? '{}'),
    );
    expect(cleared.serviceMode).toBeUndefined();
    expect(cleared.promos ?? []).toEqual([]);
    expect(errors).toEqual([]);
  } finally {
    releaseQuote?.();
    await context.close();
    const offers = await (await page.request.get('/api/v1/admin/promotions')).json();
    for (const offer of offers.filter((p: any) => p.code.startsWith(prefix)))
      await page.request.delete(`/api/v1/admin/promotions/${offer.id}`, {
        headers,
        data: { version: offer.version },
      });
    await page.request.put('/api/v1/admin/settings', { headers, data: original });
  }
});
