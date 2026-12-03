import { test, expect, type Page } from '@playwright/test';

const headers = { 'x-duckling-request': '1' };
test.use({ actionTimeout: 15000 });
async function setup(page: Page) {
  await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const info = await (await page.request.get('/api/v1/info')).json();
  const login = await page.request.post(`/api/v1/${info.setupRequired ? 'setup' : 'login'}`, {
    headers,
    data: {
      ...(info.setupRequired ? { code: 'e2e-setup-code-not-for-production' } : {}),
      username: 'owner',
      password: 'duckling-e2e-password-123',
    },
  });
  expect(login.ok(), await login.text()).toBeTruthy();
  const original = await (await page.request.get('/api/v1/admin/settings')).json();
  await page.request.put('/api/v1/admin/settings', {
    headers,
    data: {
      ...original,
      locale: 'en',
      orderMethodsEnabled: true,
      isOpen: true,
      acceptanceMode: 'always',
      detailedPreparation: false,
      pricesEnabled: false,
      appearance: {
        ...original.appearance,
        tracker: {
          ...original.appearance.tracker,
          success: { ...original.appearance.tracker.success, enabled: false },
        },
      },
    },
  });
  const cat = await (
    await page.request.post('/api/v1/admin/categories', {
      headers,
      data: { name: 'Quantity limits', sort: -100, color: '#e4ebd9', availability: [] },
    })
  ).json();
  const product = await (
    await page.request.post('/api/v1/admin/products', {
      headers,
      data: {
        name: test.info().title.includes('POS') ? 'POS limited latte' : 'Guest limited latte',
        description: 'Small batches.',
        price: 0,
        categoryId: cat.id,
        available: true,
        archived: false,
        image: '',
        color: '#e4ebd9',
        sort: 0,
        groups: [
          {
            id: 'limited-milk',
            name: 'Milk',
            min: 0,
            max: 1,
            options: [{ id: 'limited-oat', name: 'Oat', price: 0 }],
          },
        ],
      },
    })
  ).json();
  async function cleanup() {
    for (const order of await (await page.request.get('/api/v1/orders')).json()) {
      if (order.items.some((i: any) => i.productId === product.id))
        await page.request.post(`/api/v1/orders/${order.id}/status`, {
          headers,
          data: { status: 'cancelled', version: order.version },
        });
    }
    const catalog = await (await page.request.get('/api/v1/catalog')).json();
    await page.request.delete(`/api/v1/admin/categories/${cat.id}`, {
      headers,
      data: {
        products: catalog.products
          .filter((p: any) => p.categoryId === cat.id)
          .map((p: any) => ({ id: p.id, version: p.version })),
      },
    });
    await page.request.put('/api/v1/admin/settings', { headers, data: original });
  }
  return { original, product, cat, cleanup };
}

test('admin limits persist and guests cannot exceed the product total through variants or additions', async ({
  page,
  browser,
}) => {
  const f = await setup(page);
  const ctx = await browser.newContext();
  await ctx.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  try {
    await page.goto('/admin');
    await page.getByRole('button', { name: 'Products', exact: true }).click();
    expect(
      await page
        .locator('.category-chip')
        .first()
        .evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
    ).toBeGreaterThanOrEqual(16);
    await page
      .locator(`[data-product-id="${f.product.id}"]`)
      .getByRole('button', { name: 'Edit product', exact: true })
      .click();
    const editor = page.getByRole('dialog', { name: 'Edit product', exact: true });
    await expect(editor.getByRole('switch', { name: 'General limit', exact: true })).toHaveCount(0);
    await editor.getByRole('button', { name: 'Order restrictions', exact: true }).click();
    await editor.getByRole('switch', { name: 'General limit', exact: true }).check();
    await editor
      .getByRole('spinbutton', { name: 'Maximum quantity · General limit', exact: true })
      .fill('3');
    await editor
      .getByRole('switch', { name: 'Separate limits by order method', exact: true })
      .check();
    for (const [label, amount] of [
      ['For here', '2'],
      ['To take away', '4'],
    ]) {
      await editor.getByRole('switch', { name: label, exact: true }).check();
      await editor
        .getByRole('spinbutton', { name: `Maximum quantity · ${label}`, exact: true })
        .fill(amount);
    }
    await editor.screenshot({ path: 'test-results/product-quantity-settings.png' });
    await editor.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(editor).toHaveCount(0);
    const catalog = await (await page.request.get('/api/v1/catalog')).json();
    expect(catalog.products.find((p: any) => p.id === f.product.id).quantityLimits).toEqual({
      maximum: 3,
      perServiceMode: true,
      dineIn: 2,
      takeaway: 4,
    });
    await page
      .locator(`[data-product-id="${f.product.id}"]`)
      .getByRole('button', { name: 'Edit product', exact: true })
      .click();
    await editor.getByRole('button', { name: 'Order restrictions', exact: true }).click();
    await editor
      .getByRole('combobox', { name: 'Available for', exact: true })
      .selectOption('takeaway');
    await expect(
      editor.getByRole('switch', { name: 'Separate limits by order method', exact: true }),
    ).toHaveCount(0);
    await expect(
      editor.getByRole('spinbutton', { name: 'Maximum quantity · General limit', exact: true }),
    ).toHaveValue('4');
    await page.setViewportSize({ width: 393, height: 852 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      393,
    );
    const restrictions = editor.getByRole('button', { name: 'Order restrictions', exact: true });
    await expect
      .poll(async () => {
        const nav = await editor.locator('.editor-tabs').boundingBox();
        const selected = await restrictions.boundingBox();
        return (
          !!nav &&
          !!selected &&
          selected.x >= nav.x &&
          selected.x + selected.width <= nav.x + nav.width + 1
        );
      })
      .toBe(true);
    await editor.screenshot({ path: 'test-results/order-restrictions-mobile.png' });
    await page.setViewportSize({ width: 1280, height: 720 });
    await editor.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(editor).toHaveCount(0);
    const single = (await (await page.request.get('/api/v1/catalog')).json()).products.find(
      (p: any) => p.id === f.product.id,
    );
    expect(single.quantityLimits).toMatchObject({ maximum: 4, perServiceMode: false });
    await page
      .locator(`[data-product-id="${f.product.id}"]`)
      .getByRole('button', { name: 'Edit product', exact: true })
      .click();
    await editor.getByRole('button', { name: 'Order restrictions', exact: true }).click();
    await editor.getByRole('combobox', { name: 'Available for', exact: true }).selectOption('both');
    await expect(
      editor.getByRole('switch', { name: 'Separate limits by order method', exact: true }),
    ).not.toBeChecked();
    await editor
      .getByRole('spinbutton', { name: 'Maximum quantity · General limit', exact: true })
      .fill('3');
    await editor
      .getByRole('switch', { name: 'Separate limits by order method', exact: true })
      .check();
    await editor.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(editor).toHaveCount(0);
    const invite = await (
      await page.request.post('/api/v1/admin/invitations', {
        headers,
        data: { label: 'Quantity guest' },
      })
    ).json();
    const guest = await ctx.newPage();
    await guest.goto(invite.url);
    for (const oat of [false, true]) {
      await guest.getByRole('button', { name: f.product.name, exact: true }).click();
      const picker = guest.getByRole('dialog', { name: f.product.name, exact: true });
      if (oat) await picker.getByRole('radio', { name: /Oat/ }).check();
      await picker.getByRole('button', { name: 'Quantity', exact: true }).click();
      await picker.getByRole('button', { name: 'Add to order', exact: true }).click();
    }
    await expect(guest.locator('.basket-line')).toHaveCount(2);
    await guest.getByRole('button', { name: f.product.name, exact: true }).click();
    const full = guest.getByRole('dialog', { name: f.product.name, exact: true });
    await expect(full).toContainText('quantity limit has been reached');
    await expect(full.getByRole('button', { name: 'Add to order', exact: true })).toBeDisabled();
    await full.getByRole('button', { name: 'Close', exact: true }).click();
    await guest.getByRole('button', { name: 'Review order', exact: true }).click();
    const review = guest.getByRole('dialog', { name: 'Check your order', exact: true });
    await expect(review.getByRole('radio', { name: 'For here', exact: true })).toBeDisabled();
    await expect(review.getByRole('radio', { name: 'To take away', exact: true })).toBeChecked();
    await expect(review).toContainText('maximum 2 per order');
    await review.getByRole('button', { name: 'Place order', exact: true }).click();
    await expect(guest).toHaveURL(/\/track#/);
    await guest.getByRole('button', { name: 'Add more', exact: true }).click();
    const edit = guest.getByRole('dialog', { name: 'Add more', exact: true });
    await edit.getByRole('combobox').selectOption(f.product.id);
    const extra = guest.getByRole('dialog', { name: f.product.name, exact: true });
    await expect(extra).toContainText('Already ordered: 4');
    await expect(extra.getByRole('button', { name: 'Add to order', exact: true })).toBeDisabled();
    await extra.getByRole('button', { name: 'Close', exact: true }).click();
    await edit.getByRole('button', { name: 'Close', exact: true }).click();
    await guest.screenshot({ path: 'test-results/quantity-limit-tracking.png' });
  } finally {
    await ctx.close();
    await f.cleanup();
  }
});

test('POS shows method quantity conflicts and lets staff fix the method without losing items', async ({
  page,
}) => {
  test.setTimeout(120000);
  const f = await setup(page);
  try {
    const { id, version, ...data } = f.product;
    await page.request.put(`/api/v1/admin/products/${id}`, {
      headers,
      data: {
        ...data,
        quantityLimits: { maximum: 3, perServiceMode: true, dineIn: 2, takeaway: 4 },
      },
    });
    await page.goto('/operations/');
    await expect(page.getByRole('radio', { name: 'For here', exact: true })).toBeVisible({
      timeout: 60000,
    });
    for (const index of [0, 1]) {
      if (index) await page.getByRole('radio', { name: 'To Go', exact: true }).click();
      await page.getByRole('button', { name: f.product.name, exact: true }).click();
      if (index) await page.getByRole('radio', { name: /^Oat/ }).click();
      await page.getByRole('button', { name: 'Increase quantity', exact: true }).click();
      await page.getByRole('button', { name: 'Add to order', exact: true }).click();
    }
    await page.getByRole('radio', { name: 'For here', exact: true }).click();
    await expect(page.getByText('Quantity limit exceeded', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Submit order', exact: true })).toBeDisabled();
    await page.screenshot({ path: 'test-results/pos-product-quantity-limit.png' });
    await page.getByRole('radio', { name: 'To Go', exact: true }).click();
    await expect(page.getByText('Quantity limit exceeded', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Submit order', exact: true })).toBeEnabled();
  } finally {
    await f.cleanup();
  }
});
