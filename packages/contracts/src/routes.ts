export const pageRoutes = [
  '/',
  '/index.html',
  '/invite',
  '/track',
  '/receipt',
  '/login',
  '/setup',
  '/admin',
] as const;

export function pagePathname(url: string): string {
  return url.split('?')[0].replace(/\/+$/, '') || '/';
}

export function isPageRoute(url: string): boolean {
  return (pageRoutes as readonly string[]).includes(pagePathname(url));
}

/** Missing API endpoints and static assets must never receive the application shell. */
export function isPageRequest(url: string, accept = ''): boolean {
  const pathname = pagePathname(url);
  if (['/health', '/license.txt', '/notice.txt', '/source.zip'].includes(pathname)) return false;
  if (/^\/(?:api|media|assets|branding|operations|src|node_modules)(?:\/|$)|^\/@/.test(pathname))
    return false;
  return isPageRoute(url) || accept.includes('text/html') || !/\.[^/]+$/.test(pathname);
}
