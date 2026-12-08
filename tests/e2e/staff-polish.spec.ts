import { expect, test } from '@playwright/test';
import { useOwnerSession } from './helpers/owner';

const headers = { 'x-duckling-request': '1' };

test('administration keeps brand spacing, clear headings and an aligned acceptance switch', async ({
  page,
}) => {
  await useOwnerSession(page);
  await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
  await expect(page.locator('.page-title p')).toHaveCount(0);
  const brand = await page.locator('.admin-sidebar > .brand').boundingBox();
  const nav = await page.locator('.admin-sidebar > nav').boundingBox();
  expect(nav!.y - brand!.y - brand!.height).toBeGreaterThanOrEqual(28);
  await page.screenshot({ path: 'test-results/admin-dashboard-spacing-en.png' });
  await page.getByRole('button', { name: 'Team', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Team management', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Order acceptance', exact: true }).click();
  const icon = await page.locator('.acceptance-master-icon svg').boundingBox();
  const toggle = await page
    .getByRole('switch', { name: 'Accept new guest orders', exact: true })
    .boundingBox();
  expect(Math.abs(icon!.y + icon!.height / 2 - toggle!.y - toggle!.height / 2)).toBeLessThan(2);
  await page.screenshot({ path: 'test-results/admin-acceptance-alignment-en.png' });
});

test('POS header theme control and administrator appearance shortcut work on desktop and phone', async ({
  page,
  browser,
}) => {
  test.setTimeout(150000);
  await useOwnerSession(page);
  await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const account = await (await page.request.get('/api/v1/account')).json();
  const settings = await (await page.request.get('/api/v1/admin/settings')).json();
  const staffContext = await browser.newContext();
  try {
    await page.request.put('/api/v1/admin/settings', {
      headers,
      data: { ...settings, locale: 'en' },
    });
    await page.request.put('/api/v1/account/preferences', { headers, data: { darkMode: false } });
    await page.goto('/operations/#/controls');
    const appearance = page.getByRole('button', { name: 'POS appearance settings', exact: true });
    await expect(appearance).toBeVisible({ timeout: 60000 });
    for (const width of [1440, 393]) {
      await page.setViewportSize({ width, height: width === 393 ? 852 : 900 });
      const theme = page.getByRole('button', { name: 'Switch to dark mode', exact: true });
      await expect(theme).toHaveCount(1);
      const sound = await page
        .getByRole('button', { name: /^(Sound on|Sound off|Tap to enable sound)$/ })
        .boundingBox();
      const toggle = await theme.boundingBox();
      const avatar = await page
        .getByRole('button', { name: 'Account owner', exact: true })
        .boundingBox();
      expect(sound!.x + sound!.width).toBeLessThanOrEqual(toggle!.x + 1);
      expect(toggle!.x + toggle!.width).toBeLessThanOrEqual(avatar!.x + 1);
      await page.screenshot({ path: `test-results/pos-controls-${width}-en.png` });
    }
    const opened = page.waitForEvent('popup');
    await appearance.click();
    const admin = await opened;
    await expect(admin).toHaveURL(/\/admin\?tab=Settings&section=Appearance&appearance=pos/);
    await expect(admin.getByRole('button', { name: 'POS interface', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await admin.close();

    const username = `appearance-barista-${Date.now()}`;
    const created = await page.request.post('/api/v1/admin/users', {
      headers,
      data: { username, password: 'appearance-password-123', role: 'barista' },
    });
    expect(created.ok(), await created.text()).toBe(true);
    const staff = await staffContext.newPage();
    await staff.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
    const login = await staff.request.post('/api/v1/login', {
      headers,
      data: { username, password: 'appearance-password-123' },
    });
    expect(login.ok(), await login.text()).toBe(true);
    await staff.goto('/operations/#/controls');
    await expect(staff.getByRole('switch', { name: /Keep screen awake/ })).toBeVisible({
      timeout: 60000,
    });
    await expect(
      staff.getByRole('button', { name: 'POS appearance settings', exact: true }),
    ).toHaveCount(0);
    expect((await staff.request.get('/api/v1/admin/settings')).status()).toBe(403);
  } finally {
    await staffContext.close();
    await page.request.put('/api/v1/admin/settings', { headers, data: settings });
    await page.request.put('/api/v1/account/preferences', {
      headers,
      data: { darkMode: account.darkMode },
    });
  }
});
