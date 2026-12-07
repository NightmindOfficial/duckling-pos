import { describe, it, expect } from 'vitest';
import {
  lineTotal,
  validOptions,
  checkoutInput,
  currencyScale,
  money,
  productPrice,
  type Draft,
} from './lib';
import type { Product } from '@duckling/contracts';
const product: Product = {
  id: 'coffee',
  version: 3,
  name: 'Latte',
  description: '',
  categoryId: 'coffee',
  price: 300,
  color: '#ffffff',
  image: '',
  sort: 0,
  available: true,
  archived: false,
  groups: [
    {
      id: 'milk',
      name: 'Milk',
      min: 1,
      max: 1,
      options: [
        { id: 'oat', name: 'Oat', price: 50 },
        { id: 'cow', name: 'Cow', price: 0 },
      ],
    },
  ],
};
describe('cart rules', () => {
  it('uses the correct minor-unit scale for different currencies', () => {
    expect(currencyScale('EUR')).toBe(100);
    expect(currencyScale('JPY')).toBe(1);
    expect(currencyScale('KWD')).toBe(1000);
    expect(money(1234, 'JPY', 'en')).toContain('1,234');
  });
  it('counts selected modifiers per unit', () =>
    expect(lineTotal({ id: 'x', product, quantity: 3, optionIds: ['oat'], note: '' })).toBe(1050));
  it('enforces required choices and maximum selections', () => {
    expect(validOptions(product, [])).toBe(false);
    expect(validOptions(product, ['oat'])).toBe(true);
    expect(validOptions(product, ['oat', 'cow'])).toBe(false);
  });
  it('sends product versions rather than client-calculated totals', () => {
    const draft: Draft = {
      key: 'key',
      note: 'Hello',
      lines: [{ id: 'line', product, quantity: 2, optionIds: ['oat'], note: 'Warm' }],
    };
    expect(checkoutInput(draft)).toEqual({
      channel: 'guest',
      items: [{ productId: 'coffee', version: 3, quantity: 2, optionIds: ['oat'], note: 'Warm' }],
      note: 'Hello',
    });
  });
});

it('labels zero-priced products without changing monetary totals or paid prices', () => {
  expect(productPrice(0, 'EUR', 'de')).toBe('gratis');
  expect(productPrice(0, 'EUR', 'en')).toBe('free');
  expect(productPrice(350, 'EUR', 'de')).toBe(money(350, 'EUR', 'de'));
  expect(money(0, 'EUR', 'de')).toContain('0,00');
});
