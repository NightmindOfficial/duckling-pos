int reducePrice(int base, Map<String, dynamic>? discount) => discount == null
    ? 0
    : (discount['type'] == 'percent'
              ? (base * (discount['value'] as num) / 10000).round()
              : (discount['value'] as num).toInt())
          .clamp(0, base);

List<int> _allocate(List<int> bases, int amount) {
  final total = bases.fold<int>(0, (a, b) => a + b);
  if (total == 0) return bases.map((_) => 0).toList();
  final values = bases.map((base) => base * amount ~/ total).toList();
  final ranks = List.generate(bases.length, (i) => i)
    ..sort((a, b) {
      final delta = (bases[b] * amount % total).compareTo(
        bases[a] * amount % total,
      );
      return delta == 0 ? a.compareTo(b) : delta;
    });
  final remainder = amount - values.fold<int>(0, (a, b) => a + b);
  for (var i = 0; i < remainder; i++) {
    values[ranks[i]]++;
  }
  return values;
}

class CartPrices {
  final int total, promoAmount, takeawayAmount, orderDiscount;
  final List<int> lineDiscounts;
  final bool promoValid;
  final List<({String code, String reason})> problems;
  final Map<String, int> promoAmounts;
  const CartPrices(
    this.total,
    this.promoAmount,
    this.takeawayAmount,
    this.orderDiscount,
    this.lineDiscounts,
    this.promoValid, {
    this.problems = const [],
    this.promoAmounts = const {},
  });
}

CartPrices priceCart(
  List<({String productId, int base, Map<String, dynamic>? discount})> lines, {
  Map<String, dynamic>? promo,
  List<Map<String, dynamic>>? promotions,
  String? serviceMode,
  int takeawayPercent = 0,
  Map<String, dynamic>? manual,
}) {
  final bases = lines.map((l) => l.base).toList();
  final subtotal = bases.fold<int>(0, (a, b) => a + b);
  final offers =
      promotions ?? (promo == null ? <Map<String, dynamic>>[] : [promo]);
  final problems = <({String code, String reason})>[];
  final promoAmounts = <String, int>{};
  var afterPromo = [...bases];
  final exclusive = offers.where((p) => p['combinable'] == false).firstOrNull;
  final blocker = offers.length > 1 && exclusive != null
      ? exclusive['code']?.toString()
      : null;
  for (final offer in offers) {
    final code = offer['code'] as String? ?? '';
    final ids =
        (offer['eligibleProductIds'] as List?) ??
        (offer['productIds'] as List?) ??
        [];
    final scoped =
        ((offer['productIds'] as List?)?.isNotEmpty ?? false) ||
        ((offer['categoryIds'] as List?)?.isNotEmpty ?? false);
    final matches = List.generate(
      lines.length,
      (i) => !scoped || ids.contains(lines[i].productId),
    );
    final methods = (offer['serviceModes'] as List?) ?? [];
    final eligible = List.generate(
      lines.length,
      (i) => matches[i] ? bases[i] : 0,
    );
    final remaining = List.generate(
      lines.length,
      (i) => eligible[i] > 0 ? afterPromo[i] : 0,
    );
    final eligibleTotal = eligible.fold<int>(0, (a, b) => a + b);
    final remainingTotal = remaining.fold<int>(0, (a, b) => a + b);
    final String? problem = blocker != null
        ? 'Promo code “$blocker” cannot be combined with other promo codes.'
        : !matches.any((value) => value)
        ? 'This promo code requires eligible products in the basket.'
        : eligibleTotal <= 0
        ? 'The matching products are already free. No discount is needed.'
        : serviceMode != null &&
              methods.isNotEmpty &&
              !methods.contains(serviceMode)
        ? methods.contains('takeaway')
              ? 'This promo code is only available for takeaway orders.'
              : 'This promo code is only available for dine-in orders.'
        : subtotal < (offer['minimum'] as num).toInt()
        ? 'The minimum order value for this promo code has not been reached.'
        : null;
    if (problem != null) {
      problems.add((code: code, reason: problem));
      continue;
    }
    final amount = reducePrice(
      remainingTotal,
      offer,
    ).clamp(0, (offer['maximumDiscount'] as num?)?.toInt() ?? subtotal).toInt();
    if (amount <= 0) {
      problems.add((
        code: code,
        reason:
            'This promo code does not reduce the remaining eligible amount.',
      ));
      continue;
    }
    promoAmounts[code] = amount;
    final allocation = _allocate(remaining, amount);
    afterPromo = List.generate(
      afterPromo.length,
      (i) => afterPromo[i] - allocation[i],
    );
  }
  final valid = blocker == null;
  final promoAmount = promoAmounts.values.fold<int>(0, (a, b) => a + b);
  final takeaway = ((subtotal - promoAmount) * takeawayPercent / 10000).round();
  final takeawayAllocation = _allocate(afterPromo, takeaway);
  final discounts = List.generate(
    lines.length,
    (i) =>
        reducePrice(afterPromo[i] - takeawayAllocation[i], lines[i].discount),
  );
  final beforeManual =
      subtotal -
      promoAmount -
      takeaway -
      discounts.fold<int>(0, (a, b) => a + b);
  final manualAmount = reducePrice(beforeManual, manual);
  return CartPrices(
    beforeManual - manualAmount,
    promoAmount,
    takeaway,
    manualAmount,
    discounts,
    valid,
    problems: problems,
    promoAmounts: promoAmounts,
  );
}

List<Map<String, dynamic>> automaticCartPromos(
  List<({String productId, int base, Map<String, dynamic>? discount})> lines,
  List<Map<String, dynamic>> selected,
  List<Map<String, dynamic>> offers,
  String? mode,
) {
  final result = <Map<String, dynamic>>[];
  final previous = selected
      .where((p) => p['automatic'] == true)
      .map((p) => p['code'])
      .toList();
  final positions = {
    for (var i = 0; i < offers.length; i++) offers[i]['code']: i,
  };
  final ordered = [...offers]
    ..sort((a, b) {
      final left = previous.indexOf(a['code']),
          right = previous.indexOf(b['code']);
      final priority = (left < 0 ? previous.length : left).compareTo(
        right < 0 ? previous.length : right,
      );
      return priority != 0
          ? priority
          : positions[a['code']]!.compareTo(positions[b['code']]!);
    });
  for (final offer in ordered) {
    if (offer['automatic'] != true ||
        offer['valid'] == false ||
        result.length >= 20 ||
        result.any((p) => p['code'] == offer['code'])) {
      continue;
    }
    final pricing = priceCart(
      lines,
      promotions: [...result, offer],
      serviceMode: mode,
    );
    if (pricing.promoValid && (pricing.promoAmounts[offer['code']] ?? 0) > 0) {
      result.add(offer);
    }
  }
  return [...result, ...selected.where((p) => p['automatic'] != true)];
}
