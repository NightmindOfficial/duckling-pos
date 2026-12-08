import '../../core/models.dart';
import '../cart/cart_bloc.dart';

String? promoReason(
  Catalog catalog,
  CartState cart,
  Map<String, dynamic> offer, {
  List<Map<String, dynamic>>? selected,
  List<CartLine>? lines,
  String? mode,
}) {
  if (offer['valid'] == false) {
    return offer['reason'] as String? ?? 'This promo code is unavailable.';
  }
  final candidates = [
    ...(selected ?? cart.selectedPromos).where(
      (p) => p['code'] != offer['code'],
    ),
    offer,
  ];
  if (candidates.length > 20) {
    return 'Use no more than 20 promo codes per order.';
  }
  final result = priceCart(
    (lines ?? cart.lines)
        .map(
          (line) => (
            productId: line.product.id,
            base: line.unitPrice * line.quantity,
            discount: line.discount,
          ),
        )
        .toList(),
    promotions: candidates,
    serviceMode: catalog.settings.orderMethodsEnabled
        ? mode ?? cart.serviceMode
        : null,
  );
  return result.problems.firstOrNull?.reason;
}
