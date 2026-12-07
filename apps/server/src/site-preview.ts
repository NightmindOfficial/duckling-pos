import type { Settings } from '@duckling/contracts';

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!,
  );
const oneLine = (value: string) => value.replace(/\s+/g, ' ').trim();

export function withSitePreview(html: string, settings: Settings): string {
  const title = oneLine(settings.linkPreviewTitle || '') || oneLine(settings.name);
  const description = oneLine(settings.linkPreviewDescription || '') || oneLine(settings.subtitle);
  // Keep capability links intact: their private fragments are never sent to the
  // server, so a canonical/og:url would lose the invitation or tracking token.
  const tags = [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
    '<meta property="og:type" content="website" />',
    `<meta property="og:site_name" content="${escapeHtml(oneLine(settings.name))}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    '<meta name="twitter:card" content="summary" />',
    `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
  ].join('\n    ');
  return html.replace(
    /<!-- duckling:preview:start -->[\s\S]*?<!-- duckling:preview:end -->/,
    () => `<!-- duckling:preview:start -->\n    ${tags}\n    <!-- duckling:preview:end -->`,
  );
}
