import { expect, it } from 'vitest';
import { configurationServiceModes, type Product } from '@duckling/contracts';
import { matchesProduct } from './product-filters';
const product: Product = {
  id: 'coffee',
  version: 1,
  name: 'Grüner Kaffee',
  description: 'Organic blend',
  price: 0,
  available: true,
  archived: false,
  image: '',
  color: '#e4ebd9',
  sort: 0,
  groups: [],
  categoryId: 'coffee',
  tags: ['vegan', 'gluten-free'],
};
it('combines category, search and all selected properties with explicit product properties', () => {
  expect(matchesProduct(product, 'coffee', ' grüNER ', ['vegan', 'gluten-free'])).toBe(true);
  expect(matchesProduct(product, 'all', '', ['vegan', 'spicy'])).toBe(false);
  expect(matchesProduct(product, 'tea', '', ['vegan'])).toBe(false);
  expect(matchesProduct({ ...product, archived: true }, 'all', '', [])).toBe(false);
  expect(matchesProduct({ ...product, tags: undefined }, 'all', '', ['vegan'])).toBe(false);
});

it('includes feasible option properties, but excludes unavailable options and incompatible selections', () => {
  const configurable: Product = {
    ...product,
    tags: [],
    groups: [
      {
        id: 'milk',
        name: 'Milk',
        min: 1,
        max: 1,
        options: [
          { id: 'oat', name: 'Oat', price: 0, tags: ['lactose-free', 'vegan'] },
          { id: 'cow', name: 'Milk', price: 0, tags: ['organic'] },
          { id: 'none', name: 'Unavailable', price: 0, tags: ['gluten-free'], available: false },
        ],
      },
    ],
  };
  expect(matchesProduct(configurable, 'all', '', ['lactose-free'])).toBe(true);
  expect(matchesProduct(configurable, 'all', '', ['lactose-free', 'vegan'])).toBe(true);
  expect(matchesProduct(configurable, 'all', '', ['lactose-free', 'organic'])).toBe(false);
  expect(matchesProduct(configurable, 'all', '', ['gluten-free'])).toBe(false);
});

it('intersects selected option methods and inherits a single product restriction', () => {
  const p: Product = {
    ...product,
    tags: [],
    groups: [
      {
        id: 'cup',
        name: 'Cup',
        min: 0,
        max: 2,
        options: [
          { id: 'china', name: 'China', price: 0, serviceModes: ['dine-in'] },
          { id: 'paper', name: 'Paper', price: 0, serviceModes: ['takeaway'] },
        ],
      },
    ],
  };
  expect(configurationServiceModes(p, [])).toEqual(['dine-in', 'takeaway']);
  expect(configurationServiceModes(p, ['paper'])).toEqual(['takeaway']);
  expect(configurationServiceModes(p, ['paper', 'china'])).toEqual([]);
  expect(configurationServiceModes({ ...p, serviceModes: ['takeaway'] }, ['china'])).toEqual([
    'takeaway',
  ]);
});
