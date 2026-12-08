import { describe, expect, it } from 'vitest';
import { isPageRequest } from '@duckling/contracts/routes';

describe('application page routing', () => {
  it.each(['/health', '/license.txt', '/notice.txt', '/source.zip'])(
    'leaves %s to its endpoint even when opened in a browser',
    (path) => {
      expect(isPageRequest(path, 'text/html')).toBe(false);
      expect(isPageRequest(`${path}?check=1`, '*/*')).toBe(false);
    },
  );

  it('still renders branded 404 pages for unknown page paths', () => {
    expect(isPageRequest('/a-missing-page', 'text/html')).toBe(true);
    expect(isPageRequest('/api/v1/missing', 'text/html')).toBe(false);
    expect(isPageRequest('/branding/missing.svg', 'text/html')).toBe(false);
  });
});
