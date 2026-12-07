import {
  priceBasket,
  type AppliedDiscount,
  type DiscountInput,
  type Order,
  type OrderItem,
} from '@duckling/contracts';
import { requireThat } from './errors.js';

export function discountAmount(base: number, input: DiscountInput): number {
  requireThat(
    input.type !== 'percent' || input.value <= 10000,
    400,
    'INVALID_DISCOUNT',
    'A percentage discount cannot exceed 100%.',
  );
  return Math.min(
    base,
    input.type === 'percent' ? Math.round((base * input.value) / 10000) : input.value,
  );
}
export function appliedDiscount(
  base: number,
  input: DiscountInput,
  source: AppliedDiscount['source'] = 'manual',
): AppliedDiscount {
  return {
    ...input,
    description: input.description.trim(),
    source,
    amount: discountAmount(base, input),
  };
}
export const lineTotal = (item: OrderItem) =>
  Math.max(0, item.unitPrice * item.quantity - (item.discount?.amount ?? 0));

/** Repricing uses the saved policy, so later settings changes cannot rewrite an order. */
export function repriceOrder(order: Order) {
  if (order.discount) discountAmount(0, order.discount);
  const result = priceBasket(
    order.items,
    order.pricesEnabled ? (order.promos ?? (order.promo ? [order.promo] : [])) : undefined,
    order.pricesEnabled ? order.takeawayDiscountPercent : 0,
    order.pricesEnabled ? order.discount : undefined,
    order.methodDiscountMode ?? 'takeaway',
    order.serviceMode,
  );
  requireThat(
    result.promoValid,
    409,
    'PROMO_CART_CHANGED',
    result.problems[0]?.reason ?? 'This promo code does not apply to this basket.',
  );
  order.items.forEach((item, i) => {
    item.discount = result.itemDiscounts[i];
  });
  order.total = result.total;
  order.discounts = result.discounts;
  return result;
}
