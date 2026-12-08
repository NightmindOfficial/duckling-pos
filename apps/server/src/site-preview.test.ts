import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { defaultSettings } from '@duckling/contracts/defaults';
import { withSitePreview } from './site-preview.js';
import { createApp } from './app.js';

const template =
  '<html><head><!-- duckling:preview:start --><title>Café</title><!-- duckling:preview:end --></head><body><script src="/assets/app.js"></script></body></html>';
const cleanup: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const fn of cleanup.splice(0).reverse()) await fn();
});

describe('shared link previews', () => {
  it('uses business details for old settings and empty overrides', () => {
    const html = withSitePreview(template, {
      ...defaultSettings,
      name: 'Café Füchschen',
      subtitle: 'Coffee & company',
      linkPreviewTitle: '  ',
      linkPreviewDescription: '',
    });
    expect(html).toContain('<title>Café Füchschen</title>');
    expect(html).toContain('property="og:description" content="Coffee &amp; company"');
    expect(html).not.toContain('canonical');
    expect(html).not.toContain('og:url');
  });
  it('escapes both HTML text and quoted attributes, preserves Unicode and replaces metadata once', () => {
    const settings = {
      ...defaultSettings,
      linkPreviewTitle: '"/><script>alert(1)</script> Café',
      linkPreviewDescription: 'Öffne & genieße\n"deine" Pause $&',
    };
    const html = withSitePreview(withSitePreview(template, settings), settings);
    expect(html).not.toContain('<script>alert');
    expect(html).toContain('content="&quot;/&gt;&lt;script&gt;alert(1)&lt;/script&gt; Café"');
    expect(html).toContain('Öffne &amp; genieße &quot;deine&quot; Pause');
    expect(html).toContain('Pause $&amp;');
    expect(html.match(/property="og:title"/g)).toHaveLength(1);
    expect(html).toContain('<script src="/assets/app.js"></script>');
  });
  it('serves current previews to anonymous crawlers without JavaScript on root, index and invitation routes', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'duckling-preview-'));
    cleanup.push(() => rm(root, { recursive: true, force: true }));
    const webRoot = path.join(root, 'apps/web/dist');
    await mkdir(path.join(webRoot, 'assets'), { recursive: true });
    await writeFile(path.join(webRoot, 'index.html'), template);
    await writeFile(path.join(webRoot, 'assets/app.js'), 'window.application = true;');
    const { app, store } = await createApp({
      root,
      dataDir: path.join(root, 'data'),
      scheduledBackups: false,
    });
    cleanup.push(() => app.close());
    for (const title of ['First preview', 'Updated preview']) {
      store.settings = {
        ...store.settings,
        linkPreviewTitle: title,
        linkPreviewDescription: 'Freshly saved description',
      };
      for (const url of ['/', '/index.html', '/invite', '/track?order=private-id', '/admin']) {
        const response = await app.inject({ url, headers: { 'user-agent': 'TelegramBot' } });
        expect(response.statusCode).toBe(200);
        expect(response.headers['cache-control']).toBe('no-store');
        expect(response.body).toContain(`property="og:title" content="${title}"`);
        expect(response.body).toContain(
          'name="twitter:description" content="Freshly saved description"',
        );
        expect(response.body).not.toContain('private-id');
      }
    }
    const asset = await app.inject({ url: '/assets/app.js' });
    expect(asset.statusCode).toBe(200);
    expect(asset.body).toBe('window.application = true;');
  });
});
