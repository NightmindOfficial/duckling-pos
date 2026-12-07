import { describe, it, expect } from 'vitest';
import { priceBasket, selectAutomaticPromos, type PromoSnapshot } from '@duckling/contracts';

const promo: PromoSnapshot = {
  id: 'offer',
  code: 'COFFEE',
  description: '',
  type: 'amount',
  value: 100,
  minimum: 0,
  maximumDiscount: null,
  productIds: ['coffee'],
};
describe('promotion and discount order', () => {
  it('keeps mandatory automatic codes when manual codes conflict and names the actual blocker', () => {
    const lines = [{ productId: 'coffee', unitPrice: 500, quantity: 1 }];
    const automatic = { ...promo, code: 'AUTO', automatic: true, valid: true, combinable: false };
    const manual = { ...promo, code: 'MANUAL', combinable: true };
    const selected = selectAutomaticPromos(lines, [automatic, manual], [automatic]);
    expect(selected.map((p) => p.code)).toEqual(['AUTO', 'MANUAL']);
    expect(priceBasket(lines, selected)).toMatchObject({
      promoValid: false,
      problems: expect.arrayContaining([
        {
          kind: 'combination',
          blockingCode: 'AUTO',
          code: expect.any(String),
          reason: expect.any(String),
          minimum: expect.any(Number),
          missing: expect.any(Number),
          serviceModes: undefined,
        },
      ]),
    });
    const incomingExclusive = { ...manual, combinable: false };
    const allowedAuto = { ...automatic, combinable: true };
    expect(
      priceBasket(
        lines,
        selectAutomaticPromos(lines, [allowedAuto, incomingExclusive], [allowedAuto]),
      ).problems[0]!.blockingCode,
    ).toBe('MANUAL');
  });
  it('prices category snapshots and distinguishes free matching products from missing ones', () => {
    const category = {
      ...promo,
      productIds: [],
      categoryIds: ['drinks'],
      eligibleProductIds: ['coffee'],
    };
    expect(
      priceBasket([{ productId: 'coffee', unitPrice: 500, quantity: 1 }], category),
    ).toMatchObject({ total: 400, productPromoDiscounts: [100] });
    expect(
      priceBasket([{ productId: 'cake', unitPrice: 500, quantity: 1 }], category).problems[0]!.kind,
    ).toBe('products');
    expect(
      priceBasket([{ productId: 'coffee', unitPrice: 0, quantity: 1 }], category).problems[0]!,
    ).toMatchObject({ kind: 'free', reason: expect.stringContaining('already free') });
    expect(
      priceBasket([{ productId: 'coffee', unitPrice: 500, quantity: 1 }], {
        ...category,
        eligibleProductIds: [],
      }).promoAmounts,
    ).toEqual({});
  });

  it('adds automatic offers only when effective and preserves dormant manual selections', () => {
    const lines = [{ productId: 'coffee', unitPrice: 240, quantity: 1 }];
    const automatic = { ...promo, code: 'AUTO', automatic: true, valid: true, minimum: 500 };
    expect(selectAutomaticPromos(lines, [], [automatic])).toEqual([]);
    const bigger = [{ ...lines[0]!, quantity: 3 }];
    expect(selectAutomaticPromos(bigger, [], [automatic])[0]!.code).toBe('AUTO');
    expect(selectAutomaticPromos(lines, [automatic], [automatic])).toEqual([]);
    const pending = { ...promo, minimum: 500 };
    const priced = priceBasket(lines, [pending]);
    expect(priced).toMatchObject({
      total: 240,
      promoValid: true,
      promoAmounts: {},
      problems: [{ kind: 'minimum', missing: 260 }],
    });
    expect(priceBasket(bigger, [pending]).productPromoDiscounts).toEqual([100]);
    expect(
      priceBasket(
        bigger,
        [{ ...pending, serviceModes: ['takeaway'] }],
        0,
        undefined,
        'takeaway',
        'dine-in',
      ),
    ).toMatchObject({
      total: 720,
      promoValid: true,
      promoAmounts: {},
      problems: [{ kind: 'method' }],
    });
  });

  it('stacks codes against the remaining eligible value and enforces exclusive offers', () => {
    const lines = [{ productId: 'coffee', unitPrice: 1000, quantity: 1 }];
    const second = {
      ...promo,
      id: 'second',
      code: 'SECOND',
      type: 'percent' as const,
      value: 2500,
    };
    const result = priceBasket(
      lines,
      [promo, second],
      1000,
      { type: 'amount', value: 10, description: '' },
      'dine-in',
      'dine-in',
    );
    expect(result.total).toBe(597); // 1000 - 100 - 225 - 68 - 10
    expect(result.discounts.map((d) => d.source)).toEqual(['promo', 'promo', 'dine-in', 'manual']);
    expect(
      priceBasket(lines, [{ ...promo, combinable: false }, second]).problems[0]!.reason,
    ).toMatch(/cannot be combined/);
    expect(
      priceBasket(
        lines,
        [{ ...promo, serviceModes: ['takeaway'] }],
        0,
        undefined,
        'takeaway',
        'dine-in',
      ).problems[0]!.reason,
    ).toMatch(/takeaway/);
  });
  it('applies promo, takeaway, line discounts and order discount in that order', () => {
    const result = priceBasket(
      [
        {
          productId: 'coffee',
          unitPrice: 1000,
          quantity: 1,
          discount: { type: 'amount', value: 200, description: '' },
        },
      ],
      promo,
      1000,
      { type: 'percent', value: 1000, description: '' },
    );
    expect(result.total).toBe(549);
    expect(result.discounts.map((d) => [d.source, d.amount])).toEqual([
      ['promo', 100],
      ['takeaway', 90],
      ['manual', 61],
    ]);
    expect(result.itemDiscounts[0]!.amount).toBe(200);
  });
  it('limits product-scoped deductions and distributes rounding cents exactly', () => {
    const result = priceBasket(
      [
        { productId: 'coffee', unitPrice: 101, quantity: 1 },
        { productId: 'coffee', unitPrice: 101, quantity: 1 },
        { productId: 'cake', unitPrice: 1000, quantity: 1 },
      ],
      { ...promo, type: 'percent', value: 5000, maximumDiscount: 50 },
      1000,
    );
    expect(result.total).toBe(1037);
    expect(result.discounts.map((d) => d.amount)).toEqual([50, 115]);
    expect(
      priceBasket([{ productId: 'cake', unitPrice: 1000, quantity: 1 }], promo).promoValid,
    ).toBe(true);
    expect(
      priceBasket([{ productId: 'coffee', unitPrice: 50, quantity: 1 }], { ...promo, minimum: 100 })
        .promoValid,
    ).toBe(true);
  });
  it('never makes totals negative, including one-cent lines and overlapping discounts', () => {
    for (let size = 1; size < 20; size++) {
      const result = priceBasket(
        Array.from({ length: size }, (_, i) => ({
          productId: 'coffee',
          unitPrice: i + 1,
          quantity: 1,
          discount: { type: 'amount' as const, value: 10000, description: '' },
        })),
        { ...promo, value: 10000 },
        10000,
        { type: 'percent', value: 10000, description: '' },
      );
      expect(result.total).toBe(0);
      expect(
        result.discounts.reduce((sum, d) => sum + d.amount, 0) +
          result.itemDiscounts.reduce((sum, d) => sum + (d?.amount ?? 0), 0),
      ).toBe(result.subtotal);
    }
  });
});
