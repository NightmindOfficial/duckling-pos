import 'package:flutter_test/flutter_test.dart';
import 'package:duckling_operations/features/cart/cart_pricing.dart';

void main() {
  test('category offers distinguish free products and retain automatic codes during conflicts', () {
    final automatic = <String, dynamic>{
      'id': 'auto',
      'code': 'AUTO',
      'productIds': [],
      'categoryIds': ['drinks'],
      'eligibleProductIds': ['coffee'],
      'automatic': true,
      'valid': true,
      'combinable': false,
      'type': 'amount',
      'value': 100,
      'minimum': 0,
      'maximumDiscount': null,
    };
    final manual = {
      ...automatic,
      'id': 'manual',
      'code': 'MANUAL',
      'automatic': false,
      'combinable': true,
    };
    final lines = [(productId: 'coffee', base: 500, discount: null)];
    expect(priceCart(lines, promotions: [automatic]).total, 400);
    expect(
      priceCart(
        [(productId: 'coffee', base: 0, discount: null)],
        promotions: [automatic],
      ).problems.single.reason,
      contains('already free'),
    );
    final selected = automaticCartPromos(
      lines,
      [automatic, manual],
      [automatic],
      null,
    );
    expect(selected.map((p) => p['code']), ['AUTO', 'MANUAL']);
    expect(priceCart(lines, promotions: selected).promoValid, false);
    expect(
      priceCart(lines, promotions: selected).problems.first.reason,
      contains('“AUTO”'),
    );
  });

  test('matches stacked server offers and excludes incompatible methods and combinations', () {
    final first = <String, dynamic>{
      'code': 'FIRST',
      'productIds': ['coffee'],
      'type': 'amount',
      'value': 100,
      'minimum': 0,
      'maximumDiscount': null,
    };
    final second = {
      ...first,
      'code': 'SECOND',
      'type': 'percent',
      'value': 2500,
    };
    final lines = [(productId: 'coffee', base: 1000, discount: null)];
    final result = priceCart(
      lines,
      promotions: [first, second],
      takeawayPercent: 1000,
      manual: {'type': 'amount', 'value': 10},
    );
    expect(result.total, 597);
    expect(result.promoAmounts, {'FIRST': 100, 'SECOND': 225});
    expect(result.takeawayAmount, 68);
    expect(
      priceCart(
        lines,
        promotions: [
          {...first, 'combinable': false},
          second,
        ],
      ).promoValid,
      false,
    );
    expect(
      priceCart(
        lines,
        promotions: [
          {
            ...first,
            'serviceModes': ['takeaway'],
          },
        ],
        serviceMode: 'dine-in',
      ).problems.first.reason,
      contains('takeaway'),
    );
  });
  final promo = <String, dynamic>{
    'productIds': ['coffee'],
    'type': 'amount',
    'value': 100,
    'minimum': 0,
    'maximumDiscount': null,
  };
  test(
    'matches server ordering: promo, takeaway, manual position, manual order',
    () {
      final result = priceCart(
        [
          (
            productId: 'coffee',
            base: 1000,
            discount: {'type': 'amount', 'value': 200},
          ),
        ],
        promo: promo,
        takeawayPercent: 1000,
        manual: {'type': 'percent', 'value': 1000},
      );
      expect(result.total, 549);
      expect(result.promoAmount, 100);
      expect(result.takeawayAmount, 90);
      expect(result.lineDiscounts, [200]);
      expect(result.orderDiscount, 61);
    },
  );
  test(
    'scopes products, caps discounts and accounts for every rounding cent',
    () {
      final result = priceCart(
        [
          (productId: 'coffee', base: 101, discount: null),
          (productId: 'coffee', base: 101, discount: null),
          (productId: 'cake', base: 1000, discount: null),
        ],
        promo: {
          ...promo,
          'type': 'percent',
          'value': 5000,
          'maximumDiscount': 50,
        },
        takeawayPercent: 1000,
      );
      expect(result.total, 1037);
      expect(result.promoAmount, 50);
      expect(result.takeawayAmount, 115);
      expect(
        priceCart([
          (productId: 'cake', base: 1000, discount: null),
        ], promo: promo).promoValid,
        true,
      );
    },
  );
}
