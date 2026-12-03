import { test, expect, type Page } from '@playwright/test';
import { VERSION, type UpdateStatus } from '@duckling/contracts';

const headers = { 'x-duckling-request': '1' };
async function owner(page: Page) {
  await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const info = await (await page.request.get('/api/v1/info')).json();
  const result = await page.request.post(`/api/v1/${info.setupRequired ? 'setup' : 'login'}`, {
    headers,
    data: {
      ...(info.setupRequired ? { code: 'e2e-setup-code-not-for-production' } : {}),
      username: 'owner',
      password: 'duckling-e2e-password-123',
    },
  });
  expect(result.ok(), await result.text()).toBeTruthy();
}

test('administrators see verified updates and can check without blocking settings', async ({
  page,
}) => {
  await owner(page);
  let checks = 0;
  const status: UpdateStatus = {
    enabled: true,
    distribution: 'docker',
    repository: 'owner/cafe',
    channel: 'stable',
    currentVersion: VERSION,
    latestVersion: '1.1.0',
    releaseUrl: 'https://github.com/owner/cafe/releases/tag/v1.1.0',
    image: 'ghcr.io/owner/cafe:stable',
    updateAvailable: true,
    checkedAt: '2026-12-02T10:00:00Z',
    checking: false,
    checkFailed: false,
    retryAfterSeconds: 0,
    state: 'available',
  };
  await page.route('**/api/v1/admin/updates**', async (route) => {
    if (route.request().method() === 'POST') {
      checks++;
      status.checking = true;
    }
    await route.fulfill({ json: status });
    status.checking = false;
  });
  await page.goto('/admin');
  const notice = page.getByRole('complementary', { name: 'Software update' });
  await expect(notice).toContainText('1.1.0');
  await notice.getByRole('button', { name: 'View update' }).click();
  const dialog = page.getByRole('dialog', { name: 'Software update' });
  await expect(dialog.getByRole('link', { name: 'Release notes' })).toHaveAttribute(
    'href',
    status.releaseUrl!,
  );
  await expect(dialog.locator('pre')).toContainText('docker compose pull app');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.locator('.settings-nav').getByRole('button', { name: 'System', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Software update' });
  await expect(panel).toContainText(VERSION);
  await panel.getByRole('button', { name: 'Check for updates', exact: true }).click();
  await expect(panel.getByRole('button', { name: 'Checking…', exact: true })).toBeDisabled();
  await expect(panel.getByRole('button', { name: 'Check for updates', exact: true })).toBeEnabled();
  expect(checks).toBe(1);
  await page.screenshot({ path: 'test-results/admin-update-desktop.png' });
  await page.setViewportSize({ width: 393, height: 852 });
  await panel
    .getByRole('button', { name: 'Check for updates', exact: true })
    .scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(393);
  const save = await page.getByRole('button', { name: 'Save settings', exact: true }).boundingBox();
  expect(save!.y + save!.height).toBeLessThanOrEqual(852);
  await page.screenshot({ path: 'test-results/admin-update-mobile.png' });
});

test('free products retain their label from the guest menu through checkout and the receipt', async ({
  page,
  browser,
}) => {
  await owner(page);
  const settings = await (await page.request.get('/api/v1/admin/settings')).json();
  let productId: string | undefined;
  const ctx = await browser.newContext();
  try {
    await page.request.put('/api/v1/admin/settings', {
      headers,
      data: {
        ...settings,
        locale: 'de',
        pricesEnabled: true,
        isOpen: true,
        acceptanceMode: 'always',
        orderMethodsEnabled: false,
        appearance: {
          ...settings.appearance,
          tracker: {
            ...settings.appearance.tracker,
            success: { ...settings.appearance.tracker.success, enabled: false },
          },
        },
      },
    });
    const catalog = await (await page.request.get('/api/v1/catalog')).json();
    const result = await page.request.post('/api/v1/admin/products', {
      headers,
      data: {
        name: 'Gratis Espresso',
        description: 'Ein Espresso aufs Haus.',
        price: 0,
        categoryId: catalog.categories[0].id,
        sort: 0,
        available: true,
        archived: false,
        image: '',
        color: '#e4ebd9',
        groups: [],
      },
    });
    expect(result.ok(), await result.text()).toBeTruthy();
    const product = await result.json();
    productId = product.id;
    const invite = await (
      await page.request.post('/api/v1/admin/invitations', {
        headers,
        data: { label: 'Free product check' },
      })
    ).json();
    const guest = await ctx.newPage();
    await guest.goto(invite.url);
    const card = guest.getByRole('button', { name: product.name, exact: true });
    await expect(card).toContainText('gratis');
    await card.click();
    const detail = guest.getByRole('dialog', { name: product.name, exact: true });
    await expect(detail.getByRole('button', { name: /Hinzufügen/ })).toContainText('gratis');
    await detail.getByRole('button', { name: /Hinzufügen/ }).click();
    await expect(guest.locator('.basket-line')).toContainText('gratis');
    await guest.getByRole('button', { name: 'Bestellung prüfen', exact: true }).click();
    const review = guest.getByRole('dialog');
    await expect(review.locator('.review-line')).toContainText('gratis');
    await review.getByRole('button', { name: 'Bestellung abschicken', exact: true }).click();
    await expect(guest).toHaveURL(/\/track#/);
    await expect(guest.locator('.tracking-details')).toContainText('gratis');
    await guest.getByRole('link', { name: 'Beleg öffnen', exact: true }).click();
    await expect(guest.locator('.receipt')).toContainText('gratis');
  } finally {
    await ctx.close();
    await page.request.put('/api/v1/admin/settings', { headers, data: settings });
    if (productId) await page.request.delete(`/api/v1/admin/products/${productId}`, { headers });
  }
});
