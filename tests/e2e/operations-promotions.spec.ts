import { expect, test } from '@playwright/test';
import { useOwnerSession } from './helpers/owner';

const headers = { 'x-duckling-request': '1' };
test.use({ actionTimeout: 15000 });
test('public and invitation acceptance rules are explicit and a signed-in guest-menu order stays pending', async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  await useOwnerSession(page);
  await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const original = await (await page.request.get('/api/v1/admin/settings')).json();
  const guestContext = await browser.newContext();
  try {
    await page.request.put('/api/v1/admin/settings', {
      headers,
      data: {
        ...original,
        locale: 'en',
        publicAccessEnabled: true,
        isOpen: true,
        acceptanceMode: 'manual',
        invitationAcceptance: undefined,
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
    await page.goto('/admin');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Order acceptance', exact: true }).click();
    await page.getByRole('tab', { name: 'Invitation links', exact: true }).click();
    await expect(
      page.getByRole('switch', { name: 'Use the public rules for invitations', exact: true }),
    ).toBeChecked();
    await expect(page.getByRole('combobox', { name: 'Acceptance mode', exact: true })).toHaveCount(
      0,
    );
    await page
      .getByRole('switch', { name: 'Use the public rules for invitations', exact: true })
      .uncheck();
    await page
      .getByRole('combobox', { name: 'Acceptance mode', exact: true })
      .selectOption('always');
    await expect(page.getByRole('tab', { name: 'Public ordering', exact: true })).toContainText(
      'Manually accept',
    );
    await page.getByRole('button', { name: 'Save settings', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
    await page.screenshot({ path: 'test-results/acceptance-policies-en.png' });
    const saved = await (await page.request.get('/api/v1/admin/settings')).json();
    expect(saved).toMatchObject({
      acceptanceMode: 'manual',
      invitationAcceptance: { acceptanceMode: 'always' },
    });
    const invitation = await (
      await page.request.post('/api/v1/admin/invitations', {
        headers,
        data: { label: 'Separate acceptance' },
      })
    ).json();
    async function place(customer: typeof page) {
      await customer
        .getByRole('button', { name: /^Espresso/ })
        .first()
        .click();
      await customer
        .getByRole('dialog')
        .getByRole('button', { name: /^Add to order/ })
        .click();
      await customer.getByRole('button', { name: 'Review order', exact: true }).click();
      const sent = customer.waitForResponse(
        (r) => r.url().endsWith('/api/v1/orders') && r.request().method() === 'POST',
      );
      await customer
        .getByRole('dialog')
        .getByRole('button', { name: 'Place order', exact: true })
        .click();
      return (await (await sent).json()).order;
    }
    await page.goto('/');
    expect(await place(page)).toMatchObject({ status: 'pending', source: 'guest' });
    await guestContext.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
    const guest = await guestContext.newPage();
    await guest.goto(invitation.url);
    expect(await place(guest)).toMatchObject({ status: 'accepted', source: 'guest' });
  } finally {
    await guestContext.close();
    await page.request.put('/api/v1/admin/settings', { headers, data: original });
  }
});
test('admin manages a scoped promo code and a guest redeems it before the takeaway discount', async ({
  page,
  browser,
}) => {
  test.setTimeout(150000);
  await useOwnerSession(page);
  await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const original = await (await page.request.get('/api/v1/admin/settings')).json();
  const code = `TEST${Date.now()}`;
  const secondCode = `MORE${Date.now()}`;
  const hereCode = `HERE${Date.now()}`;
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const guestContext = await browser.newContext({ viewport: { width: 393, height: 852 } });
  try {
    await page.request.put('/api/v1/admin/settings', {
      headers,
      data: {
        ...original,
        locale: 'en',
        discountsEnabled: true,
        pricesEnabled: true,
        promoCodesEnabled: true,
        orderMethodsEnabled: true,
        takeawayDiscountEnabled: true,
        takeawayDiscountPercent: 1000,
        isOpen: true,
        acceptanceMode: 'manual',
        invitationAcceptance: undefined,
        appearance: {
          ...original.appearance,
          tracker: {
            ...original.appearance.tracker,
            success: { ...original.appearance.tracker.success, enabled: false },
          },
        },
      },
    });
    await page.goto('/admin');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Feature packages', exact: true }).click();
    await page.getByRole('button', { name: 'Manage promo codes', exact: true }).click();
    await page.getByRole('button', { name: 'New promo code', exact: true }).click();
    const dialog = page.getByRole('region', { name: 'Promo code management', exact: true });
    await expect(
      page
        .getByRole('navigation', { name: 'Settings', exact: true })
        .getByRole('button', { name: 'Promo codes', exact: true }),
    ).toBeVisible();
    await dialog.getByLabel('Code', { exact: true }).fill(code);
    await dialog
      .getByRole('combobox', { name: 'Discount type', exact: true })
      .selectOption('amount');
    await dialog.getByRole('textbox', { name: 'Discount amount', exact: true }).fill('1.00');
    await dialog.getByRole('tab', { name: 'Conditions', exact: true }).click();
    await dialog.getByRole('switch', { name: 'Limit redemptions', exact: true }).click();
    await dialog.getByLabel('Maximum number of orders', { exact: true }).fill('5');
    await dialog.getByRole('tab', { name: 'Eligibility', exact: true }).click();
    await dialog
      .getByRole('combobox', { name: 'Applies to', exact: true })
      .selectOption('selected');
    await dialog.getByRole('checkbox', { name: 'Espresso', exact: true }).check();
    await dialog.getByRole('button', { name: 'Save promo code', exact: true }).click();
    await expect(
      page.getByRole('region', { name: 'Promo code management', exact: true }),
    ).toContainText(code);
    expect(await page.locator('form form').count()).toBe(0);
    await page.screenshot({ path: 'test-results/promo-management-en.png' });
    await page.request.post('/api/v1/admin/promotions', {
      headers,
      data: {
        code: secondCode,
        description: '',
        type: 'percent',
        value: 1000,
        minimum: 0,
        maximumDiscount: null,
        maximumUses: null,
        startsAt: null,
        endsAt: null,
        productIds: [],
        invitationIds: [],
        enabled: true,
        combinable: true,
      },
    });
    await page.request.post('/api/v1/admin/promotions', {
      headers,
      data: {
        code: hereCode,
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
        serviceModes: ['dine-in'],
      },
    });
    const invitation = await (
      await page.request.post('/api/v1/admin/invitations', {
        headers,
        data: { label: 'Promo checkout' },
      })
    ).json();
    await guestContext.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
    const guest = await guestContext.newPage();
    guest.on('pageerror', (e) => errors.push(e.message));
    await guest.goto(invitation.url);
    await expect(guest.locator('.shop-header .connection')).toHaveCount(0);
    await guest
      .getByRole('button', { name: /^Espresso/ })
      .first()
      .click();
    await guest
      .getByRole('dialog')
      .getByRole('button', { name: /^Add to order/ })
      .click();
    await guest.locator('.mobile-basket-button').click();
    await guest.getByRole('button', { name: 'Review order', exact: true }).click();
    const review = guest.getByRole('dialog', { name: 'Check your order', exact: true });
    await review.getByRole('radio', { name: 'To take away', exact: true }).check();
    await review.getByLabel('Promo code', { exact: true }).fill(code);
    await review.getByRole('button', { name: 'Apply', exact: true }).click();
    await expect(review.locator('.promo-applied')).toContainText(code);
    await review.getByLabel('Promo code', { exact: true }).fill(secondCode);
    await review.getByRole('button', { name: 'Apply', exact: true }).click();
    await expect(review.locator('.promo-applied')).toHaveCount(2);
    await expect(review.locator('.basket-total')).toContainText('1.13');
    await guest.screenshot({ path: 'test-results/promo-mobile-review-en.png' });
    await review.getByRole('button', { name: 'Place order', exact: true }).click();
    await expect(guest).toHaveURL(/\/track/);
    const codes = await (await page.request.get('/api/v1/admin/promotions')).json();
    expect(codes.find((p: any) => p.code === code).uses).toBe(1);
    await page.goto('/operations/');
    await page.getByRole('radio', { name: 'To Go', exact: true }).click({ timeout: 60000 });
    await page.getByRole('button', { name: 'Espresso', exact: true }).click();
    await expect(page.getByRole('switch', { name: new RegExp(code) })).toBeChecked();
    await page.getByRole('switch', { name: new RegExp(code) }).click();
    await page.getByRole('button', { name: 'Add to order', exact: true }).click();
    await expect(page.getByText(code, { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Espresso', exact: true }).click();
    await expect(page.getByRole('switch', { name: new RegExp(code) })).toBeChecked();
    await page.getByRole('button', { name: 'Add to order', exact: true }).click();
    await expect(page.getByText(code, { exact: true }).first()).toBeVisible();
    await page.getByRole('button', { name: /^Promo codes/ }).click();
    await page.getByRole('button', { name: /^Select promo code/ }).click();
    const incompatible = page.getByRole('menuitem', { name: new RegExp(hereCode) });
    await expect(incompatible).toBeDisabled();
    await expect(incompatible).toHaveAccessibleName(/only available for dine-in/);
    await page.screenshot({ path: 'test-results/pos-promo-dropdown-en.png' });
    await page.getByRole('menuitem', { name: new RegExp(secondCode) }).click();
    await page.getByRole('button', { name: 'Apply', exact: true }).click();
    await expect(page.getByText(secondCode, { exact: true }).first()).toBeVisible();
    const sent = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' && response.url().endsWith('/api/v1/orders'),
    );
    await page.getByRole('button', { name: 'Submit order', exact: true }).click();
    const pos = (await (await sent).json()).order;
    expect(pos.total).toBe(308);
    expect(pos.discounts.map((d: any) => [d.source, d.amount])).toEqual([
      ['promo', 100],
      ['promo', 38],
      ['takeaway', 34],
    ]);
    expect(errors).toEqual([]);
  } finally {
    await guestContext.close();
    const promos = await (await page.request.get('/api/v1/admin/promotions')).json();
    for (const promo of promos.filter((p: any) => [code, secondCode, hereCode].includes(p.code)))
      await page.request.delete(`/api/v1/admin/promotions/${promo.id}`, {
        headers,
        data: { version: promo.version },
      });
    await page.request.put('/api/v1/admin/settings', { headers, data: original });
  }
});

test('mobile POS exposes administration and a persistent screen-awake switch under Controls', async ({
  page,
  browserName,
}) => {
  test.setTimeout(120000);
  await useOwnerSession(page);
  await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const original = await (await page.request.get('/api/v1/admin/settings')).json();
  try {
    await page.request.put('/api/v1/admin/settings', {
      headers,
      data: { ...original, locale: 'en' },
    });
    if (browserName === 'chromium') await page.context().grantPermissions(['screen-wake-lock']);
    await page.setViewportSize({ width: 393, height: 852 });
    await page.goto('/operations/#/controls');
    const awake = page.getByRole('switch', { name: /Keep screen awake/ });
    await expect(awake).toBeVisible({ timeout: 60000 });
    await expect(
      page.getByRole('button', { name: 'Open administration', exact: true }),
    ).toBeVisible();
    await awake.click();
    await expect(awake).toBeChecked();
    await page.reload();
    await page
      .getByRole('tab', { name: 'Operations controls', exact: true })
      .click({ timeout: 60000 });
    await expect(awake).toBeChecked({ timeout: 60000 });
    await awake.click();
    await expect(awake).not.toBeChecked();
    await page.screenshot({ path: 'test-results/pos-mobile-controls-en.png' });
  } finally {
    await page.request.put('/api/v1/admin/settings', { headers, data: original });
  }
});

test('category availability can be changed through administration and POS without altering products', async ({
  page,
  browser,
}) => {
  test.setTimeout(150000);
  await useOwnerSession(page);
  await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const settings = await (await page.request.get('/api/v1/admin/settings')).json();
  const catalog = await (await page.request.get('/api/v1/catalog')).json();
  const category = catalog.categories.find((c: any) => c.name === 'Coffee');
  const operations = await page.context().newPage();
  const guestContext = await browser.newContext();
  try {
    await page.request.put('/api/v1/admin/settings', {
      headers,
      data: { ...settings, locale: 'en', isOpen: true },
    });
    await page.goto('/admin');
    await page.getByRole('button', { name: 'Products', exact: true }).click();
    await page.locator('.category-management summary').click();
    await page.getByRole('switch', { name: `Available: ${category.name}`, exact: true }).click();
    await expect
      .poll(
        async () =>
          (await (await page.request.get('/api/v1/catalog')).json()).categories.find(
            (c: any) => c.id === category.id,
          ).available,
      )
      .toBe(false);
    const invite = await (
      await page.request.post('/api/v1/admin/invitations', {
        headers,
        data: { label: 'Category pause' },
      })
    ).json();
    await guestContext.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
    const guest = await guestContext.newPage();
    await guest.goto(invite.url);
    await expect(guest.getByRole('button', { name: /^Espresso/ }).first()).toBeDisabled();
    await operations.goto('/operations/');
    await operations
      .getByRole('button', { name: 'Availability', exact: true })
      .click({ timeout: 60000 });
    await operations.getByRole('button', { name: 'Categories', exact: true }).click();
    await operations.getByRole('switch', { name: category.name, exact: true }).click();
    await expect(guest.getByRole('button', { name: /^Espresso/ }).first()).toBeEnabled();
    expect(
      (await (await page.request.get('/api/v1/catalog')).json()).products.find(
        (p: any) => p.name === 'Espresso',
      ).available,
    ).toBe(true);
  } finally {
    await guestContext.close();
    await operations.close();
    const current = (await (await page.request.get('/api/v1/catalog')).json()).categories.find(
      (c: any) => c.id === category.id,
    );
    if (current.available !== category.available)
      await page.request.post(`/api/v1/categories/${category.id}/availability`, {
        headers,
        data: { available: category.available !== false, expected: current.available !== false },
      });
    await page.request.put('/api/v1/admin/settings', { headers, data: settings });
  }
});
