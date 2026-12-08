import { test, expect, type Page } from '@playwright/test';
import { useOwnerSession } from './helpers/owner';
import { fillFlutterField } from './helpers/flutter';
const headers = { 'x-duckling-request': '1' };
test.use({ actionTimeout: 15000 });
let original: any,
  dark = false;
const categoryIds: string[] = [];
async function owner(page: Page) {
  await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  await useOwnerSession(page);
  original = await (await page.request.get('/api/v1/admin/settings')).json();
  dark = (await (await page.request.get('/api/v1/account')).json()).darkMode;
  await page.request.put('/api/v1/account/preferences', { headers, data: { darkMode: false } });
  await page.request.put('/api/v1/admin/settings', {
    headers,
    data: {
      ...original,
      orderMethodsEnabled: true,
      isOpen: true,
      acceptanceMode: 'always',
      locale: 'en',
      pricesEnabled: false,
    },
  });
  await page.goto('/admin');
}
async function menu(page: Page, name: string) {
  const category = await (
    await page.request.post('/api/v1/admin/categories', {
      headers,
      data: { name, sort: 99, color: '#e4ebd9', availability: [] },
    })
  ).json();
  categoryIds.push(category.id);
  return category;
}
async function product(page: Page, categoryId: string, name: string, extra: object = {}) {
  const result = await page.request.post('/api/v1/admin/products', {
    headers,
    data: {
      name,
      description: 'A thoughtfully prepared coffee.',
      price: 400,
      categoryId,
      sort: 99,
      available: true,
      archived: false,
      image: '',
      color: '#e4ebd9',
      groups: [],
      ...extra,
    },
  });
  expect(result.ok(), await result.text()).toBeTruthy();
  return result.json();
}
test.afterEach(async ({ page }) => {
  const catalog = await (await page.request.get('/api/v1/catalog')).json();
  for (const id of categoryIds.splice(0))
    await page.request.delete(`/api/v1/admin/categories/${id}`, {
      headers,
      data: {
        products: catalog.products
          .filter((p: any) => p.categoryId === id)
          .map(({ id, version }: any) => ({ id, version })),
      },
    });
  if (original) await page.request.put('/api/v1/admin/settings', { headers, data: original });
  original = undefined;
  await page.request.put('/api/v1/account/preferences', { headers, data: { darkMode: dark } });
});

test('guest branding, property filters and required order methods work on desktop and mobile', async ({
  page,
  browser,
}) => {
  await owner(page);
  const cat = await menu(page, 'Guest test menu');
  await product(page, cat.id, 'Green coffee', { tags: ['vegan', 'gluten-free'], signature: true });
  await product(page, cat.id, 'Spicy coffee', { tags: ['spicy'] });
  const uploaded = await page.request.post('/api/v1/admin/logos', {
    headers,
    multipart: {
      image: {
        name: 'small.svg',
        mimeType: 'image/svg+xml',
        buffer: Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="14" fill="#204f40"/></svg>',
        ),
      },
    },
  });
  expect(uploaded.ok(), await uploaded.text()).toBeTruthy();
  const image = (await uploaded.json()).image;
  const current = await (await page.request.get('/api/v1/admin/settings')).json();
  await page.request.put('/api/v1/admin/settings', {
    headers,
    data: { ...current, smallLogo: image },
  });
  await page.reload();
  await expect(page.locator('head link[rel="icon"]')).toHaveAttribute('href', image);
  await expect(
    page.getByRole('link', { name: new RegExp(`© ${new Date().getFullYear()} nightmind.dev`) }),
  ).toHaveAttribute('href', 'https://nightmind.dev');
  const account = page.locator('.account-menu summary');
  await account.hover();
  await expect(page.getByRole('button', { name: 'Sign out', exact: true })).toBeVisible();
  await page.locator('.breadcrumb').hover();
  await expect(page.getByRole('button', { name: 'Sign out', exact: true })).not.toBeVisible();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Feature packages', exact: true }).click();
  await expect(page.getByRole('switch', { name: 'Order methods', exact: true })).toBeChecked();
  await expect(page.getByRole('switch', { name: 'Prices', exact: true })).not.toBeChecked();
  const invitation = await (
    await page.request.post('/api/v1/admin/invitations', {
      headers,
      data: { label: 'Interface guest' },
    })
  ).json();
  const context = await browser.newContext();
  await context.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const guest = await context.newPage();
  await guest.goto(invitation.url);
  await expect(guest.locator('head link[rel="icon"]')).toHaveAttribute('href', image);
  const category = guest.getByRole('button', { name: cat.name, exact: true });
  await category.click();
  expect((await category.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const filters = guest.locator('details.product-filters');
  await expect(filters).not.toHaveAttribute('open');
  await filters.locator('summary').click();
  const vegan = filters.getByRole('button', { name: 'Vegan', exact: true }),
    spicy = filters.getByRole('button', { name: 'Spicy', exact: true });
  expect(await vegan.evaluate((e) => getComputedStyle(e).backgroundColor)).not.toEqual(
    await spicy.evaluate((e) => getComputedStyle(e).backgroundColor),
  );
  await expect(vegan.locator('svg')).toHaveCount(1);
  await vegan.click();
  await expect(guest.getByRole('heading', { name: 'Spicy coffee', exact: true })).toHaveCount(0);
  await spicy.click();
  await expect(
    guest.getByRole('heading', { name: 'No matching products', exact: true }),
  ).toBeVisible();
  await filters.getByRole('button', { name: 'Clear property filters', exact: true }).click();
  await guest.screenshot({ path: 'test-results/guest-properties-desktop.png', fullPage: true });
  await guest.setViewportSize({ width: 390, height: 844 });
  await guest.screenshot({ path: 'test-results/guest-properties-mobile.png', fullPage: true });
  await guest.setViewportSize({ width: 1280, height: 720 });
  await guest.getByRole('button', { name: 'Green coffee', exact: true }).first().click();
  await guest.getByRole('button', { name: 'Add to order', exact: true }).click();
  await guest.getByRole('button', { name: 'Review order', exact: true }).click();
  const review = guest.getByRole('dialog', { name: 'Check your order', exact: true });
  await expect(review.getByRole('button', { name: 'Place order', exact: true })).toBeDisabled();
  await review.getByRole('radio', { name: 'To take away', exact: true }).check();
  await review.getByRole('button', { name: 'Place order', exact: true }).click();
  await expect(guest).toHaveURL(/\/track#/);
  await expect(guest.getByText('To take away', { exact: true })).toBeVisible();
  await guest.getByRole('link', { name: 'Open receipt', exact: true }).click();
  await expect(guest.locator('.receipt-method')).toHaveText('To take away');
  await context.close();
});

test('catalog switches, highlight tab and context menu support duplicate, archive and delete', async ({
  page,
}) => {
  await owner(page);
  const cat = await menu(page, 'Context menu category');
  const item = await product(page, cat.id, 'Context coffee', { tags: ['organic'] });
  await page.getByRole('button', { name: 'Products', exact: true }).click();
  await expect(page.locator('.page-title .eyebrow')).toHaveCount(0);
  const card = page
    .locator('.admin-product')
    .filter({ has: page.getByRole('heading', { name: item.name, exact: true }) });
  await card.getByRole('switch', { name: 'Signature Picks', exact: true }).check();
  await expect
    .poll(async () => {
      const c = await (await page.request.get('/api/v1/catalog')).json();
      return c.products.find((p: any) => p.id === item.id).signature;
    })
    .toBe(true);
  await card.getByRole('switch', { name: 'Available', exact: true }).uncheck();
  await card.getByRole('switch', { name: 'Available', exact: true }).check();
  await card.getByRole('button', { name: 'Edit product', exact: true }).click();
  const editor = page.getByRole('dialog');
  const tabs = await editor.locator('.editor-tabs button').allTextContents();
  expect(tabs.findIndex((v) => v.includes('Product highlights'))).toBe(
    tabs.findIndex((v) => v.startsWith('Options')) + 1,
  );
  await editor.getByRole('button', { name: 'Product highlights', exact: true }).click();
  await editor.getByRole('switch', { name: 'Bestseller', exact: true }).check();
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  await card.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Duplicate product', exact: true }).click();
  const copy = page.getByRole('heading', { name: 'Context coffee (copy)', exact: true });
  await expect(copy).toBeVisible();
  await card.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Archive product', exact: true }).click();
  await expect(card).toHaveCount(0);
  await page.locator('.catalog-toolbar select').last().selectOption('all');
  await expect(card).toBeVisible();
  await card.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Delete product', exact: true }).click();
  await page.getByRole('button', { name: 'Delete permanently', exact: true }).click();
  await expect(card).toHaveCount(0);
  const catalog = await (await page.request.get('/api/v1/catalog')).json();
  const cloned = catalog.products.find((p: any) => p.name === 'Context coffee (copy)');
  expect(cloned.tags).toEqual(['organic']);
  expect(cloned.highlights).toEqual(['bestseller']);
  expect(cloned.signature).toBe(true);
});

test('POS dark mode is account scoped and preserves method selection, hover menus and status colours', async ({
  page,
  browser,
}) => {
  test.setTimeout(150000);
  await owner(page);
  const cat = await menu(page, 'Night shift');
  const unavail = await product(page, cat.id, 'Unavailable coffee', { available: false });
  const day = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    timeZone: original.timezone,
  }).format(new Date());
  const later = await product(page, cat.id, 'Evening coffee', {
    availability: [
      {
        days: [(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(day) + 1) % 7],
        start: '18:00',
        end: '23:00',
      },
    ],
  });
  const ready = await product(page, cat.id, 'Night brew');
  await page.request.post('/api/v1/admin/users', {
    headers,
    data: { username: 'dark-barista', password: 'dark-barista-password-123', role: 'barista' },
  });
  await page.goto('/operations/');
  await page
    .getByRole('button', { name: 'Switch to dark mode', exact: true })
    .click({ timeout: 60000 });
  await expect(
    page.getByRole('button', { name: 'Switch to light mode', exact: true }),
  ).toBeVisible();
  await page.getByRole('checkbox', { name: cat.name, exact: true }).click();
  await expect(page.getByRole('button', { name: unavail.name, exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: later.name, exact: true })).toBeEnabled();
  await page.getByRole('radio', { name: 'To Go', exact: true }).click();
  await page.getByRole('button', { name: ready.name, exact: true }).click();
  await page.getByRole('button', { name: 'Add to order', exact: true }).click();
  await page.screenshot({ path: 'test-results/pos-dark-mode.png' });
  await page.reload();
  await expect(page.getByRole('button', { name: 'Switch to light mode', exact: true })).toBeVisible(
    { timeout: 60000 },
  );
  await expect(page.getByRole('radio', { name: 'To Go', exact: true })).toBeChecked();
  const account = page.getByRole('button', { name: /Account.*owner/ });
  await account.hover();
  await expect(page.getByText('Account settings', { exact: true })).toBeVisible();
  await page.getByRole('textbox', { name: 'Search menu', exact: true }).hover();
  await expect(page.getByText('Account settings', { exact: true })).not.toBeVisible();
  const sending = page.waitForRequest(
    (req) => req.method() === 'POST' && req.url().endsWith('/api/v1/orders'),
  );
  await page.getByRole('button', { name: 'Submit order', exact: true }).click();
  expect((await sending).postDataJSON().serviceMode).toBe('takeaway');
  const other = await browser.newContext();
  const staff = await other.newPage();
  await staff.request.post('/api/v1/login', {
    headers,
    data: { username: 'dark-barista', password: 'dark-barista-password-123' },
  });
  await staff.goto('/operations/');
  await expect(staff.getByRole('button', { name: 'Switch to dark mode', exact: true })).toBeVisible(
    { timeout: 60000 },
  );
  await other.close();
});

test('discounted POS orders, optional reasons, option properties and custom guest copy work end to end', async ({
  page,
  browser,
}) => {
  test.setTimeout(150000);
  await owner(page);
  const cat = await menu(page, 'Service test');
  await product(page, cat.id, 'Bring-cup latte', {
    price: 500,
    groups: [
      {
        id: 'cup',
        name: 'Cup',
        min: 0,
        max: 1,
        options: [
          {
            id: 'own',
            name: 'Own cup',
            price: -50,
            tags: ['lactose-free'],
            serviceModes: ['takeaway'],
          },
        ],
      },
    ],
  });
  const current = await (await page.request.get('/api/v1/admin/settings')).json();
  await page.request.put('/api/v1/admin/settings', {
    headers,
    data: {
      ...current,
      pricesEnabled: true,
      discountsEnabled: true,
      takeawayDiscountEnabled: true,
      takeawayDiscountPercent: 1000,
      appearance: {
        ...current.appearance,
        guest: {
          ...current.appearance.guest,
          copy: {
            ...current.appearance.guest.copy,
            menuTitleEn: 'Today’s menu',
            reviewTitleEn: 'One more check',
          },
        },
        tracker: {
          ...current.appearance.tracker,
          copy: {
            ...current.appearance.tracker.copy,
            cancelled: {
              ...current.appearance.tracker.copy.cancelled,
              titleEn: 'This order has stopped',
              textEn: 'Please speak to the team.',
            },
          },
        },
      },
    },
  });
  // Keep the board unambiguous in this isolated test installation.
  for (const order of await (await page.request.get('/api/v1/orders')).json()) {
    if (['pending', 'accepted', 'preparing', 'ready'].includes(order.status))
      await page.request.post(`/api/v1/orders/${order.id}/status`, {
        headers,
        data: { version: order.version, status: 'cancelled' },
      });
  }
  await page.goto('/operations/');
  await page.getByRole('radio', { name: 'To Go', exact: true }).click({ timeout: 60000 });
  await page.getByRole('checkbox', { name: cat.name, exact: true }).click();
  await page.getByRole('button', { name: 'Bring-cup latte', exact: true }).click();
  await page.getByRole('radio', { name: /^Own cup / }).click();
  await page.getByRole('button', { name: 'Add to order', exact: true }).click();
  await page.getByRole('button', { name: 'Discounts', exact: true }).click();
  async function enter(label: string, value: string) {
    const input = page.getByRole('textbox', { name: label, exact: true });
    await fillFlutterField(input, value);
  }
  await enter('Discount value', '10');
  await enter('Description (optional)', 'Coffee friend');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.screenshot({ path: 'test-results/pos-discounts.png' });
  await page.reload();
  await expect(page.getByRole('radio', { name: 'To Go', exact: true })).toBeChecked({
    timeout: 60000,
  });
  const sent = page.waitForResponse(
    (r) => r.request().method() === 'POST' && r.url().endsWith('/api/v1/orders'),
  );
  await page.getByRole('button', { name: 'Submit order', exact: true }).click();
  const result = await (await sent).json();
  expect(result.order.total).toBe(364);
  await page.getByRole('button', { name: 'Orders', exact: true }).click();
  await page.getByText('Cancel order', { exact: true }).click();
  await page.getByRole('button', { name: /^Reason \(optional\)/ }).click();
  await page.getByRole('menuitem', { name: 'Product cannot be prepared', exact: true }).click();
  await enter('Additional details (optional)', 'Machine offline');
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  const context = await browser.newContext();
  await context.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const guest = await context.newPage();
  await guest.goto(`/track#${result.trackingToken}`);
  await expect(
    guest.getByRole('heading', { name: 'This order has stopped', exact: true }),
  ).toBeVisible();
  await expect(
    guest.getByText('Product cannot be prepared · Machine offline', { exact: true }),
  ).toBeVisible();
  await guest.getByRole('link', { name: 'Open receipt', exact: true }).click();
  await expect(guest.getByText('Coffee friend', { exact: false })).toBeVisible();
  await expect(guest.getByText('Takeaway discount', { exact: false })).toBeVisible();
  await guest.screenshot({ path: 'test-results/discount-receipt.png', fullPage: true });
  const invitation = await (
    await page.request.post('/api/v1/admin/invitations', {
      headers,
      data: { label: 'Property guest' },
    })
  ).json();
  await guest.goto(invitation.url);
  await expect(guest.getByRole('heading', { name: 'Today’s menu', exact: true })).toBeVisible();
  const filter = guest.locator('details.product-filters');
  await expect(filter.getByRole('button', { name: 'Lactose-free', exact: true })).not.toBeVisible();
  await filter.locator('summary').click();
  await filter.getByRole('button', { name: 'Lactose-free', exact: true }).click();
  const card = guest.getByRole('button', { name: 'Bring-cup latte', exact: true }).first();
  await expect(card).toBeVisible();
  await expect(card.locator('.food-tag-possible')).toHaveText('Lactose-free possible');
  expect(
    await card.locator('.food-tag-possible').evaluate((e) => getComputedStyle(e).borderTopStyle),
  ).toBe('dashed');
  await guest.setViewportSize({ width: 390, height: 844 });
  await guest.screenshot({ path: 'test-results/possible-tags-mobile.png', fullPage: true });
  await context.close();
});

test('product previews, method restrictions and tracker settings save through the administration forms', async ({
  page,
}) => {
  await owner(page);
  const cat = await menu(page, 'Editor test');
  const item = await product(page, cat.id, 'Editor latte', {
    groups: [
      { id: 'milk', name: 'Milk', min: 0, max: 1, options: [{ id: 'oat', name: 'Oat', price: 0 }] },
    ],
  });
  await page.getByRole('button', { name: 'Products', exact: true }).click();
  const card = page
    .locator('.admin-product')
    .filter({ has: page.getByRole('heading', { name: item.name, exact: true }) });
  await card.getByRole('button', { name: 'Edit product', exact: true }).click();
  const editor = page.getByRole('dialog');
  await editor.getByRole('button', { name: 'Product highlights', exact: true }).click();
  await editor.getByRole('switch', { name: 'Limited', exact: true }).check();
  await expect(editor.locator('.highlight-switch-row .badge-limited svg')).toHaveCount(1);
  await editor.getByRole('button', { name: 'Product tags', exact: true }).click();
  await editor.getByRole('checkbox', { name: 'Vegan', exact: true }).check();
  await expect(editor.locator('.tag-choice.selected .food-tag-vegan svg')).toHaveCount(1);
  await editor.getByRole('button', { name: /^Options/ }).click();
  const option = editor.locator('.option-management-row');
  await option.getByRole('switch', { name: 'Available', exact: true }).uncheck();
  await expect(option.getByText('Not available', { exact: true })).toHaveCount(0);
  await option.getByRole('switch', { name: 'Available', exact: true }).check();
  await option.getByRole('switch', { name: 'Default active', exact: true }).check();
  await option.getByLabel('Extra price (EUR)', { exact: true }).fill('-0.50');
  await option
    .getByRole('combobox', { name: 'Available for', exact: true })
    .selectOption('takeaway');
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Feature packages', exact: true }).click();
  await expect(page.getByRole('switch', { name: 'Receipt printing', exact: true })).toBeDisabled();
  await expect(page.getByText('Taxes', { exact: true })).toBeVisible();
  await expect(page.getByRole('switch', { name: 'POS discounts', exact: true })).toBeDisabled();
  await page.getByRole('switch', { name: 'Prices', exact: true }).check();
  await page.getByRole('switch', { name: 'POS discounts', exact: true }).check();
  await page.getByRole('switch', { name: 'Automatic order-method discount', exact: true }).check();
  await page.getByRole('button', { name: 'Appearance', exact: true }).click();
  await page.getByRole('button', { name: 'Guest ordering interface', exact: true }).click();
  await page
    .getByRole('group', { name: 'Menu heading', exact: true })
    .getByRole('textbox', { name: 'English', exact: true })
    .fill('Our evening menu');
  await page.getByRole('button', { name: 'Order tracker', exact: true }).click();
  await page.getByRole('switch', { name: 'Show status animation', exact: true }).uncheck();
  await page.getByRole('switch', { name: 'Show progress ring', exact: true }).uncheck();
  await page.getByRole('switch', { name: 'Show status history', exact: true }).check();
  const ready = page
    .locator('details.tracker-copy-section')
    .filter({ has: page.locator('summary').getByText('Ready for pickup', { exact: true }) });
  await ready.locator('summary').click();
  await ready
    .getByRole('group', { name: 'Heading', exact: true })
    .getByRole('textbox', { name: 'English', exact: true })
    .fill('Come and collect it');
  await page.getByRole('button', { name: 'Save settings', exact: true }).click();
  await expect(page.getByText('Your settings are saved.', { exact: true })).toBeVisible();
  const settings = await (await page.request.get('/api/v1/admin/settings')).json();
  expect(settings).toMatchObject({
    pricesEnabled: true,
    discountsEnabled: true,
    takeawayDiscountEnabled: true,
  });
  expect(settings.appearance.guest.copy.menuTitleEn).toBe('Our evening menu');
  expect(settings.appearance.tracker).toMatchObject({
    showAnimation: false,
    showProgress: false,
    showHistory: true,
    copy: { ready: { titleEn: 'Come and collect it' } },
  });
  const catalog = await (await page.request.get('/api/v1/catalog')).json();
  expect(catalog.products.find((p: any) => p.id === item.id).groups[0].options[0]).toMatchObject({
    price: -50,
    serviceModes: ['takeaway'],
    defaultActive: true,
    available: true,
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: 'test-results/tracker-customization.png', fullPage: true });
});

test('guests can reopen review, resolve mixed methods and edit option configurations without losing the basket', async ({
  page,
  browser,
}) => {
  await owner(page);
  const cat = await menu(page, 'Methods recovery');
  await product(page, cat.id, 'Takeaway cake', { serviceModes: ['takeaway'] });
  await product(page, cat.id, 'China coffee', { serviceModes: ['dine-in'] });
  await product(page, cat.id, 'Flexible coffee', {
    groups: [
      {
        id: 'cups',
        name: 'Cup',
        min: 0,
        max: 1,
        options: [
          {
            id: 'here',
            name: 'China cup',
            price: 0,
            defaultActive: true,
            serviceModes: ['dine-in'],
          },
          { id: 'go', name: 'Paper cup', price: 0, serviceModes: ['takeaway'] },
        ],
      },
    ],
  });
  const invite = await (
    await page.request.post('/api/v1/admin/invitations', {
      headers,
      data: { label: 'Recovery guest' },
    })
  ).json();
  const context = await browser.newContext();
  await context.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const guest = await context.newPage();
  await guest.goto(invite.url);
  async function add(name: string) {
    await guest.getByRole('button', { name, exact: true }).first().click();
    await guest.getByRole('button', { name: 'Add to order', exact: true }).click();
  }
  async function review() {
    await guest.getByRole('button', { name: 'Review order', exact: true }).click();
    return guest.getByRole('dialog', { name: 'Check your order', exact: true });
  }
  await add('Takeaway cake');
  let dialog = await review();
  await expect(dialog.getByRole('radio', { name: 'For here', exact: true })).toBeDisabled();
  await expect(dialog.getByRole('radio', { name: 'To take away', exact: true })).toBeChecked();
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(guest.getByRole('button', { name: 'Review order', exact: true })).toBeEnabled();
  dialog = await review();
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await add('China coffee');
  dialog = await review();
  await expect(
    dialog.getByText('These items cannot share an order method.', { exact: true }),
  ).toBeVisible();
  await dialog
    .locator('.review-line')
    .filter({ hasText: 'China coffee' })
    .getByRole('button', { name: 'Remove item', exact: true })
    .click();
  await expect(dialog.getByRole('radio', { name: 'To take away', exact: true })).toBeChecked();
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await add('Flexible coffee');
  dialog = await review();
  await dialog
    .locator('.review-line')
    .filter({ hasText: 'Flexible coffee' })
    .getByRole('button', { name: 'Edit item', exact: true })
    .click();
  const picker = guest.getByRole('dialog', { name: 'Flexible coffee', exact: true });
  await picker.getByRole('radio', { name: /Paper cup/ }).check();
  await picker.getByRole('button', { name: 'Clear selection', exact: true }).click();
  await picker.getByRole('button', { name: 'Add to order', exact: true }).click();
  dialog = guest.getByRole('dialog', { name: 'Check your order', exact: true });
  await expect(dialog.getByRole('radio', { name: 'To take away', exact: true })).toBeChecked();
  await expect(dialog.getByRole('button', { name: 'Place order', exact: true })).toBeEnabled();
  await guest.screenshot({ path: 'test-results/guest-method-recovery.png' });
  const sent = guest.waitForResponse(
    (r) => r.request().method() === 'POST' && r.url().endsWith('/api/v1/orders'),
  );
  await dialog.getByRole('button', { name: 'Place order', exact: true }).click();
  const result = await (await sent).json();
  expect(result.order.serviceMode).toBe('takeaway');
  expect(result.order.items).toHaveLength(2);
  expect(result.order.items.find((i: any) => i.name === 'Flexible coffee').options).toHaveLength(0);
  await context.close();
});
test('POS prompts for incompatible products and options, highlights the basket and exposes operation controls', async ({
  page,
}) => {
  test.setTimeout(120000);
  await owner(page);
  const cat = await menu(page, 'Methods operations');
  await product(page, cat.id, 'To Go pastry', { serviceModes: ['takeaway'] });
  await product(page, cat.id, 'Cup choice', {
    groups: [
      {
        id: 'cup',
        name: 'Cup',
        min: 0,
        max: 1,
        options: [{ id: 'paper', name: 'Paper cup', price: 0, serviceModes: ['takeaway'] }],
      },
    ],
  });
  await page.goto('/operations/');
  await page.getByRole('checkbox', { name: cat.name, exact: true }).click({ timeout: 60000 });
  await page.getByRole('button', { name: 'To Go pastry', exact: true }).click();
  await page.getByRole('button', { name: 'Add to order', exact: true }).click();
  await expect(
    page.getByText(
      'This selection does not match the current order method. Change the method for this order?',
      { exact: true },
    ),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Add to order', exact: true }).click();
  await page.getByRole('button', { name: 'Change order method', exact: true }).click();
  await expect(page.getByRole('radio', { name: 'To Go', exact: true })).toBeChecked();
  await page.getByRole('radio', { name: 'For here', exact: true }).click();
  await page.getByRole('button', { name: 'Order method conflict', exact: true }).click();
  await expect(
    page.getByText(/Change the order method or remove the marked items before submitting\./),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Submit order', exact: true })).toBeDisabled();
  await page.screenshot({ path: 'test-results/pos-method-conflict.png' });
  await page.getByRole('button', { name: 'Cup choice', exact: true }).click();
  await page.getByRole('radio', { name: /Paper cup/ }).click();
  await page.getByRole('button', { name: 'Change order method', exact: true }).click();
  await page.getByRole('button', { name: 'Add to order', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Submit order', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Operations controls', exact: true }).click();
  const toggle = page.getByRole('switch', { name: /Accept new guest orders/ });
  await toggle.click();
  await expect
    .poll(async () => (await (await page.request.get('/api/v1/admin/settings')).json()).isOpen)
    .toBe(false);
  await page.screenshot({ path: 'test-results/operations-controls.png' });
  await toggle.click();
  await expect
    .poll(async () => (await (await page.request.get('/api/v1/admin/settings')).json()).isOpen)
    .toBe(true);
});
test('image tags collapse to icons on desktop/touch, inherit product methods and only print terminal status', async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  await owner(page);
  const cat = await menu(page, 'Compact tags');
  const item = await product(page, cat.id, 'Tagged coffee', {
    tags: [
      'gluten-free',
      'lactose-free',
      'contains-alcohol',
      'vegan',
      'vegetarian',
      'spicy',
      'organic',
      'quinine',
    ],
    groups: [
      {
        id: 'cup',
        name: 'Cup',
        min: 0,
        max: 1,
        options: [{ id: 'cup-here', name: 'China', price: 0, serviceModes: ['dine-in'] }],
      },
    ],
  });
  const invitation = await (
    await page.request.post('/api/v1/admin/invitations', { headers, data: { label: 'Tags guest' } })
  ).json();
  const ctx = await browser.newContext();
  await ctx.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const guest = await ctx.newPage();
  await guest.goto(invitation.url);
  let card = guest.getByRole('button', { name: item.name, exact: true });
  await guest.locator('.shop-header').hover();
  const chip = card.locator('.food-tag').first();
  await expect(chip).toBeVisible();
  expect((await chip.boundingBox())!.width).toBeLessThanOrEqual(31);
  await card.locator('.product-visual').hover();
  await expect(card.locator('.food-tag-copy').first()).toHaveCSS('opacity', '1');
  await guest.screenshot({ path: 'test-results/tags-hover.png' });
  await ctx.close();
  const touch = await browser.newContext({ hasTouch: true, viewport: { width: 390, height: 844 } });
  await touch.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const mobile = await touch.newPage();
  await mobile.goto(invitation.url);
  await expect(
    mobile.getByRole('complementary', { name: 'Product property legend', exact: true }),
  ).toBeVisible();
  card = mobile.getByRole('button', { name: item.name, exact: true });
  await expect(card.locator('.food-tag-copy').first()).toHaveCSS('opacity', '0');
  await expect(card.locator('.image-food-tags')).toHaveAttribute('data-measured', 'true');
  await expect(card.locator('.food-tag')).toHaveCount(8);
  await mobile.screenshot({ path: 'test-results/tags-touch.png', fullPage: true });
  await page.getByRole('button', { name: 'Products', exact: true }).click();
  const adminCard = page
    .locator('.admin-product')
    .filter({ has: page.getByRole('heading', { name: item.name, exact: true }) });
  await adminCard.getByRole('button', { name: 'Edit product', exact: true }).click();
  const editor = page.getByRole('dialog');
  await editor.getByRole('button', { name: 'Order restrictions', exact: true }).click();
  await editor
    .getByRole('combobox', { name: 'Available for', exact: true })
    .selectOption('takeaway');
  await editor.getByRole('button', { name: /^Options/ }).click();
  await expect(editor.locator('.option-management-row .service-mode-editor')).toHaveCount(0);
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  const catalog = await (await page.request.get('/api/v1/catalog')).json();
  const saved = catalog.products.find((p: any) => p.id === item.id);
  expect(saved.groups[0].options[0].serviceModes).toBeUndefined();
  const settings = await (await page.request.get('/api/v1/admin/settings')).json();
  await page.request.put('/api/v1/admin/settings', {
    headers,
    data: {
      ...settings,
      acceptanceMode: 'manual',
      receipt: { ...settings.receipt, showStatus: true },
    },
  });
  for (const status of ['accepted', 'completed', 'cancelled', 'rejected']) {
    const result = await mobile.request.post('/api/v1/orders', {
      headers: { ...headers, 'idempotency-key': crypto.randomUUID() },
      data: {
        serviceMode: 'takeaway',
        items: [
          { productId: item.id, version: saved.version, quantity: 1, optionIds: [], note: '' },
        ],
        note: '',
      },
    });
    let order = (await result.json()).order;
    const steps =
      status === 'completed'
        ? ['accepted', 'ready', 'completed']
        : status === 'accepted'
          ? ['accepted']
          : [status];
    for (const next of steps)
      order = await (
        await page.request.post(`/api/v1/orders/${order.id}/status`, {
          headers,
          data: { version: order.version, status: next },
        })
      ).json();
    await page.goto(`/receipt?id=${order.id}`);
    if (status === 'accepted') await expect(page.locator('.receipt-live-status')).toBeVisible();
    await page.emulateMedia({ media: 'print' });
    if (status === 'accepted') await expect(page.locator('.receipt-live-status')).toBeHidden();
    else await expect(page.locator('.receipt-terminal-status')).toBeVisible();
    await page.emulateMedia({ media: 'screen' });
  }
  await touch.close();
});

test('guest review has readable icon controls, success celebrates before tracking and receipts update live', async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  await owner(page);
  const cat = await menu(page, 'Guest finish');
  await product(page, cat.id, 'Ceremony coffee', {
    serviceModes: ['takeaway'],
    price: 550,
    tags: ['vegan'],
    highlights: ['new', 'limited'],
  });
  const settings = await (await page.request.get('/api/v1/admin/settings')).json();
  await page.request.put('/api/v1/admin/settings', {
    headers,
    data: {
      ...settings,
      pricesEnabled: true,
      acceptanceMode: 'manual',
      receipt: { ...settings.receipt, showStatus: true },
    },
  });
  const invite = await (
    await page.request.post('/api/v1/admin/invitations', {
      headers,
      data: { label: 'Finish guest' },
    })
  ).json();
  const ctx = await browser.newContext();
  await ctx.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const guest = await ctx.newPage();
  await guest.clock.install();
  await guest.goto(invite.url);
  await guest.getByRole('button', { name: 'Ceremony coffee', exact: true }).click();
  await guest.getByRole('button', { name: /^Add to order/ }).click();
  const basket = guest.locator('.desktop-basket');
  await expect(basket.getByRole('button', { name: 'Edit item', exact: true })).toBeVisible();
  expect(
    (await basket.getByRole('button', { name: 'Edit item', exact: true }).textContent())!.trim(),
  ).toBe('');
  expect(
    await basket
      .locator('.line-content > strong')
      .evaluate((e) => parseFloat(getComputedStyle(e).fontSize)),
  ).toBeGreaterThanOrEqual(17);
  expect(
    await basket
      .locator('.line-price > strong')
      .evaluate((e) => parseFloat(getComputedStyle(e).fontSize)),
  ).toBeGreaterThanOrEqual(18);
  await basket.getByRole('button', { name: 'Increase quantity', exact: true }).click();
  await basket.getByRole('button', { name: 'Increase quantity', exact: true }).click();
  await basket.getByRole('button', { name: 'Decrease quantity', exact: true }).click();
  await basket.getByRole('button', { name: 'Review order', exact: true }).click();
  const review = guest.getByRole('dialog', { name: 'Check your order', exact: true });
  await expect(
    review.getByText('For here is unavailable for these items:', { exact: false }),
  ).toBeVisible();
  expect(
    await review.locator('.review-line').evaluate((e) => parseFloat(getComputedStyle(e).fontSize)),
  ).toBeGreaterThanOrEqual(17);
  await expect(review.getByRole('radio', { name: 'For here', exact: true })).toBeDisabled();
  await expect(review.getByRole('radio', { name: 'To take away', exact: true })).toHaveCSS(
    'opacity',
    '0',
  );
  await guest.screenshot({ path: 'test-results/guest-review-refined.png' });
  // Freeze timers to inspect the success stage at several viewport sizes, then verify its automatic continuation.
  await guest.clock.pauseAt(new Date(Date.now() + 1000));
  const submitted = guest.waitForResponse(
    (r) => r.request().method() === 'POST' && r.url().endsWith('/api/v1/orders'),
  );
  await review.getByRole('button', { name: 'Place order', exact: true }).click();
  const result = await (await submitted).json();
  expect(result.order.items[0].quantity).toBe(2);
  const success = guest.getByRole('dialog', { name: 'Good things are brewing.', exact: true });
  await expect(success).toBeVisible();
  expect(new URL(guest.url()).pathname).toBe('/');
  await guest.evaluate(() => {
    for (const animation of document.getAnimations()) {
      animation.pause();
      animation.currentTime = 1400;
    }
  });
  for (const [name, width, height] of [
    ['desktop', 1280, 800],
    ['mobile', 390, 844],
    ['landscape', 844, 390],
  ] as const) {
    await guest.setViewportSize({ width, height });
    await expect(
      success.getByRole('button', { name: 'Continue to live status', exact: true }),
    ).toBeVisible();
    expect(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await guest.screenshot({ path: `test-results/order-success-${name}.png` });
  }
  await guest.clock.runFor(3100);
  await expect(guest).toHaveURL(/\/track#/);
  await expect(success).toHaveClass(/success-leaving/);
  await success.evaluate((node) => {
    for (const animation of node.getAnimations())
      if (animation instanceof CSSTransition && animation.transitionProperty === 'opacity') {
        animation.pause();
        animation.currentTime = 225;
      }
  });
  const opacity = await success.evaluate((node) => Number(getComputedStyle(node).opacity));
  expect(opacity).toBeGreaterThan(0.05);
  expect(opacity).toBeLessThan(0.95);
  await expect(guest.locator('.tracking-page')).toHaveCount(1);
  await guest.screenshot({ path: 'test-results/success-tracker-fade.png' });
  await guest.clock.resume();
  await guest.getByRole('link', { name: 'Open receipt', exact: true }).click();
  await expect(guest.locator('.receipt .status')).toHaveText('Waiting for acceptance');
  const changed = await page.request.post(`/api/v1/orders/${result.order.id}/status`, {
    headers,
    data: { version: result.order.version, status: 'accepted' },
  });
  expect(changed.ok()).toBeTruthy();
  await expect(guest.locator('.receipt .status')).toHaveText('In preparation');
  const ready = await page.request.post(`/api/v1/orders/${result.order.id}/status`, {
    headers,
    data: { version: (await changed.json()).version, status: 'ready' },
  });
  expect(ready.ok()).toBeTruthy();
  await expect(guest.locator('.receipt .status')).toHaveText('Ready for pickup');
  await ctx.close();
});
test('property expansion keeps every animation frame single-line and fixed-height in both directions', async ({
  page,
  browser,
}) => {
  test.setTimeout(180000);
  await owner(page);
  const cat = await menu(page, 'Animation inspection');
  await product(page, cat.id, 'Frame coffee', {
    tags: ['lactose-free', 'vegan', 'gluten-free'],
    highlights: ['limited', 'new'],
    groups: [
      {
        id: 'extra',
        name: 'Extra',
        min: 0,
        max: 1,
        options: [{ id: 'bio', name: 'Organic', price: 0, tags: ['organic'] }],
      },
    ],
  });
  const invite = await (
    await page.request.post('/api/v1/admin/invitations', {
      headers,
      data: { label: 'Frame guest' },
    })
  ).json();
  const ctx = await browser.newContext();
  await ctx.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const guest = await ctx.newPage();
  await guest.goto(invite.url);
  await guest.evaluate(() => document.fonts.ready);
  const card = guest.getByRole('button', { name: 'Frame coffee', exact: true });
  await card.scrollIntoViewIfNeeded();
  await guest.locator('.shop-header').hover();
  await expect(card.locator('.image-food-tags')).toHaveAttribute('data-measured', 'true');
  const images: { time: number; direction: string; png: string }[] = [];
  for (const direction of ['open', 'close']) {
    if (direction === 'open') await card.locator('.product-visual').hover();
    else await guest.locator('.shop-header').hover();
    await card.evaluate((node) => {
      const panel = node.querySelector('.image-food-tags')!;
      (node as any).__frames = panel.getAnimations({ subtree: true });
      for (const animation of (node as any).__frames) {
        animation.pause();
        animation.currentTime = 0;
      }
    });
    for (let frame = 0; frame <= 21; frame++) {
      const time = (frame * 1000) / 60;
      const metrics = await card.evaluate((node, time) => {
        for (const animation of (node as any).__frames) animation.currentTime = time;
        return [...node.querySelectorAll('.food-tag')].map((chip) => ({
          height: parseFloat(getComputedStyle(chip).height),
          width: parseFloat(getComputedStyle(chip).width),
          wrap: getComputedStyle(chip.querySelector('.food-tag-copy')!).whiteSpace,
          x: new DOMMatrixReadOnly(getComputedStyle(chip).transform).m41,
          y: parseFloat(getComputedStyle(chip).top),
        }));
      }, time);
      for (const metric of metrics) {
        expect(metric.height).toBeCloseTo(29, 1);
        expect(metric.width).toBeGreaterThanOrEqual(28.9);
        expect(metric.wrap).toBe('nowrap');
      }
      for (let i = 0; i < metrics.length; i++) {
        for (const other of metrics.slice(i + 1)) {
          const chip = metrics[i];
          const overlapX =
            Math.min(chip.x + chip.width, other.x + other.width) - Math.max(chip.x, other.x);
          const overlapY =
            Math.min(chip.y + chip.height, other.y + other.height) - Math.max(chip.y, other.y);
          expect(
            overlapX > 0.5 && overlapY > 0.5,
            `${direction} at ${time} ms: chips overlap`,
          ).toBe(false);
        }
      }
      const png = await card.locator('.product-visual').screenshot({
        path: `test-results/tag-${direction}-${String(frame).padStart(2, '0')}.png`,
      });
      images.push({ time, direction, png: png.toString('base64') });
    }
    await card.evaluate((node) => {
      for (const animation of (node as any).__frames) animation.finish();
    });
  }
  const gallery = await ctx.newPage();
  await gallery.setViewportSize({ width: 1240, height: 1000 });
  for (const direction of ['open', 'close']) {
    await gallery.setContent(
      `<html><head><style>body{margin:16px;background:#faf8f2;font:14px Arial}main{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}figure{margin:0}img{width:100%;display:block}figcaption{padding:5px}</style></head><body><h2>Tag animation · ${direction} · 60 fps</h2><main>${images
        .filter((f) => f.direction === direction)
        .map(
          (f) =>
            `<figure><img src="data:image/png;base64,${f.png}"><figcaption>${Math.round(f.time)} ms</figcaption></figure>`,
        )
        .join('')}</main></body></html>`,
    );
    await gallery.screenshot({ path: `test-results/tag-${direction}-frames.png`, fullPage: true });
  }
  await ctx.close();
});

test('mobile cards keep overlay gaps, omit method chips, use one basket heading and explain live menu changes', async ({
  page,
  browser,
}) => {
  await owner(page);
  const cat = await menu(page, 'Mobile spacing');
  const item = await product(page, cat.id, 'Mobile latte', {
    serviceModes: ['dine-in', 'takeaway'],
    signature: true,
    highlights: ['limited', 'new', 'bestseller'],
    tags: ['caffeine-free'],
    groups: [
      {
        id: 'extras',
        name: 'Extras',
        min: 0,
        max: 1,
        options: [
          {
            id: 'extra',
            name: 'A special extra with a longer name',
            serviceModes: ['takeaway'],
            defaultActive: true,
            price: 0,
          },
        ],
      },
    ],
  });
  await product(page, cat.id, 'Unavailable latte', { available: false });
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: original.timezone,
    weekday: 'short',
  }).format(new Date());
  await product(page, cat.id, 'Later signature', {
    signature: true,
    availability: [
      {
        days: [(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(weekday) + 1) % 7],
        start: '12:00',
        end: '13:00',
      },
    ],
  });
  const invite = await (
    await page.request.post('/api/v1/admin/invitations', {
      headers,
      data: { label: 'Mobile guest' },
    })
  ).json();
  const ctx = await browser.newContext({
    viewport: { width: 393, height: 852 },
    isMobile: true,
    hasTouch: true,
  });
  await ctx.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const guest = await ctx.newPage();
  await guest.goto(invite.url);
  await guest.getByRole('button', { name: /^Categories:/ }).click();
  await guest.getByRole('button', { name: cat.name, exact: true }).click();
  const card = guest
    .locator('.menu-category-group')
    .getByRole('button', { name: item.name, exact: true });
  await expect(card.locator('.product-image-footer .product-badges')).toHaveCSS('row-gap', '8px');
  await expect(card.locator('.service-mode-badge')).toHaveCount(0);
  const visualHeight = await card
    .locator('.product-visual')
    .evaluate((node) => getComputedStyle(node).height);
  await expect(card.locator('.product-image-content > .drink-art')).toHaveCSS(
    'height',
    visualHeight,
  );
  await expect(
    guest.locator('.signature-picks').getByRole('button', { name: 'Later signature', exact: true }),
  ).toHaveCount(0);
  const unavailable = guest.getByRole('button', { name: 'Unavailable latte', exact: true });
  await expect(unavailable.locator('.product-visual')).toHaveCSS('height', visualHeight);
  expect(
    await unavailable
      .locator('.product-state')
      .evaluate((node) => parseFloat(getComputedStyle(node).width)),
  ).toBeGreaterThan(65);
  await guest.screenshot({ path: 'test-results/mobile-product-spacing.png', fullPage: true });
  await card.click();
  const detail = guest.getByRole('dialog', { name: item.name, exact: true });
  await expect(detail.locator('.service-mode-badge')).toBeVisible();
  await guest.screenshot({ path: 'test-results/mobile-product-details.png' });
  await detail.getByRole('button', { name: /^Add to order/ }).click();
  await guest.locator('.mobile-basket-button').click();
  const cart = guest.locator('.guest-cart');
  await expect(cart.getByRole('heading', { name: /Your order/ })).toHaveCount(1);
  await expect(cart.locator('.service-mode-badge')).toBeVisible();
  await guest.screenshot({ path: 'test-results/mobile-basket-spacing.png' });
  const { id, version, orderable, categoryUnavailable, ...input } = item;
  expect(
    (
      await page.request.put(`/api/v1/admin/products/${id}`, {
        headers,
        data: { ...input, available: false },
      })
    ).ok(),
  ).toBeTruthy();
  await expect(cart.locator('.catalog-change-notice')).toBeVisible();
  await cart.getByRole('button', { name: 'Update cart', exact: true }).click();
  await expect(cart.locator('.basket-line')).toHaveCount(0);
  await ctx.close();
});

test('confirmation variants and acceptance deadlines save and the display package controls settings and POS navigation', async ({
  page,
  browser,
}) => {
  await owner(page);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const nav = page.locator('.settings-nav');
  await expect(nav.getByRole('heading', { name: 'Core functions', exact: true })).toBeVisible();
  await nav.getByRole('button', { name: 'Appearance', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Placeholders', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Order tracker', exact: true }).click();
  const settings = page.locator('.success-settings');
  await settings
    .getByRole('group', { name: 'Confirmation heading', exact: true })
    .getByRole('textbox', { name: 'English', exact: true })
    .fill('All set!');
  await settings.getByLabel('Duration (seconds)', { exact: true }).fill('2');
  for (const variant of ['coffee', 'ticket', 'celebration']) {
    await settings.getByLabel('Animation variant', { exact: true }).selectOption(variant);
    await settings
      .getByLabel('Confirmation background', { exact: true })
      .selectOption(variant === 'ticket' ? 'light' : 'dark');
    await settings.getByRole('button', { name: 'Preview confirmation', exact: true }).click();
    const preview = page.getByRole('dialog', { name: 'All set!', exact: true });
    await expect(preview).toBeVisible();
    await preview.evaluate((node) =>
      node.getAnimations({ subtree: true }).forEach((a) => {
        a.pause();
        a.currentTime = 1400;
      }),
    );
    await page.screenshot({ path: `test-results/success-variant-${variant}.png` });
    await preview.getByRole('button', { name: 'Continue to live status', exact: true }).click();
  }
  await settings.getByRole('switch', { name: 'Show success animation', exact: true }).uncheck();
  await nav.getByRole('button', { name: 'Order acceptance', exact: true }).click();
  await page
    .getByRole('switch', { name: 'Automatically decline unanswered orders', exact: true })
    .check();
  await page.getByLabel('Decline after (minutes)', { exact: true }).fill('7');
  await nav.getByRole('button', { name: 'Feature packages', exact: true }).click();
  await page.getByRole('switch', { name: 'Pickup display', exact: true }).uncheck();
  await expect(nav.getByRole('button', { name: 'Pickup display', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Save settings', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
  const saved = await (await page.request.get('/api/v1/admin/settings')).json();
  expect(saved).toMatchObject({
    pickupDisplayEnabled: false,
    autoRejectAfterMinutes: 7,
    appearance: {
      tracker: {
        success: {
          enabled: false,
          variant: 'celebration',
          durationSeconds: 2,
          titleEn: 'All set!',
        },
      },
    },
  });
  const invitation = await (
    await page.request.post('/api/v1/admin/invitations', {
      headers,
      data: { label: 'No celebration' },
    })
  ).json();
  const guestContext = await browser.newContext();
  await guestContext.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const guest = await guestContext.newPage();
  await guest.goto(invitation.url);
  await guest.getByRole('button', { name: 'Espresso', exact: true }).click();
  await guest.getByRole('button', { name: /^Add to order/ }).click();
  await guest.getByRole('button', { name: 'Review order', exact: true }).click();
  await guest
    .getByRole('dialog', { name: 'Check your order', exact: true })
    .getByRole('radio', { name: 'For here', exact: true })
    .check();
  await guest.getByRole('button', { name: 'Place order', exact: true }).click();
  await expect(guest).toHaveURL(/\/track#/);
  await expect(guest.locator('.order-success')).toHaveCount(0);
  await guestContext.close();
  const ops = await page.context().newPage();
  await ops.goto('/operations/#/display');
  await expect(ops.getByRole('button', { name: 'New order', exact: true })).toBeVisible({
    timeout: 60000,
  });
  await expect(ops.getByRole('button', { name: 'Pickup display', exact: true })).toHaveCount(0);
  await page.getByRole('switch', { name: 'Pickup display', exact: true }).check();
  await page.getByRole('button', { name: 'Configure pickup display', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Create pairing link', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Save settings', exact: true }).click();
  await expect(ops.getByRole('button', { name: 'Pickup display', exact: true })).toBeVisible();
  await ops.close();
});

test('only image hover expands property labels and POS explains unavailable basket positions before submission', async ({
  page,
  browser,
}) => {
  await owner(page);
  const cat = await menu(page, 'Live catalog');
  const item = await product(page, cat.id, 'Changeable latte', { tags: ['caffeine-free'] });
  await page.getByRole('button', { name: 'Products', exact: true }).click();
  const section = page.getByRole('region', { name: cat.name, exact: true });
  await expect(section.getByRole('heading', { name: cat.name, exact: true })).toBeVisible();
  const invite = await (
    await page.request.post('/api/v1/admin/invitations', {
      headers,
      data: { label: 'Hover guest' },
    })
  ).json();
  const ctx = await browser.newContext();
  await ctx.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const guest = await ctx.newPage();
  await guest.goto(invite.url);
  const card = guest.getByRole('button', { name: item.name, exact: true });
  await card.getByRole('heading', { name: item.name, exact: true }).hover();
  await expect(card.locator('.food-tag')).toHaveCSS('width', '29px');
  await card.locator('.product-visual').hover();
  await expect
    .poll(() =>
      card.locator('.food-tag').evaluate((node) => parseFloat(getComputedStyle(node).width)),
    )
    .toBeGreaterThan(80);
  const ops = await page.context().newPage();
  await ops.goto('/operations/');
  await ops.getByRole('button', { name: 'New order', exact: true }).click({ timeout: 60000 });
  await ops
    .getByRole('button', { name: new RegExp(item.name) })
    .first()
    .click();
  await ops.getByRole('button', { name: 'Add to order', exact: true }).click();
  const { id, version, orderable, categoryUnavailable, ...input } = item;
  await page.request.put(`/api/v1/admin/products/${id}`, {
    headers,
    data: { ...input, available: false },
  });
  await ops.getByRole('button', { name: 'Menu updated', exact: true }).click();
  await expect(
    ops.getByText('The menu changed. Update and review your cart before ordering.', {
      exact: true,
    }),
  ).toBeVisible();
  await ops.getByRole('button', { name: 'Update cart', exact: true }).click();
  await expect(ops.getByRole('button', { name: 'Submit order', exact: true })).toHaveCount(0);
  await ctx.close();
  await ops.close();
});

test('guest category selection, image gradients and collapsed unavailable alcohol properties stay consistent', async ({
  page,
  browser,
}) => {
  await owner(page);
  const cat = await menu(page, 'Evening drinks');
  const available = await product(page, cat.id, 'Evening fizz', {
    tags: ['contains-alcohol', 'organic'],
    highlights: ['limited', 'new'],
  });
  await product(page, cat.id, 'Unavailable fizz', {
    available: false,
    tags: ['contains-alcohol', 'organic'],
    highlights: ['limited'],
  });
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: original.timezone,
    weekday: 'short',
  }).format(new Date());
  await product(page, cat.id, 'Later fizz', {
    tags: ['contains-alcohol', 'organic'],
    availability: [
      {
        days: [(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(weekday) + 1) % 7],
        start: '12:00',
        end: '13:00',
      },
    ],
  });
  const invite = await (
    await page.request.post('/api/v1/admin/invitations', {
      headers,
      data: { label: 'Overlay guest' },
    })
  ).json();
  const ctx = await browser.newContext();
  await ctx.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const guest = await ctx.newPage();
  await guest.goto(invite.url);
  const all = guest.locator('.category-tabs').getByRole('button', { name: 'All', exact: true });
  const category = guest
    .locator('.category-tabs')
    .getByRole('button', { name: cat.name, exact: true });
  await expect(all).toHaveAttribute('aria-pressed', 'true');
  await expect(all.locator('svg')).toHaveCount(1);
  await expect(category).toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)');
  const idle = await category.evaluate((node) => getComputedStyle(node).backgroundColor);
  await category.hover();
  await expect
    .poll(() => category.evaluate((node) => getComputedStyle(node).backgroundColor))
    .not.toBe(idle);
  await category.click();
  await expect(category).toHaveAttribute('aria-pressed', 'true');
  await expect(all).toHaveAttribute('aria-pressed', 'false');
  await expect(category).not.toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)');
  const live = guest.getByRole('button', { name: available.name, exact: true });
  await expect(live.locator('.food-tag-contains-alcohol svg.lucide-wine')).toHaveCount(1);
  expect(
    await live
      .locator('.product-visual')
      .evaluate((node) => getComputedStyle(node, '::before').backgroundImage),
  ).toContain('linear-gradient');
  await live.locator('.product-visual').hover();
  await expect
    .poll(() =>
      live
        .locator('.food-tag-contains-alcohol')
        .evaluate((node) => parseFloat(getComputedStyle(node).width)),
    )
    .toBeGreaterThan(80);
  const unavailable = guest.getByRole('button', { name: 'Unavailable fizz', exact: true });
  const timed = guest.getByRole('button', { name: 'Later fizz', exact: true });
  for (const card of [unavailable, timed]) {
    await card.locator('.product-visual').hover();
    await expect(card.locator('.food-tag-contains-alcohol')).toHaveCSS('width', '29px');
    await expect(card.locator('.food-tag-contains-alcohol .food-tag-copy')).toHaveCSS(
      'opacity',
      '0',
    );
    await expect(card.locator('.product-image-content')).toHaveCSS('filter', 'grayscale(0.85)');
    const layers = await card.locator('.product-image-content').evaluate((node) => ({
      veil: getComputedStyle(node, '::after').backgroundColor,
      veilZ: Number(getComputedStyle(node, '::after').zIndex),
      tagsZ: Number(getComputedStyle(node.querySelector('.product-image-tags')!).zIndex),
    }));
    expect(layers.veil).toBe('rgba(233, 236, 232, 0.55)');
    expect(layers.veilZ).toBeGreaterThan(layers.tagsZ);
  }
  await timed.focus();
  await expect(timed.locator('.food-tag-contains-alcohol')).toHaveCSS('width', '29px');
  await guest.locator('.product-filters summary').click();
  await guest.getByRole('button', { name: 'Contains alcohol', exact: true }).click();
  await expect(guest.getByRole('button', { name: available.name, exact: true })).toBeVisible();
  await expect(guest.getByRole('button', { name: 'Alcohol-free', exact: true })).toHaveCount(0);
  await guest.locator('.menu-category-group').scrollIntoViewIfNeeded();
  await guest.screenshot({
    path: 'test-results/category-image-overlays-desktop.png',
    fullPage: true,
  });
  const mobile = await browser.newContext({
    viewport: { width: 393, height: 852 },
    isMobile: true,
    hasTouch: true,
  });
  await mobile.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const phone = await mobile.newPage();
  await phone.goto(invite.url);
  await phone.getByRole('button', { name: /^Categories:/ }).click();
  await phone.getByRole('button', { name: cat.name, exact: true }).click();
  await phone.locator('.menu-category-group').scrollIntoViewIfNeeded();
  await phone.screenshot({
    path: 'test-results/category-image-overlays-mobile.png',
    fullPage: true,
  });
  // Square/list layouts share the same image layer and keep it sized to the containing visual.
  const settings = await (await page.request.get('/api/v1/admin/settings')).json();
  await page.request.put('/api/v1/admin/settings', {
    headers,
    data: {
      ...settings,
      appearance: {
        ...settings.appearance,
        guest: { ...settings.appearance.guest, layout: 'list', imageShape: 'square' },
      },
    },
  });
  await expect(phone.locator('.shop-page')).toHaveClass(/guest-layout-list/);
  const visual = phone
    .getByRole('button', { name: available.name, exact: true })
    .locator('.product-visual');
  const height = await visual.evaluate((node) => getComputedStyle(node).height);
  await expect(visual.locator('.product-image-content')).toHaveCSS('height', height);
  await mobile.close();
  await ctx.close();
});

test('administration keeps navigation fixed while only settings content scrolls and package controls remain readable', async ({
  page,
}) => {
  await owner(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  const cat = await menu(page, 'Sticky workspace');
  for (let i = 0; i < 5; i++) await product(page, cat.id, `Workspace coffee ${i}`);
  await page.getByRole('button', { name: 'Products', exact: true }).click();
  await page.locator('.admin-category-section').last().scrollIntoViewIfNeeded();
  await expect(page.locator('.admin-header')).toHaveCSS('position', 'sticky');
  expect(
    await page.locator('.admin-header').evaluate((node) => node.getBoundingClientRect().top),
  ).toBeCloseTo(0, 0);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const nav = page.locator('.settings-nav'),
    form = page.locator('.settings-form');
  await nav.getByRole('button', { name: 'Appearance', exact: true }).click();
  await page.getByRole('button', { name: 'Order tracker', exact: true }).click();
  const top = await nav.evaluate((node) => node.getBoundingClientRect().top);
  await form.evaluate((node) => (node.scrollTop = node.scrollHeight));
  expect(await form.evaluate((node) => node.scrollTop)).toBeGreaterThan(300);
  expect(await nav.evaluate((node) => node.getBoundingClientRect().top)).toBeCloseTo(top, 0);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  const save = page.getByRole('button', { name: 'Save settings', exact: true });
  const box = await save.boundingBox();
  expect(box!.y + box!.height).toBeLessThanOrEqual(800);
  await page.screenshot({ path: 'test-results/settings-sticky-desktop.png' });
  await nav.getByRole('button', { name: 'Order acceptance', exact: true }).click();
  for (const label of await form.locator(':scope > .setting-toggle > span').all()) {
    expect(
      await label.evaluate((node) => parseFloat(getComputedStyle(node).fontSize)),
    ).toBeGreaterThanOrEqual(16);
  }
  await expect(
    page.getByRole('switch', { name: 'Separate queue and preparation', exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: 'test-results/settings-acceptance-desktop.png' });
  await nav.getByRole('button', { name: 'Feature packages', exact: true }).click();
  expect(await form.evaluate((node) => node.scrollTop)).toBe(0);
  await expect(page.locator('.feature-package-header')).toHaveCount(4);
  await page.getByRole('switch', { name: 'Prices', exact: true }).check();
  await page.getByLabel('Currency', { exact: true }).fill('GBP');
  await page.getByRole('switch', { name: 'POS discounts', exact: true }).check();
  await save.click();
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
  const saved = await (await page.request.get('/api/v1/admin/settings')).json();
  expect(saved).toMatchObject({ pricesEnabled: true, currency: 'GBP', discountsEnabled: true });
  await form.evaluate((node) => (node.scrollTop = 0));
  await page.screenshot({ path: 'test-results/feature-packages-desktop.png' });
  await page.setViewportSize({ width: 393, height: 852 });
  await page.getByLabel('Currency', { exact: true }).scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(393);
  const mobileSave = await page.getByRole('button', { name: 'Saved', exact: true }).boundingBox();
  expect(mobileSave!.y + mobileSave!.height).toBeLessThanOrEqual(852);
  await page.screenshot({ path: 'test-results/feature-packages-mobile.png' });
});

test('pending POS orders show the acceptance countdown and clear it when the deadline policy is disabled', async ({
  page,
  browser,
}) => {
  await owner(page);
  const settings = await (await page.request.get('/api/v1/admin/settings')).json();
  await page.request.put('/api/v1/admin/settings', {
    headers,
    data: { ...settings, acceptanceMode: 'manual', autoRejectAfterMinutes: 1 },
  });
  const cat = await menu(page, 'Acceptance clock');
  const item = await product(page, cat.id, 'Acceptance coffee');
  const invitation = await (
    await page.request.post('/api/v1/admin/invitations', {
      headers,
      data: { label: 'Acceptance guest' },
    })
  ).json();
  const ctx = await browser.newContext();
  const guest = await ctx.newPage();
  await guest.goto(invitation.url);
  await expect(guest.getByRole('button', { name: item.name, exact: true })).toBeVisible();
  const response = await guest.request.post(new URL('/api/v1/orders', page.url()).href, {
    headers: { ...headers, 'idempotency-key': crypto.randomUUID() },
    data: {
      serviceMode: 'dine-in',
      items: [{ productId: item.id, version: item.version, quantity: 1, optionIds: [], note: '' }],
      note: '',
    },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const result = await response.json();
  expect(result.order.status).toBe('pending');
  const ops = await page.context().newPage();
  // Age this one client-side ticket; server acceptance/rejection remains authoritative.
  let created: string | undefined;
  await ops.route('**/api/v1/bootstrap**', async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    created ??= new Date(Date.now() - 46000).toISOString();
    if (data.orders)
      data.orders = data.orders.map((order: any) =>
        order.id === result.order.id ? { ...order, createdAt: created } : order,
      );
    await route.fulfill({ response, json: data });
  });
  await ops.goto('/operations/#/orders');
  await expect(ops.getByRole('group', { name: /Time to accept.*Acceptance coffee/ })).toBeVisible({
    timeout: 60000,
  });
  await expect(
    ops.getByRole('group', { name: /Time to accept.*Acceptance coffee/ }),
  ).toHaveAccessibleName(/00:(1[012]|0[6-9])/, { timeout: 10000 });
  await ops.screenshot({ path: 'test-results/pending-acceptance-countdown.png' });
  await expect(
    ops.getByRole('group', { name: /Time to accept.*Acceptance coffee/ }),
  ).toHaveAccessibleName(/00:05/, { timeout: 15000 });
  await ops.screenshot({ path: 'test-results/pending-acceptance-urgent.png' });
  await page.request.put('/api/v1/admin/settings', {
    headers,
    data: { ...settings, acceptanceMode: 'manual', autoRejectAfterMinutes: 0 },
  });
  await expect(ops.getByRole('group', { name: /Time to accept.*Acceptance coffee/ })).toHaveCount(
    0,
  );
  await page.request.post(`/api/v1/orders/${result.order.id}/status`, {
    headers,
    data: { status: 'rejected', version: result.order.version },
  });
  await ops.close();
  await ctx.close();
});
