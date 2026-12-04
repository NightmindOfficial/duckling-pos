import { test, expect, type Page } from '@playwright/test';
import { useOwnerSession } from './helpers/owner';

const headers = { 'x-duckling-request': '1' };
test.use({ actionTimeout: 15000 });
let original: any;
const categories: string[] = [];
async function owner(page: Page) {
  await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  await useOwnerSession(page);
  original = await (await page.request.get('/api/v1/admin/settings')).json();
  await page.request.put('/api/v1/admin/settings', {
    headers,
    data: {
      ...original,
      locale: 'en',
      isOpen: true,
      acceptanceMode: 'always',
      pricesEnabled: false,
    },
  });
  await page.goto('/admin');
}
async function category(page: Page, name: string) {
  const response = await page.request.post('/api/v1/admin/categories', {
    headers,
    data: { name, color: '#e4ebd9', sort: 99, availability: [] },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const value = await response.json();
  categories.push(value.id);
  return value;
}
async function product(page: Page, categoryId: string, name: string, extra: object = {}) {
  const response = await page.request.post('/api/v1/admin/products', {
    headers,
    data: {
      name,
      description: 'A test coffee with a little character.',
      categoryId,
      price: 450,
      available: true,
      archived: false,
      image: '',
      color: '#e4ebd9',
      sort: 99,
      groups: [],
      ...extra,
    },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  return response.json();
}
async function save(page: Page) {
  await page.getByRole('button', { name: 'Save settings', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
}
function closedPeriods(timezone: string) {
  const day = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: timezone }).format(
    new Date(),
  );
  return [
    {
      days: [(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(day) + 1) % 7],
      start: '18:00',
      end: '23:00',
    },
  ];
}
test.afterEach(async ({ page }) => {
  const catalog = await (await page.request.get('/api/v1/catalog')).json();
  for (const id of categories.splice(0))
    if (catalog.categories.some((c: any) => c.id === id))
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
});

test('guest appearance customizes compact signature picks, category notices and pricing, and shows dietary image chips', async ({
  page,
  browser,
}) => {
  await owner(page);
  const cat = await category(page, 'Evening favourites');
  await product(page, cat.id, 'House signature', {
    signature: true,
    tags: ['vegan', 'gluten-free'],
    highlights: ['new'],
  });
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Appearance', exact: true }).click();
  await page.getByRole('button', { name: 'Guest ordering interface', exact: true }).click();
  const signature = page.locator('.signature-settings');
  await signature.getByLabel('Heading (English)', { exact: true }).fill('House favourites');
  await signature.getByLabel('Text (English)', { exact: true }).fill('Selected by our baristas.');
  await signature.getByLabel('Spotlight colour', { exact: true }).fill('#f5dfd6');
  await signature.getByLabel('Spotlight layout', { exact: true }).selectOption('grid');
  await signature.getByLabel('Spotlight style', { exact: true }).selectOption('outlined');
  await signature.getByLabel('Show highlight badges', { exact: true }).uncheck();
  await save(page);
  await page.getByRole('button', { name: 'Placeholders', exact: true }).click();
  await page.getByLabel('Placeholder', { exact: true }).selectOption('closedCategory');
  await page.getByLabel('Heading (English)', { exact: true }).fill('Cocktails after dark');
  await page.getByLabel('Text (English)', { exact: true }).fill('Our evening menu returns soon.');
  await page.getByLabel('Symbol', { exact: true }).selectOption('none');
  await page.getByLabel('Style', { exact: true }).selectOption('outlined');
  await page.getByLabel('Show opening countdown', { exact: true }).uncheck();
  await save(page);
  await page.getByRole('button', { name: 'Feature packages', exact: true }).click();
  await page.getByLabel('Currency', { exact: true }).fill('GBP');
  await save(page);
  await page.getByRole('button', { name: 'System', exact: true }).click();
  await expect(page.getByLabel('Currency', { exact: true })).toHaveCount(0);
  const link = await (
    await page.request.post('/api/v1/admin/invitations', {
      headers,
      data: { label: 'Spotlight guest' },
    })
  ).json();
  const context = await browser.newContext();
  await context.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const guest = await context.newPage();
  await guest.goto(link.url);
  const hero = guest.getByRole('region', { name: 'House favourites', exact: true });
  await expect(hero).toContainText('Selected by our baristas.');
  const pick = hero.locator('.product-card');
  await expect(pick).toHaveCount(1);
  expect((await pick.boundingBox())!.width).toBeLessThan(250);
  await expect(pick.locator('.product-badges')).toHaveCount(0);
  await expect(pick.locator('.product-image-tags')).toContainText('Vegan');
  await expect(pick.locator('.product-image-tags')).toContainText('Gluten-free');
  await guest.screenshot({ path: 'test-results/signature-customized.png' });
  await pick.click();
  await guest.getByRole('button', { name: 'Add to order', exact: true }).click();
  await guest.getByRole('button', { name: 'Review order', exact: true }).click();
  const review = guest.getByRole('dialog', { name: 'Check your order', exact: true });
  await expect(review.getByText('Free of charge', { exact: true })).toHaveCount(0);
  await expect(review.getByText('No payment is collected.', { exact: true })).toHaveCount(0);
  await review.getByRole('button', { name: 'Close', exact: true }).click();
  await page.request.put(`/api/v1/admin/categories/${cat.id}`, {
    headers,
    data: { ...cat, availability: closedPeriods(original.timezone) },
  });
  await guest.getByRole('button', { name: cat.name, exact: true }).click();
  const notice = guest.locator('.closed-category-placeholder');
  await expect(notice).toContainText('Cocktails after dark');
  await expect(notice).toContainText('Our evening menu returns soon.');
  await expect(notice.locator('.opening-countdown')).toHaveCount(0);
  await expect(notice.locator('.placeholder-icon')).toHaveCount(0);
  await context.close();
});

test('product editors reorder options and groups by drag and keyboard, then delete products and confirmed categories', async ({
  page,
}) => {
  // Keep the destination below the fold to cover keyboard scrolling as well.
  await page.setViewportSize({ width: 1280, height: 600 });
  await owner(page);
  const cat = await category(page, 'Managed category');
  const coffee = await product(page, cat.id, 'Reorder coffee', {
    groups: [
      {
        id: 'milk',
        name: 'Milk',
        min: 0,
        max: 1,
        options: [
          { id: 'cow', name: 'Cow', price: 0 },
          { id: 'oat', name: 'Oat', price: 0 },
        ],
      },
      {
        id: 'syrup',
        name: 'Syrup',
        min: 0,
        max: 1,
        options: [{ id: 'vanilla', name: 'Vanilla', price: 0 }],
      },
    ],
  });
  const other = await product(page, cat.id, 'Other managed coffee');
  await page.getByRole('button', { name: 'Products', exact: true }).click();
  const card = page
    .locator('.admin-product')
    .filter({ has: page.getByRole('heading', { name: coffee.name, exact: true }) });
  await card.getByRole('button', { name: 'Edit product', exact: true }).click();
  const editor = page.getByRole('dialog');
  await editor.getByRole('button', { name: /^Options/ }).click();
  const cow = editor.getByRole('button', { name: 'Move option: Cow', exact: true });
  const oat = editor.getByRole('button', { name: 'Move option: Oat', exact: true });
  await cow.scrollIntoViewIfNeeded();
  const from = (await cow.boundingBox())!,
    to = (await oat.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect(
    editor
      .getByRole('group', { name: 'Milk', exact: true })
      .getByLabel('Option name', { exact: true })
      .first(),
  ).toHaveValue('Oat');
  const milk = editor.getByRole('button', { name: 'Move option group: Milk', exact: true });
  await milk.scrollIntoViewIfNeeded();
  await milk.focus();
  await milk.press('Space');
  await expect(milk).toHaveAttribute('aria-pressed', 'true');
  // A large group can scroll the editor before reaching its next drop target.
  const movement = editor.getByRole('status').filter({ hasText: /^Draggable item milk / });
  await expect(async () => {
    await milk.press('ArrowDown');
    await expect(movement).toHaveText('Draggable item milk was moved over droppable area syrup.', {
      timeout: 1000,
    });
  }).toPass({ timeout: 10000, intervals: [100] });
  await milk.press('Space');
  await expect(
    editor.getByRole('textbox', { name: 'Option group', exact: true }).first(),
  ).toHaveValue('Syrup');
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(editor).toHaveCount(0);
  const catalog = await (await page.request.get('/api/v1/catalog')).json();
  const saved = catalog.products.find((p: any) => p.id === coffee.id);
  expect(saved.groups.map((g: any) => g.name)).toEqual(['Syrup', 'Milk']);
  expect(saved.groups[1].options.map((o: any) => o.name)).toEqual(['Oat', 'Cow']);
  await card.getByRole('button', { name: 'Edit product', exact: true }).click();
  await page.getByRole('button', { name: 'Delete product', exact: true }).click();
  await page.getByRole('button', { name: 'Delete permanently', exact: true }).click();
  await expect(card).toHaveCount(0);
  await page.locator('.category-management summary').click();
  await page.getByRole('button', { name: cat.name, exact: true }).click();
  await page.getByRole('button', { name: 'Delete category', exact: true }).click();
  const deletion = page.getByRole('dialog', { name: 'Delete category', exact: true });
  await expect(deletion).toContainText(other.name);
  await expect(
    deletion.getByRole('button', { name: 'Delete permanently', exact: true }),
  ).toBeDisabled();
  await deletion
    .getByLabel('Delete the category and all products inside it', { exact: true })
    .check();
  await deletion.getByRole('button', { name: 'Delete permanently', exact: true }).click();
  await expect(deletion).toHaveCount(0);
  const remaining = await (await page.request.get('/api/v1/catalog')).json();
  expect(remaining.categories.some((c: any) => c.id === cat.id)).toBe(false);
  expect(remaining.products.some((p: any) => p.id === other.id)).toBe(false);
});

test('POS can submit time-limited products only after confirmation', async ({ page }) => {
  test.setTimeout(120000);
  await owner(page);
  const cat = await category(page, 'Late service');
  await page.request.put(`/api/v1/admin/categories/${cat.id}`, {
    headers,
    data: { ...cat, availability: closedPeriods(original.timezone) },
  });
  const item = await product(page, cat.id, 'Late service coffee');
  await page.goto('/operations/');
  await page.getByRole('button', { name: item.name, exact: true }).click({ timeout: 60000 });
  await expect(
    page.getByText(
      'This product is outside its ordering periods. Confirm the exception when submitting the order.',
      { exact: true },
    ),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Add to order', exact: true }).click();
  const submit = page.getByRole('button', { name: 'Submit order', exact: true });
  await expect(submit).toBeEnabled();
  expect((await submit.boundingBox())!.height).toBeGreaterThanOrEqual(56);
  await page.screenshot({ path: 'test-results/pos-cart-submit.png' });
  await submit.click();
  await expect(
    page.getByText('Submit order outside product ordering periods?', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  const sent = page.waitForRequest(
    (request) => request.method() === 'POST' && request.url().endsWith('/api/v1/orders'),
  );
  await submit.click();
  await page.getByRole('button', { name: 'Send anyway', exact: true }).click();
  expect((await sent).postDataJSON().productHoursConfirmed).toBe(true);
  await expect(page.getByText(/Order sent/)).toBeVisible();
  await page.screenshot({ path: 'test-results/pos-submit-refined.png' });
});
