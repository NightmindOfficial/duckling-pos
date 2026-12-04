import { expect, type BrowserContext, type Page } from '@playwright/test';

let cookies: Awaited<ReturnType<BrowserContext['cookies']>> = [];

// Reuse authentication for fixture setup; dedicated login tests still use the real login flow.
export async function useOwnerSession(page: Page) {
  if (cookies.length) {
    await page.context().addCookies(cookies);
    const response = await page.request.get('/api/v1/session');
    if (response.ok() && (await response.json()).role === 'admin') return;
  }
  const info = await (await page.request.get('/api/v1/info')).json();
  const login = () =>
    page.request.post(`/api/v1/${info.setupRequired ? 'setup' : 'login'}`, {
      headers: { 'x-duckling-request': '1' },
      data: {
        ...(info.setupRequired ? { code: 'e2e-setup-code-not-for-production' } : {}),
        username: 'owner',
        password: 'duckling-e2e-password-123',
      },
    });
  let response = await login();
  // A failed test restarts the worker. Respect the server's budget if its session cache is lost.
  if (response.status() === 429) {
    const seconds = Number(response.headers()['retry-after']);
    if (Number.isFinite(seconds) && seconds > 0 && seconds <= 60) {
      await new Promise((resolve) => setTimeout(resolve, seconds * 1000 + 100));
      response = await login();
    }
  }
  expect(response.ok(), await response.text()).toBeTruthy();
  cookies = await page.context().cookies();
}
