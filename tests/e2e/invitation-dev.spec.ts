import { test, expect } from '@playwright/test';
import { createServer, type ProxyOptions } from 'vite';
import { fileURLToPath } from 'node:url';
import config from '../../apps/web/vite.config';
import { fork } from 'node:child_process';
import { createServer as reserveServer } from 'node:net';

test('development admin loads and invitations reopen after inactivity, including a delayed expiry response', async ({
  page,
}) => {
  test.setTimeout(90000);
  const headers = { 'x-duckling-request': '1' };
  const reservation = reserveServer();
  await new Promise<void>((resolve) => reservation.listen(0, '127.0.0.1', resolve));
  const reserved = reservation.address();
  if (!reserved || typeof reserved === 'string') throw new Error('Cannot reserve test port');
  const origin = `http://127.0.0.1:${reserved.port}`;
  const child = fork(fileURLToPath(new URL('../../scripts/e2e-server.ts', import.meta.url)), [], {
    execArgv: ['--import', 'tsx'],
    env: { ...process.env, DUCKLING_E2E_ORIGIN: origin, DUCKLING_E2E_PORT: '0' },
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  });
  let output = '';
  child.stdout?.on('data', (chunk) => (output += chunk));
  child.stderr?.on('data', (chunk) => (output += chunk));
  const backend = await new Promise<string>((resolve, reject) => {
    child.on('message', (message: any) => {
      if (message?.type === 'listening') resolve(message.address);
    });
    child.once('exit', () => reject(new Error(output)));
  });
  await new Promise<void>((resolve) => reservation.close(() => resolve()));
  const login = await page.request.post(`${backend}/api/v1/setup`, {
    headers,
    data: {
      code: 'e2e-setup-code-not-for-production',
      username: 'owner',
      password: 'duckling-e2e-password-123',
    },
  });
  expect(login.ok(), await login.text()).toBeTruthy();
  const invitation = await (
    await page.request.post(`${backend}/api/v1/admin/invitations`, {
      headers,
      data: { label: 'Development invitation' },
    })
  ).json();
  const proxy = Object.fromEntries(
    Object.entries(config.server!.proxy!).map(([route, options]) => [
      route,
      { ...(typeof options === 'string' ? {} : (options as ProxyOptions)), target: backend },
    ]),
  );
  const vite = await createServer({
    ...config,
    configFile: false,
    root: fileURLToPath(new URL('../../apps/web', import.meta.url)),
    server: { ...config.server, proxy, host: '127.0.0.1', port: reserved.port, strictPort: true },
  });
  let releaseDelay = () => {};
  try {
    await vite.listen();
    await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
    const adminErrors: string[] = [];
    const recordError = (message: import('@playwright/test').ConsoleMessage) => {
      if (message.type() === 'error') adminErrors.push(message.text());
    };
    page.on('console', recordError);
    await page.goto(`${origin}/admin`);
    await expect(page.getByText('Orders today', { exact: true }))
      .toBeVisible({ timeout: 20000 })
      .catch((error) => {
        throw new Error(adminErrors.join('\n') + '\n' + error.message);
      });
    page.off('console', recordError);
    const url = `${origin}/invite#${invitation.code}`;
    await page.context().clearCookies();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    let redemptions = 0;
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.url().endsWith('/invitations/redeem'))
        redemptions++;
    });
    await page.goto(url);
    await expect(page.getByRole('button', { name: /^Espresso/ }))
      .toBeVisible({ timeout: 20000 })
      .catch((error) => {
        throw new Error(JSON.stringify(errors) + '\n' + error.message);
      });
    await expect(page).toHaveURL(`${origin}/`);
    expect(redemptions).toBe(1);
    await page.reload();
    await expect(page.getByRole('button', { name: /^Espresso/ })).toBeVisible();
    await page.getByRole('button', { name: /^Espresso/ }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^Add to order/ })
      .click();
    await expect(page.locator('.desktop-basket .basket-line')).toHaveCount(1);
    let release!: () => void, entered!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve)),
      expiry = new Promise<void>((resolve) => (entered = resolve));
    releaseDelay = release;
    await page.route('**/api/v1/session/guest/expire', async (route) => {
      const response = await route.fetch();
      entered();
      await gate;
      await route.fulfill({ response });
    });
    await page.clock.install();
    await page.clock.fastForward(10 * 60000 + 2000);
    await expiry;
    await expect(page.locator('.desktop-basket .basket-line')).toHaveCount(0);
    expect(
      await page.evaluate(() => JSON.parse(localStorage.getItem('duckling.cart')!).lines),
    ).toEqual([]);
    await page.goto(url);
    await expect(page.getByRole('button', { name: /^Espresso/ })).toBeVisible();
    release();
    await page.unrouteAll({ behavior: 'wait' });
    await page.reload();
    await expect(page.getByRole('button', { name: /^Espresso/ })).toBeVisible();
    expect(redemptions).toBe(2);
    expect(errors).toEqual([]);
  } finally {
    releaseDelay();
    await page.close();
    await vite.close();
    const exited = new Promise<void>((resolve) => child.once('exit', () => resolve()));
    child.send('shutdown');
    await exited;
  }
});
