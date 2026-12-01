import { afterEach, expect, it, vi } from 'vitest';
import type { Product } from '@duckling/contracts';
import { checkoutInput, mergeCartLines, readDraft, type CartLine } from './lib';

const product: Product = {
  id: 'coffee',
  version: 1,
  name: 'Coffee',
  description: '',
  categoryId: 'coffee',
  price: 300,
  available: true,
  archived: false,
  image: '',
  color: '#ffffff',
  sort: 0,
  groups: [],
};
const line = (patch: Partial<CartLine> = {}): CartLine => ({
  id: 'first',
  product,
  quantity: 2,
  optionIds: ['oat', 'syrup'],
  note: 'Warm',
  ...patch,
});
afterEach(() => vi.unstubAllGlobals());

it('merges identical configurations regardless of option order and surrounding note whitespace', () => {
  const first = line();
  const merged = mergeCartLines([
    first,
    line({ id: 'second', quantity: 3, optionIds: ['syrup', 'oat'], note: ' Warm ' }),
  ]);
  expect(merged).toHaveLength(1);
  expect(merged[0]).toMatchObject({ id: 'first', quantity: 5, note: 'Warm' });
  expect(first.quantity).toBe(2);
});

it('keeps different products, options and notes separate', () => {
  expect(
    mergeCartLines([
      line(),
      line({ optionIds: ['oat'] }),
      line({ note: 'Cold' }),
      line({ product: { ...product, id: 'tea' } }),
    ]),
  ).toHaveLength(4);
});

it('preserves the original product version so stale pricing requires catalog review', () => {
  const merged = mergeCartLines([
    line(),
    line({ product: { ...product, version: 2, price: 400 } }),
  ]);
  expect(merged).toHaveLength(1);
  expect(merged[0]!.product.version).toBe(1);
  expect(checkoutInput({ lines: merged, key: 'key', note: '' }).items[0]!.version).toBe(1);
});

it('consolidates saved duplicates without changing an ambiguous checkout retry', () => {
  const lines = [line(), line({ id: 'second' })];
  const submission = checkoutInput({ lines, note: '', key: 'original-key' });
  vi.stubGlobal('localStorage', {
    getItem: () =>
      JSON.stringify({
        lines,
        note: '',
        key: 'original-key',
        submission,
      }),
  });
  const restored = readDraft();
  expect(restored.lines).toHaveLength(1);
  expect(restored.lines[0]!.quantity).toBe(4);
  expect(restored.key).toBe('original-key');
  expect(restored.submission).toEqual(submission);
});
