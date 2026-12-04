import type { AppliedDiscount, DiscountInput, Order, OrderItem } from '@duckling/contracts';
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
  let total = order.items.reduce((sum, item) => sum + lineTotal(item), 0);
  const discounts: AppliedDiscount[] = [];
  if (order.pricesEnabled && order.takeawayDiscountPercent) {
    const discount = appliedDiscount(
      total,
      { type: 'percent', value: order.takeawayDiscountPercent, description: '' },
      'takeaway',
    );
    discounts.push(discount);
    total -= discount.amount;
  }
  if (order.pricesEnabled && order.discount) {
    const discount = appliedDiscount(total, order.discount);
    discounts.push(discount);
    total -= discount.amount;
  }
  order.total = total;
  order.discounts = discounts;
}
