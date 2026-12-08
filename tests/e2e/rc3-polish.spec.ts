import { expect, test } from '@playwright/test';
import { useOwnerSession } from './helpers/owner';
import { fillFlutterField } from './helpers/flutter';
const headers = { 'x-duckling-request': '1' };

test('404 copy and animation can be customized through Placeholders', async ({ page }) => {
  await useOwnerSession(page);
  await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const original = await (await page.request.get('/api/v1/admin/settings')).json();
  try {
    await page.goto('/a-little-detour');
    await expect(
      page.getByRole('heading', { name: 'This page wandered off.', exact: true }),
    ).toBeVisible();
    await expect(page.locator('.not-found-art .lucide-coffee')).toHaveCount(0);
    await page.goto('/admin?tab=Settings&section=Appearance');
    await page.getByRole('button', { name: 'Placeholders', exact: true }).click();
    await page.getByLabel('Placeholder', { exact: true }).selectOption('notFound');
    await page.getByLabel('Heading (English)', { exact: true }).fill('A little detour');
    await page
      .getByLabel('Text (English)', { exact: true })
      .fill('Let’s get you back to the menu.');
    await page.getByLabel('Button label (English)', { exact: true }).fill('Return to the menu');
    await page.getByLabel('Animation', { exact: true }).selectOption('float');
    await page.getByRole('switch', { name: 'Show 404 code', exact: true }).uncheck();
    await page.getByRole('button', { name: 'Save settings', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
    const response = await page.goto('/a-little-detour');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'A little detour', exact: true })).toBeVisible();
    await expect(page.locator('.not-found-float')).toBeVisible();
    await expect(page.locator('.not-found-art > span')).toHaveCount(0);
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
      await page.screenshot({ path: `test-results/rc3-custom-404-${width}-en.png` });
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.locator('.lost-symbol')).toHaveCSS('animation-name', 'none');
    await page.getByRole('link', { name: 'Return to the menu', exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
  } finally {
    await page.request.put('/api/v1/admin/settings', { headers, data: original });
  }
});

test('POS basket editing restores the existing configuration and replaces the same position', async ({
  page,
}) => {
  await useOwnerSession(page);
  const original = await (await page.request.get('/api/v1/admin/settings')).json();
  const catalog = await (await page.request.get('/api/v1/catalog')).json();
  let product: any;
  try {
    await page.request.put('/api/v1/admin/settings', {
      headers,
      data: { ...original, locale: 'en', orderMethodsEnabled: false },
    });
    const response = await page.request.post('/api/v1/admin/products', {
      headers,
      data: {
        name: 'Configurable treat',
        description: '',
        categoryId: catalog.categories[0].id,
        price: 450,
        sort: 0,
        available: true,
        archived: false,
        image: '',
        color: '#e4ebd9',
        groups: [
          {
            id: 'choices',
            name: 'Additions',
            min: 0,
            max: 2,
            options: [
              { id: 'a', name: 'Extra A', price: 0 },
              { id: 'b', name: 'Extra B', price: 0 },
            ],
          },
        ],
      },
    });
    expect(response.ok(), await response.text()).toBe(true);
    product = await response.json();
    await page.goto('/operations/');
    await page.getByRole('button', { name: product.name, exact: true }).click({ timeout: 60000 });
    await page.getByRole('checkbox', { name: 'Extra A', exact: true }).click();
    await expect(page.getByRole('checkbox', { name: 'Extra A', exact: true })).toBeChecked();
    await fillFlutterField(
      page.getByRole('textbox', { name: 'Note', exact: true }),
      'Initial note',
    );
    await page.getByRole('button', { name: 'Increase quantity', exact: true }).click();
    await page.getByRole('button', { name: 'Add to order', exact: true }).click();
    const edit = page.getByRole('button', { name: 'Edit item', exact: true });
    await expect(edit).toHaveCount(1);
    await edit.click();
    await expect(page.getByRole('checkbox', { name: 'Extra A', exact: true })).toBeChecked();
    await page.getByRole('textbox', { name: 'Note', exact: true }).click();
    await expect(page.getByRole('textbox', { name: 'Note', exact: true })).toBeFocused();
    await expect(page.getByRole('textbox', { name: 'Note', exact: true })).toHaveValue(
      'Initial note',
    );
    await page.getByRole('checkbox', { name: 'Extra B', exact: true }).click();
    await expect(page.getByRole('checkbox', { name: 'Extra B', exact: true })).toBeChecked();
    await fillFlutterField(
      page.getByRole('textbox', { name: 'Note', exact: true }),
      'Updated note',
    );
    await page.getByRole('button', { name: 'Save changes', exact: true }).click();
    await expect(edit).toHaveCount(1);
    await expect(
      page.getByRole('group', {
        name: 'Configurable treat Extra A · Extra B Updated note 2',
        exact: true,
      }),
    ).toBeVisible();
    await edit.click();
    await expect(page.getByRole('checkbox', { name: 'Extra B', exact: true })).toBeChecked();
    await page.getByRole('textbox', { name: 'Note', exact: true }).click();
    await expect(page.getByRole('textbox', { name: 'Note', exact: true })).toBeFocused();
    await expect(page.getByRole('textbox', { name: 'Note', exact: true })).toHaveValue(
      'Updated note',
    );
    await page.screenshot({ path: 'test-results/rc3-pos-edit-item-en.png' });
  } finally {
    if (product)
      await page.request.delete(`/api/v1/admin/products/${product.id}`, {
        headers,
        data: { version: product.version },
      });
    await page.request.put('/api/v1/admin/settings', { headers, data: original });
  }
});
