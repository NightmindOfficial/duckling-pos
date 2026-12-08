import { expect, test } from '@playwright/test';
import { useOwnerSession } from './helpers/owner';

for (const path of ['/admin', '/operations/']) {
  test(`startup animation paints before the blocked interface bundle on ${path}`, async ({
    page,
  }) => {
    test.setTimeout(90000);
    await useOwnerSession(page);
    await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
    let release!: () => void;
    const gate = new Promise<void>((done) => (release = done));
    let releaseStyles!: () => void;
    const stylesGate = new Promise<void>((done) => (releaseStyles = done));
    let blocked = 0;
    const introRequests: string[] = [];
    page.on('request', (request) => {
      if (/branding\/intro\.(mp4|webp)/.test(request.url())) introRequests.push(request.url());
    });
    await page.route(
      /\/assets\/(main-|admin-).*\.js|\/operations\/main\.dart\.js|\.css(?:\?|$)/,
      async (route) => {
        blocked++;
        await (/\.css(?:\?|$)/.test(route.request().url()) ? stylesGate : gate);
        await route.continue();
      },
    );
    try {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      const shell = page.locator('#duckling-boot');
      await expect(shell).toBeVisible();
      await expect(shell.locator('.boot-intro')).not.toHaveAttribute('poster', /.+/);
      await expect.poll(() => blocked).toBeGreaterThan(0);
      await expect(shell.locator('.boot-art>img')).toHaveAttribute(
        'src',
        /^data:image\/svg\+xml;base64,/,
      );
      await expect(shell.locator('.boot-art>img')).not.toBeVisible();
      await expect
        .poll(() =>
          shell.locator('.boot-intro').evaluate((node: HTMLVideoElement) => node.currentTime),
        )
        .toBeGreaterThan(0.1);
      await expect(shell.locator('.boot-loop')).toHaveJSProperty('loop', true);
      await expect(shell.locator('.boot-loop')).toHaveClass(/is-playing/);
      await expect(shell.locator('.boot-wordmark')).toHaveAttribute('aria-label', 'Duckling POS');
      await expect(shell.locator('.boot-wordmark')).toHaveCSS('opacity', '1');
      await expect(shell).toBeVisible();
      const beforeUI = await page.evaluate(() => ({
        firstPaint: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
        interfaceMounted: !!document.querySelector('.admin-sidebar, flt-glass-pane, flutter-view'),
      }));
      expect(beforeUI.firstPaint).toBeGreaterThan(0);
      expect(beforeUI.interfaceMounted).toBe(false);
      // Firefox screenshots await document.fonts.ready; unblock only styles after
      // proving the animation paints without them. The interface JS stays blocked.
      releaseStyles();
      await page.screenshot({
        path: `test-results/early-startup-${path.includes('operations') ? 'pos' : 'admin'}-en.png`,
        timeout: 10000,
      });
      release();
      await expect(shell).toHaveCount(0, { timeout: 60000 });
      if (path === '/admin') await expect(page.locator('.admin-sidebar')).toBeVisible();
      else
        await expect(
          page.getByRole('button', { name: /^(New order|Neue Bestellung)$/ }),
        ).toBeVisible({ timeout: 30000 });
      expect(introRequests).toHaveLength(1);
      await test.info().attach('first-paint-before-interface', {
        body: JSON.stringify(beforeUI),
        contentType: 'application/json',
      });
    } finally {
      releaseStyles();
      release();
    }
  });
}

test('the intro hands over to its loading loop until administration data is ready', async ({
  page,
}) => {
  await useOwnerSession(page);
  await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  let release!: () => void;
  const gate = new Promise<void>((done) => (release = done));
  let waiting = false;
  await page.route('**/api/v1/admin/dashboard', async (route) => {
    waiting = true;
    await gate;
    await route.continue();
  });
  try {
    await page.goto('/admin', { waitUntil: 'domcontentloaded' });
    const shell = page.locator('#duckling-boot');
    await expect.poll(() => waiting).toBe(true);
    await expect(shell.locator('.boot-loop')).toHaveClass(/is-playing/);
    await expect(shell).toBeVisible();
    await expect(shell).toHaveCSS('transition-duration', '0.18s');
    release();
    await expect(shell).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
    const timings = await page.evaluate(() => {
      const time = (name: string) => performance.getEntriesByName(name).at(-1)!.startTime;
      return {
        ready: time('duckling.app.ready'),
        introFinished: time('duckling.intro.finished'),
        fade: time('duckling.boot.fade'),
        hidden: time('duckling.boot.hidden'),
      };
    });
    expect(timings.ready).toBeGreaterThan(timings.introFinished);
    // Readiness interrupts the loop immediately; only the short fade remains.
    expect(timings.fade - timings.ready).toBeLessThan(100);
    expect(timings.hidden - timings.ready).toBeLessThan(700);
    await test.info().attach('startup-timings', {
      body: JSON.stringify(timings),
      contentType: 'application/json',
    });
  } finally {
    release();
  }
});

test('a rendering failure reveals the reload action instead of leaving the startup loop running', async ({
  page,
}) => {
  await useOwnerSession(page);
  await page.route('**/api/v1/admin/dashboard', (route) => route.fulfill({ json: {} }));
  await page.goto('/admin');
  await expect(page.locator('#duckling-boot')).toHaveCount(0);
  const error = page.getByRole('alert');
  await expect(error).toContainText('The page could not be loaded.');
  await expect(error.getByRole('button', { name: 'Reload page', exact: true })).toBeVisible();
});

test('reconnect animation stays entirely inside its frame on desktop and phone', async ({
  page,
  context,
}) => {
  test.setTimeout(90000);
  await useOwnerSession(page);
  await page.addInitScript(() => localStorage.setItem('duckling.locale', 'en'));
  await page.goto('/admin');
  await expect(page.locator('#duckling-boot')).toHaveCount(0);
  await expect(page.locator('.admin-sidebar')).toBeVisible();
  await context.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  // Firefox build 1572 crashes when combining a named aria-labelledby role
  // lookup with direct media-property reads (microsoft/playwright#44135).
  const popup = page.locator('dialog.connection-dialog[open]');
  await expect(popup).toBeVisible({ timeout: 25000 });
  await expect(popup.locator('h2')).toHaveText('Connection interrupted');
  const video = popup.locator('video');
  await expect(popup.locator('.boot-wordmark')).toHaveCount(0);
  await expect(video).toHaveJSProperty('paused', false);
  await expect
    .poll(() => video.evaluate((node: HTMLVideoElement) => node.readyState))
    .toBeGreaterThanOrEqual(2);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
    await expect(popup).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(popup).toHaveCSS('box-shadow', 'none');
    const bounds = await popup.boundingBox();
    expect(bounds!.width).toBe(width);
    expect(bounds!.x).toBe(0);
    expect(bounds!.y).toBe(0);
    for (const time of [0.2, 1.5, 2.7]) {
      await video.evaluate(async (node: HTMLVideoElement, time) => {
        node.pause();
        if (Math.abs(node.currentTime - time) > 0.01) {
          const seeked = new Promise<void>((resolve) =>
            node.addEventListener('seeked', () => resolve(), { once: true }),
          );
          node.currentTime = time;
          await seeked;
        }
      }, time);
      const media = await video.boundingBox(),
        frame = await popup.locator('.connection-emblem').boundingBox();
      expect(media!.y).toBeGreaterThanOrEqual(frame!.y - 0.5);
      expect(media!.y + media!.height).toBeLessThanOrEqual(frame!.y + frame!.height + 0.5);
      expect(media!.height).toBeCloseTo(media!.width, 2);
      await popup.screenshot({ path: `test-results/reconnect-${width}-${time}-en.png` });
    }
  }
  await context.setOffline(false);
});
