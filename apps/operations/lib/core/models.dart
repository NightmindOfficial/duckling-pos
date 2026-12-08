import 'generated/models.g.dart';
export 'generated/models.g.dart';

typedef Catalog = CatalogDto;
typedef Category = CatalogDtoCategoriesItem;
typedef Product = CatalogDtoProductsItem;
typedef ProductGroup = CatalogDtoProductsItemGroupsItem;
typedef ProductOption = CatalogDtoProductsItemGroupsItemOptionsItem;
typedef Order = OrderDto;
typedef DisplayOrder = DisplayOrderDto;
typedef Session = SessionDto;

extension ProductAvailability on CatalogDtoProductsItem {
  bool get isAvailable => available && categoryUnavailable != true;
  bool get isOrderable => isAvailable && !archived && orderable != false;
  int? quantityLimit({required bool methodsEnabled, String? mode}) {
    final limits = quantityLimits;
    if (limits == null) return null;
    if (!methodsEnabled || !limits.perServiceMode) return limits.maximum;
    if (mode != null) {
      return mode == 'takeaway' ? limits.takeaway : limits.dineIn;
    }
    final applicable =
        (serviceModes == null || serviceModes!.isEmpty
                ? ['dine-in', 'takeaway']
                : serviceModes!)
            .map(
              (method) =>
                  method == 'takeaway' ? limits.takeaway : limits.dineIn,
            )
            .toList();
    return applicable.contains(null)
        ? null
        : applicable.cast<int>().reduce((a, b) => a > b ? a : b);
  }
}

/// FIFO unless a preparation deadline is near or overdue.
int comparePreparationUrgency(Order a, Order b, {DateTime? at}) {
  final now = at ?? DateTime.now();
  DateTime? deadline(Order order) =>
      ['accepted', 'preparing'].contains(order.status) &&
          order.preparationStartedAt != null &&
          (order.preparationSeconds ?? 0) > 0
      ? DateTime.parse(order.preparationStartedAt!)
            .add(Duration(seconds: order.preparationSeconds!))
      : null;
  int urgency(Order order, DateTime? end) {
    if (end == null) return 0;
    final remaining = end.difference(now).inSeconds;
    if (remaining <= 0) return 2;
    return remaining <= ((order.preparationSeconds ?? 0) * .2).clamp(5, 60)
        ? 1
        : 0;
  }

  final first = deadline(a), second = deadline(b);
  final priorityA = urgency(a, first), priorityB = urgency(b, second);
  if (priorityA != priorityB) return priorityB.compareTo(priorityA);
  if (priorityA > 0 && first != null && second != null) {
    final due = first.compareTo(second);
    if (due != 0) return due;
  }
  final arrival = a.number.compareTo(b.number);
  if (arrival != 0) return arrival;
  final created = a.createdAt.compareTo(b.createdAt);
  return created != 0 ? created : a.id.compareTo(b.id);
}

extension OrderLabels on OrderDto {
  OrderDtoAdditionsItem? get pendingAddition {
    for (final addition in additions ?? <OrderDtoAdditionsItem>[]) {
      if (addition.status == 'pending') return addition;
    }
    return null;
  }

  String get pickupLabel =>
      pickupCode ?? '#${number.toString().padLeft(3, '0')}';
}

extension DisplayLabels on DisplayOrderDto {
  String get pickupLabel =>
      pickupCode ?? '#${number.toString().padLeft(3, '0')}';
}

bool methodAllowed(List<String>? methods, String? mode) =>
    mode == null ||
    methods == null ||
    methods.isEmpty ||
    methods.contains(mode);

bool promoMatchesProduct(CatalogDtoPromotionsItem offer, Product product) =>
    offer.productIds.contains(product.id) ||
    (offer.categoryIds?.contains(product.categoryId) ?? false);
