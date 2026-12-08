import { expect, test } from '@playwright/test';
import { useOwnerSession } from './helpers/owner';

const headers = { 'x-duckling-request': '1' };
test.use({ actionTimeout: 15000 });

test('software branding follows admin, POS, guest and receipt rules independently of venue logos', async ({
  page,
  browser,
}) => {
  test.setTimeout(150000);
  await useOwnerSession(page);
  await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const original = await (await page.request.get('/api/v1/admin/settings')).json();
  const base = {
    ...original,
    locale: 'en',
    logo: '',
    smallLogo: '',
    isOpen: true,
    publicAccessEnabled: true,
    acceptanceMode: 'manual',
    pricesEnabled: false,
    promoCodesEnabled: false,
    orderMethodsEnabled: false,
    receipt: { ...original.receipt, logo: 'full' },
    appearance: {
      ...original.appearance,
      tracker: {
        ...original.appearance.tracker,
        success: { ...original.appearance.tracker.success, enabled: false },
      },
    },
  };
  const guestContext = await browser.newContext();
  await guestContext.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  const operations = await page.context().newPage();
  async function configure(patch: Record<string, unknown>) {
    const response = await page.request.put('/api/v1/admin/settings', {
      headers,
      data: { ...base, ...patch },
    });
    expect(response.ok(), await response.text()).toBe(true);
  }
  async function logo(color: string) {
    const response = await page.request.post('/api/v1/admin/logos', {
      headers,
      multipart: {
        image: {
          name: 'venue.svg',
          mimeType: 'image/svg+xml',
          buffer: Buffer.from(
            `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="14" fill="${color}"/></svg>`,
          ),
        },
      },
    });
    expect(response.ok(), await response.text()).toBe(true);
    return (await response.json()).image;
  }
  try {
    await configure({});
    await page.goto('/admin');
    await expect(page.locator('.app-startup .boot-intro')).toBeVisible();
    await expect(page.locator('.app-startup')).toHaveCount(0, { timeout: 5000 });
    await expect(page.locator('.admin-sidebar .brand .app-logo')).toBeVisible();
    await expect(page.locator('head link[rel="icon"]')).toHaveAttribute(
      'href',
      '/branding/logo.svg',
    );
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'System', exact: true }).click();
    await expect(page.locator('.update-panel .app-logo')).toBeVisible();
    const full = await logo('#315d72'),
      small = await logo('#a56135');
    await configure({ logo: full });
    await page.reload();
    await expect(page.locator('.admin-sidebar .brand img')).toHaveAttribute('src', full);
    await expect(page.locator('.software-credit .app-logo')).toBeVisible();
    await operations.goto('/operations/');
    await expect(operations.locator('#duckling-boot')).toHaveCount(0, { timeout: 60000 });
    await expect(operations.getByRole('img', { name: 'Duckling POS', exact: true })).toBeVisible({
      timeout: 60000,
    });
    await expect(operations.locator('head link[rel="icon"]')).toHaveAttribute(
      'href',
      '/branding/logo.svg',
    );
    await configure({ logo: full, smallLogo: small });
    await expect(operations.locator('head link[rel="icon"]')).toHaveAttribute('href', small);
    await expect(operations.getByRole('img', { name: 'Duckling POS', exact: true })).toHaveCount(0);
    const guest = await guestContext.newPage();
    await guest.goto('/');
    await expect(guest.locator('head link[rel="icon"]')).toHaveAttribute('href', small);
    await expect(
      guest.locator('body img[src^="/branding/"],body video[src^="/branding/"]'),
    ).toHaveCount(0);
    await expect(guest.locator('.shop-header .brand img')).toHaveAttribute('src', full);
    await guest.getByRole('button', { name: 'Espresso', exact: true }).first().click();
    await guest
      .getByRole('dialog')
      .getByRole('button', { name: /^Add to order/ })
      .click();
    await guest.getByRole('button', { name: 'Review order', exact: true }).click();
    const sent = guest.waitForResponse(
      (r) => r.url().endsWith('/api/v1/orders') && r.request().method() === 'POST',
    );
    await guest
      .getByRole('dialog')
      .getByRole('button', { name: 'Place order', exact: true })
      .click();
    const result = await (await sent).json();
    await guest.goto(`/receipt#${result.trackingToken}`);
    await expect(guest.locator('.receipt img')).toHaveAttribute('src', full);
    await expect(guest.locator('body img[src^="/branding/"]')).toHaveCount(0);
    await guestContext.setOffline(true);
    await guest.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(guest.locator('.connection-dialog[open]')).toBeVisible({ timeout: 25000 });
    await guest.emulateMedia({ media: 'print' });
    await expect(guest.locator('.connection-dialog')).not.toBeVisible();
    await expect(guest.locator('.app-surface')).toHaveCSS('filter', 'none');
    await expect(guest.locator('.receipt img')).toBeVisible();
    await guest.emulateMedia({ media: 'screen' });
    await guestContext.setOffline(false);
    await guest.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(guest.locator('.connection-dialog[open]')).toHaveCount(0, { timeout: 15000 });
    await configure({});
    await guest.reload();
    await expect(guest.locator('.receipt img')).toHaveCount(0);
    await guest.goto('/');
    await expect(guest.locator('head link[rel="icon"]')).toHaveAttribute(
      'href',
      '/branding/logo.svg',
    );
    await expect(
      guest.locator('body img[src^="/branding/"],body video[src^="/branding/"]'),
    ).toHaveCount(0);
    await page.goto('/admin');
    await expect(page.locator('.app-startup')).toHaveCount(0, { timeout: 5000 });
    await page.screenshot({ path: 'test-results/app-brand-admin-en.png' });
  } finally {
    await guestContext.setOffline(false);
    await operations.close();
    await guestContext.close();
    await page.request.put('/api/v1/admin/settings', { headers, data: original });
  }
});

test('reduced-motion administration loads with a static mark and no intro or looping video', async ({
  page,
}) => {
  await useOwnerSession(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/api/v1/admin/dashboard', async (route) => {
    await gate;
    await route.continue();
  });
  try {
    await page.goto('/admin');
    await expect(page.locator('#duckling-boot .boot-art>img')).toBeVisible();
    await expect(page.locator('#duckling-boot .boot-intro')).not.toHaveAttribute('src', /.+/);
    release();
    await expect(page.locator('#duckling-boot')).toHaveCount(0);
    await expect(page.locator('.admin-content .app-loading')).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: /Settings|Einstellungen/, exact: true }),
    ).toBeVisible();
  } finally {
    release();
  }
});
