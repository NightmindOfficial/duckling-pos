import type { AppliedDiscount, DiscountInput, PromoSnapshot, PromoOffer } from './index.js';

export const reduction = (base: number, input?: DiscountInput) =>
  input
    ? Math.min(
        base,
        input.type === 'percent' ? Math.round((base * input.value) / 10000) : input.value,
      )
    : 0;

export const orderPromos = (order: { promos?: PromoSnapshot[]; promo?: PromoSnapshot }) =>
  order.promos ?? (order.promo ? [order.promo] : []);

/** Largest-remainder allocation keeps every cent accounted for, including small baskets. */
function allocate(bases: number[], amount: number): number[] {
  const total = bases.reduce((a, b) => a + b, 0);
  if (!total) return bases.map(() => 0);
  const amounts = bases.map((base) => Math.floor((base * amount) / total));
  const ranked = bases
    .map((base, index) => ({ index, fraction: (base * amount) % total }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  const left = amount - amounts.reduce((a, b) => a + b, 0);
  for (let i = 0; i < left; i++) amounts[ranked[i]!.index]!++;
  return amounts;
}

export type BasketLine = {
  productId: string;
  unitPrice: number;
  quantity: number;
  discount?: DiscountInput;
};
export interface PromoProblem {
  code: string;
  reason: string;
  kind: 'minimum' | 'method' | 'products' | 'free' | 'empty' | 'combination';
  blockingCode?: string;
  minimum?: number;
  missing?: number;
  serviceModes?: string[];
}
export function priceBasket(
  lines: readonly BasketLine[],
  promo?: PromoSnapshot | readonly PromoSnapshot[],
  takeawayPercent = 0,
  manual?: DiscountInput,
  methodMode: 'dine-in' | 'takeaway' = 'takeaway',
  serviceMode?: 'dine-in' | 'takeaway' | null,
) {
  const bases = lines.map((line) => Math.max(0, line.unitPrice * line.quantity));
  const subtotal = bases.reduce((a, b) => a + b, 0);
  const selected = promo === undefined ? [] : 'code' in promo ? [promo] : [...promo];
  const discounts: AppliedDiscount[] = [];
  const problems: PromoProblem[] = [];
  const promoAmounts: Record<string, number> = {};
  const productPromoDiscounts = bases.map(() => 0);
  let afterPromo = [...bases];
  const blocker =
    selected.length > 1 ? selected.find((p) => p.combinable === false)?.code : undefined;
  for (const offer of selected) {
    const matches = lines.map((line) => promoIncludesProduct(offer, line.productId));
    const eligible = bases.map((base, i) => (matches[i] ? base : 0));
    const remaining = afterPromo.map((base, i) => (matches[i] ? base : 0));
    const eligibleTotal = eligible.reduce((a, b) => a + b, 0);
    const remainingTotal = remaining.reduce((a, b) => a + b, 0);
    const kind: PromoProblem['kind'] | undefined = blocker
      ? 'combination'
      : !matches.some(Boolean)
        ? 'products'
        : eligibleTotal <= 0
          ? 'free'
          : serviceMode !== undefined &&
              offer.serviceModes?.length === 1 &&
              (!serviceMode || !offer.serviceModes.includes(serviceMode))
            ? 'method'
            : subtotal < offer.minimum
              ? 'minimum'
              : undefined;
    const reason =
      kind === 'combination'
        ? promoCombinationMessage(blocker!)
        : kind === 'products'
          ? 'This promo code requires eligible products in the basket.'
          : kind === 'free'
            ? 'The matching products are already free. No discount is needed.'
            : kind === 'minimum'
              ? 'The minimum order value for this promo code has not been reached.'
              : kind === 'method'
                ? offer.serviceModes!.includes('takeaway')
                  ? 'This promo code is only available for takeaway orders.'
                  : 'This promo code is only available for dine-in orders.'
                : undefined;
    if (reason) {
      problems.push({
        code: offer.code,
        reason,
        kind: kind!,
        blockingCode: blocker,
        minimum: offer.minimum,
        missing: Math.max(0, offer.minimum - subtotal),
        serviceModes: offer.serviceModes,
      });
      continue;
    }
    const amount = Math.min(
      reduction(remainingTotal, offer),
      offer.maximumDiscount ?? Number.MAX_SAFE_INTEGER,
    );
    if (amount <= 0) {
      problems.push({
        code: offer.code,
        kind: 'empty',
        reason: 'This promo code does not reduce the remaining eligible amount.',
      });
      continue;
    }
    promoAmounts[offer.code] = amount;
    discounts.push({
      type: offer.type,
      value: offer.value,
      description: `${offer.code}${offer.description ? ' · ' + offer.description : ''}`,
      source: 'promo',
      amount,
    });
    const allocated = allocate(remaining, amount);
    if (promoHasScope(offer))
      allocated.forEach((value, i) => {
        productPromoDiscounts[i]! += value;
      });
    afterPromo = afterPromo.map((base, i) => base - allocated[i]!);
  }
  const promoValid = !problems.some((p) => p.kind === 'combination');
  const promoAmount = discounts.reduce((sum, d) => sum + d.amount, 0);
  const eligibleTotal = subtotal;
  const takeaway = Math.round(((subtotal - promoAmount) * takeawayPercent) / 10000);
  if (takeawayPercent)
    discounts.push({
      type: 'percent',
      value: takeawayPercent,
      description: '',
      source: methodMode,
      amount: takeaway,
    });
  const takeawayAllocation = allocate(afterPromo, takeaway);
  const itemDiscounts = lines.map((line, i) =>
    line.discount
      ? {
          ...line.discount,
          source: 'manual' as const,
          amount: reduction(afterPromo[i]! - takeawayAllocation[i]!, line.discount),
        }
      : undefined,
  );
  let total =
    subtotal - promoAmount - takeaway - itemDiscounts.reduce((sum, d) => sum + (d?.amount ?? 0), 0);
  if (manual) {
    const discount = { ...manual, source: 'manual' as const, amount: reduction(total, manual) };
    discounts.push(discount);
    total -= discount.amount;
  }
  return {
    total,
    subtotal,
    discounts,
    itemDiscounts,
    promoValid,
    eligibleTotal,
    problems,
    promoAmounts,
    productPromoDiscounts,
  };
}

/** Mandatory automatic offers keep priority; explicit selections never silently replace them. */
export function selectAutomaticPromos(
  lines: readonly BasketLine[],
  selected: readonly PromoSnapshot[],
  offers: readonly PromoOffer[],
  mode?: 'dine-in' | 'takeaway' | null,
): PromoSnapshot[] {
  const result: PromoSnapshot[] = [];
  const previous = selected.filter((p) => p.automatic).map((p) => p.code);
  const automatic = offers
    .filter((p) => p.automatic && p.valid)
    .map((offer, index) => ({ offer, index }))
    .sort((a, b) => {
      const left = previous.indexOf(a.offer.code),
        right = previous.indexOf(b.offer.code);
      return (
        (left < 0 ? previous.length : left) - (right < 0 ? previous.length : right) ||
        a.index - b.index
      );
    });
  for (const { offer } of automatic) {
    if (result.some((p) => p.code === offer.code) || result.length >= 20) continue;
    const priced = priceBasket(lines, [...result, offer], 0, undefined, 'takeaway', mode);
    if (priced.promoValid && (priced.promoAmounts[offer.code] ?? 0) > 0) result.push(offer);
  }
  return [...result, ...selected.filter((p) => !p.automatic)];
}
export const promoHasScope = (offer: Pick<PromoSnapshot, 'productIds' | 'categoryIds'>) =>
  !!(offer.productIds.length || offer.categoryIds?.length);
export const promoIncludesProduct = (
  offer: Pick<PromoSnapshot, 'productIds' | 'categoryIds' | 'eligibleProductIds'>,
  productId: string,
) => !promoHasScope(offer) || (offer.eligibleProductIds ?? offer.productIds).includes(productId);
export const promoMatchesProduct = (
  offer: Pick<PromoSnapshot, 'productIds' | 'categoryIds'>,
  product: { id: string; categoryId: string },
) =>
  !promoHasScope(offer) ||
  offer.productIds.includes(product.id) ||
  !!offer.categoryIds?.includes(product.categoryId);
export function promoCombinationMessage(code: string, locale = 'en') {
  return locale === 'de'
    ? `Promo-Code „${code}“ kann nicht mit anderen Promo-Codes kombiniert werden.`
    : `Promo code “${code}” cannot be combined with other promo codes.`;
}

export function promoProblemText(problem: PromoProblem, currency: string, locale: string): string {
  if (problem.kind === 'combination' && problem.blockingCode)
    return promoCombinationMessage(problem.blockingCode, locale);
  if (problem.kind !== 'minimum') return problem.reason;
  const money = (value: number) =>
    new Intl.NumberFormat(locale, { style: 'currency', currency }).format(value / 100);
  return locale === 'de'
    ? `Mindestbestellwert: ${money(problem.minimum ?? 0)}. Füge noch ${money(problem.missing ?? 0)} hinzu, damit der Code wirkt.`
    : `Minimum order: ${money(problem.minimum ?? 0)}. Add ${money(problem.missing ?? 0)} more to activate this code.`;
}
