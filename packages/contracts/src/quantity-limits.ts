import type { Product } from './index.js';
import type { ServiceMode } from './commerce.js';

/** A single method needs one visible limit. Preserve its active allowance when simplifying. */
export function normalizeProductQuantityLimits<
  T extends Pick<Product, 'quantityLimits' | 'serviceModes'>,
>(product: T, methodsEnabled: boolean): T {
  if (
    !methodsEnabled ||
    product.serviceModes?.length !== 1 ||
    !product.quantityLimits?.perServiceMode
  )
    return product;
  return {
    ...product,
    quantityLimits: {
      ...product.quantityLimits,
      maximum: productQuantityLimit(product, true, product.serviceModes[0]),
      perServiceMode: false,
    },
  };
}

/** Without a chosen method the menu allows the largest applicable allowance. */
export function productQuantityLimit(
  product: Pick<Product, 'quantityLimits' | 'serviceModes'>,
  methodsEnabled: boolean,
  mode?: ServiceMode,
): number | null {
  const limits = product.quantityLimits;
  if (!limits) return null;
  if (!methodsEnabled || !limits.perServiceMode) return limits.maximum;
  if (mode) return mode === 'takeaway' ? limits.takeaway : limits.dineIn;
  const applicable = (
    product.serviceModes?.length ? product.serviceModes : ['dine-in', 'takeaway']
  ).map((method) => (method === 'takeaway' ? limits.takeaway : limits.dineIn));
  return applicable.includes(null) ? null : Math.max(...(applicable as number[]));
}

export interface ProductQuantityViolation {
  productId: string;
  name: string;
  quantity: number;
  limit: number;
}
/** Counts product IDs, independent of options, notes or the number of basket positions. */
export function quantityLimitViolations(
  products: readonly Product[],
  items: readonly { productId: string; quantity: number }[],
  methodsEnabled: boolean,
  mode?: ServiceMode,
): ProductQuantityViolation[] {
  const counts = new Map<string, number>();
  for (const item of items)
    counts.set(item.productId, (counts.get(item.productId) ?? 0) + item.quantity);
  return products.flatMap((product) => {
    const quantity = counts.get(product.id) ?? 0;
    const limit = productQuantityLimit(product, methodsEnabled, mode);
    return limit !== null && quantity > limit
      ? [{ productId: product.id, name: product.name, quantity, limit }]
      : [];
  });
}
