import { test, expect, type Page } from '@playwright/test';

test('slow background requests do not block guest or POS input, and startup uses one snapshot', async ({
  page,
  browser,
}, testInfo) => {
  const protection = { 'x-duckling-request': '1' };
  const info = await (await page.request.get('/api/v1/info')).json();
  const auth = await page.request.post(info.setupRequired ? '/api/v1/setup' : '/api/v1/login', {
    headers: protection,
    data: {
      ...(info.setupRequired ? { code: 'e2e-setup-code-not-for-production' } : {}),
      username: 'owner',
      password: 'duckling-e2e-password-123',
    },
  });
  expect(auth.ok(), await auth.text()).toBeTruthy();
  const currentSettings = await (await page.request.get('/api/v1/admin/settings')).json();
  expect(
    (
      await page.request.put('/api/v1/admin/settings', {
        headers: protection,
        data: { ...currentSettings, acceptanceMode: 'manual', isOpen: true, pricesEnabled: false },
      })
    ).ok(),
  ).toBeTruthy();
  const invitation = await (
    await page.request.post('/api/v1/admin/invitations', {
      headers: protection,
      data: { label: 'Responsiveness' },
    })
  ).json();
  const guestContext = await browser.newContext();
  const guest = await guestContext.newPage();
  await guest.request.post('/api/v1/invitations/redeem', {
    headers: protection,
    data: { code: invitation.code },
  });
  const timings: object[] = [];
  async function measure(screen: Page, route: string, pos: boolean) {
    const counts = new Map<string, number>();
    screen.on('request', (request) => {
      const path = new URL(request.url()).pathname;
      if (path.startsWith('/api/')) counts.set(path, (counts.get(path) ?? 0) + 1);
    });
    await screen.addInitScript(() => {
      (window as any).__lostPopups = 0;
      let wasOpen = false;
      new MutationObserver(() => {
        const open = !!document.querySelector('.connection-dialog[open]');
        if (open && !wasOpen) (window as any).__lostPopups++;
        wasOpen = open;
      }).observe(document, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['open'],
      });
    });
    await screen.route('**/api/v1/bootstrap*', async (request) => {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      await request.continue();
    });
    await screen.route('**/api/v1/health', async (request) => {
      await new Promise((resolve) => setTimeout(resolve, 6500));
      await request
        .fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' })
        .catch(() => {});
    });
    await screen.goto(route);
    await screen
      .getByRole('button', { name: /^Espresso/ })
      .first()
      .waitFor({ timeout: 45000 });
    expect(counts.get('/api/v1/bootstrap')).toBe(1);
    expect(counts.get('/api/v1/session') ?? 0).toBe(0);
    expect(counts.get('/api/v1/catalog') ?? 0).toBe(0);
    const healthStarted = screen.waitForRequest(
      (request) => new URL(request.url()).pathname === '/api/v1/health',
    );
    await screen.evaluate(() => window.dispatchEvent(new Event('online')));
    await healthStarted;
    const start = Date.now();
    await screen
      .getByRole('button', { name: /^Espresso/ })
      .first()
      .click();
    await screen.getByRole('button', { name: 'Hinzufügen', exact: true }).waitFor();
    const dialogMs = Date.now() - start;
    expect(dialogMs).toBeLessThan(1500);
    if (!pos) {
      await screen.getByLabel('Notiz', { exact: true }).fill('Sofort reagierende Eingabe');
      await expect(screen.getByLabel('Notiz', { exact: true })).toHaveValue(
        'Sofort reagierende Eingabe',
      );
      await expect(screen.locator('.connection-dialog')).not.toBeVisible();
      expect(await screen.evaluate(() => (window as any).__lostPopups)).toBe(0);
    } else
      await expect(screen.getByText('Verbindung unterbrochen', { exact: true })).toHaveCount(0);
    timings.push({ screen: pos ? 'POS' : 'guest', dialogMs, requests: Object.fromEntries(counts) });
  }
  try {
    await measure(guest, '/', false);
    await measure(page, '/operations/', true);
  } finally {
    await guestContext.close();
  }
  await testInfo.attach('responsiveness', {
    body: JSON.stringify(timings, null, 2),
    contentType: 'application/json',
  });
});
