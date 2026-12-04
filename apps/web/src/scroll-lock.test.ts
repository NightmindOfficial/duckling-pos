import { afterEach, expect, it, vi } from 'vitest';
import { lockBodyScroll } from './scroll-lock';

afterEach(() => vi.unstubAllGlobals());
it('keeps overlapping dialogs locked until the last owner leaves, in either cleanup order', () => {
  for (const firstClosesFirst of [true, false]) {
    const body = { style: { overflow: '' } };
    vi.stubGlobal('document', { body });
    const first = lockBodyScroll(),
      second = lockBodyScroll();
    const releases = firstClosesFirst ? [first, second] : [second, first];
    try {
      releases[0]!();
      expect(body.style.overflow).toBe('hidden');
      releases[0]!();
      expect(body.style.overflow).toBe('hidden');
      releases[1]!();
      expect(body.style.overflow).toBe('');
    } finally {
      first();
      second();
    }
  }
});
it('restores a pre-existing scroll style across mount replays', () => {
  const body = { style: { overflow: 'auto' } };
  vi.stubGlobal('document', { body });
  lockBodyScroll()();
  const release = lockBodyScroll();
  release();
  release();
  expect(body.style.overflow).toBe('auto');
});
