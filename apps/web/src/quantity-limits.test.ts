import { describe, expect, it } from 'vitest';
import {
  productQuantityLimit,
  quantityLimitViolations,
  normalizeProductQuantityLimits,
  type Product,
} from '@duckling/contracts';

const product: Product = {
  id: 'coffee',
  version: 1,
  name: 'Coffee',
  description: '',
  categoryId: 'drinks',
  price: 0,
  available: true,
  archived: false,
  image: '',
  color: '#ffffff',
  sort: 0,
  groups: [],
  quantityLimits: { maximum: 4, perServiceMode: true, dineIn: 2, takeaway: 6 },
};
describe('per-order product quantities', () => {
  it('simplifies single-method products without changing their active allowance or disabled-package fallback', () => {
    const single = { ...product, serviceModes: ['takeaway'] as const };
    const source = { ...single, serviceModes: [...single.serviceModes] };
    expect(normalizeProductQuantityLimits(source, true).quantityLimits).toEqual({
      ...product.quantityLimits,
      maximum: 6,
      perServiceMode: false,
    });
    expect(normalizeProductQuantityLimits(source, false)).toBe(source);
    expect(normalizeProductQuantityLimits(product, true)).toBe(product);
    const unlimited = { ...source, quantityLimits: { ...product.quantityLimits!, takeaway: null } };
    expect(normalizeProductQuantityLimits(unlimited, true).quantityLimits!.maximum).toBeNull();
  });
  it('uses general limits without the package and independent method limits when enabled', () => {
    expect(productQuantityLimit(product, false, 'takeaway')).toBe(4);
    expect(productQuantityLimit(product, true, 'dine-in')).toBe(2);
    expect(productQuantityLimit(product, true, 'takeaway')).toBe(6);
    expect(productQuantityLimit(product, true)).toBe(6);
    expect(productQuantityLimit({ ...product, serviceModes: ['dine-in'] }, true)).toBe(2);
    expect(
      productQuantityLimit(
        { ...product, quantityLimits: { ...product.quantityLimits!, takeaway: null } },
        true,
        'takeaway',
      ),
    ).toBeNull();
    expect(
      productQuantityLimit(
        { ...product, quantityLimits: { ...product.quantityLimits!, takeaway: null } },
        true,
      ),
    ).toBeNull();
    expect(productQuantityLimit({ ...product, quantityLimits: undefined }, true)).toBeNull();
    expect(
      productQuantityLimit(
        { ...product, quantityLimits: { ...product.quantityLimits!, perServiceMode: false } },
        true,
        'dine-in',
      ),
    ).toBe(4);
  });
  it('counts product IDs over all positions and permits the exact limit', () => {
    const positions = [
      { productId: 'coffee', quantity: 2 },
      { productId: 'coffee', quantity: 1 },
      { productId: 'another-product', quantity: 20 },
    ];
    expect(quantityLimitViolations([product], positions, true, 'dine-in')).toEqual([
      { productId: 'coffee', name: 'Coffee', quantity: 3, limit: 2 },
    ]);
    expect(quantityLimitViolations([product], positions, true, 'takeaway')).toEqual([]);
    expect(
      quantityLimitViolations([product], [{ productId: 'coffee', quantity: 2 }], true, 'dine-in'),
    ).toEqual([]);
  });
});
