import { expect, test } from '@playwright/test';
import { useOwnerSession } from './helpers/owner';

test('Login returns an existing administrator session to administration', async ({ page }) => {
  await useOwnerSession(page);
  await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  await page.goto('/');
  await page.getByRole('link', { name: 'Login', exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
  await page.goto('/login');
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole('heading', { name: 'Welcome back', exact: true })).toHaveCount(0);
});

test('Login still offers authentication without a staff session', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Welcome back', exact: true })).toBeVisible();
  await expect(page.getByLabel('Username', { exact: true })).toBeVisible();
});

test('customized placeholders never paint their default copy while settings load', async ({
  page,
}) => {
  await useOwnerSession(page);
  const original = await (await page.request.get('/api/v1/admin/settings')).json();
  let release!: () => void;
  const gate = new Promise<void>((done) => {
    release = done;
  });
  try {
    await page.request.put('/api/v1/admin/settings', {
      headers: { 'x-duckling-request': '1' },
      data: {
        ...original,
        appearance: {
          ...original.appearance,
          guest: {
            ...original.appearance.guest,
            placeholders: {
              ...original.appearance.guest.placeholders,
              notFound: {
                ...original.appearance.guest.placeholders.notFound,
                titleEn: 'You took the scenic route.',
              },
            },
          },
        },
      },
    });
    await page.addInitScript(() => {
      localStorage.setItem('duckling.locale', 'en');
      (window as any).__defaultCopyPainted = false;
      new MutationObserver(() => {
        if (document.body?.innerText.includes('This page wandered off.'))
          (window as any).__defaultCopyPainted = true;
      }).observe(document, { childList: true, subtree: true, characterData: true });
    });
    await page.route('**/api/v1/info', async (route) => {
      await gate;
      await route.continue();
    });
    await page.goto('/scenic-route', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('status', { name: 'Loading…', exact: true })).toBeVisible();
    await expect(page.locator('.not-found-page')).toHaveCount(0);
    release();
    await expect(
      page.getByRole('heading', { name: 'You took the scenic route.', exact: true }),
    ).toBeVisible();
    expect(await page.evaluate(() => (window as any).__defaultCopyPainted)).toBe(false);
  } finally {
    release();
    await page.request.put('/api/v1/admin/settings', {
      headers: { 'x-duckling-request': '1' },
      data: original,
    });
  }
});
