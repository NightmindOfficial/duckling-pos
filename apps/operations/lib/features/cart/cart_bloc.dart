import 'cart_pricing.dart';
export 'cart_pricing.dart';

import 'dart:convert';

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:bloc_concurrency/bloc_concurrency.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:uuid/uuid.dart';

import '../../core/api.dart';
import '../../core/order_repository.dart';
import '../../core/models.dart';

class CartLine {
  final Map<String, dynamic>? discount;
  final String id;
  final Product product;
  final int quantity;
  final List<String> optionIds;
  final String note;
  const CartLine({
    this.discount,
    required this.id,
    required this.product,
    required this.quantity,
    required this.optionIds,
    required this.note,
  });
  int get unitPrice =>
      (product.price +
              product.groups
                  .expand((g) => g.options)
                  .where((o) => optionIds.contains(o.id))
                  .fold<int>(0, (sum, o) => sum + o.price))
          .clamp(0, 100000000)
          .toInt();
  int get total =>
      unitPrice * quantity - cartDiscountAmount(unitPrice * quantity, discount);
  CartLine withQuantity(int value) => CartLine(
    id: id,
    discount: discount,
    product: product,
    quantity: value,
    optionIds: optionIds,
    note: note,
  );
  Map<String, dynamic> toJson() => {
    if (discount != null) 'discount': discount,
    'id': id,
    'product': product.toJson(),
    'quantity': quantity,
    'optionIds': optionIds,
    'note': note,
  };
  factory CartLine.fromJson(Map<String, dynamic> json) => CartLine(
    id: json['id'],
    discount: json['discount'] == null
        ? null
        : Map<String, dynamic>.from(json['discount']),
    product: Product.fromJson(json['product']),
    quantity: json['quantity'],
    optionIds: List<String>.from(json['optionIds']),
    note: json['note'],
  );
}

List<CartLine> mergeCartLines(Iterable<CartLine> lines) {
  final grouped = <String, CartLine>{};
  for (final line in lines) {
    final options = line.optionIds.toSet().toList()..sort();
    final note = line.note.trim();
    final key = jsonEncode([line.product.id, options, note]);
    final previous = grouped[key];
    grouped[key] = previous == null
        ? CartLine(
            id: line.id,
            discount: line.discount,
            product: line.product,
            quantity: line.quantity,
            optionIds: options,
            note: note,
          )
        : previous.withQuantity(previous.quantity + line.quantity);
  }
  return grouped.values.toList();
}

int cartDiscountAmount(int base, Map<String, dynamic>? discount) =>
    discount == null
    ? 0
    : (discount['type'] == 'percent'
              ? (base * (discount['value'] as int) / 10000).round()
              : discount['value'] as int)
          .clamp(0, base)
          .toInt();

class CartQuantityViolation {
  final Product product;
  final int limit, quantity;
  const CartQuantityViolation(this.product, this.limit, this.quantity);
}

List<CartQuantityViolation> cartQuantityViolations(
  Iterable<CartLine> lines, {
  required bool methodsEnabled,
  String? mode,
  Iterable<Product>? products,
}) {
  final counts = <String, int>{};
  final current = <String, Product>{};
  for (final line in lines) {
    counts[line.product.id] = (counts[line.product.id] ?? 0) + line.quantity;
    current[line.product.id] = line.product;
  }
  for (final product in products ?? <Product>[]) {
    if (current.containsKey(product.id)) current[product.id] = product;
  }
  return [
    for (final product in current.values)
      if (product.quantityLimit(methodsEnabled: methodsEnabled, mode: mode)
          case final int limit)
        if (counts[product.id]! > limit)
          CartQuantityViolation(product, limit, counts[product.id]!),
  ];
}

class CartState {
  final List<Map<String, dynamic>>? promoSelections;
  final Map<String, dynamic>? promo;
  final Map<String, dynamic>? discount;
  final String serviceMode;
  final List<CartLine> lines;
  final String note, key;
  final Map<String, dynamic>? pending;
  final bool busy;
  final String? error, receiptId;
  final String? errorCode;
  final int? orderNumber;
  final String? pickupCode;
  const CartState({
    this.promoSelections,
    this.promo,
    this.discount,
    this.serviceMode = 'dine-in',
    this.lines = const [],
    this.note = '',
    required this.key,
    this.pending,
    this.busy = false,
    this.error,
    this.errorCode,
    this.receiptId,
    this.orderNumber,
    this.pickupCode,
  });
  List<Map<String, dynamic>> get selectedPromos =>
      promoSelections ?? (promo == null ? [] : [promo!]);
  bool get locked => busy || pending != null;
  int get subtotal => lines.fold(0, (sum, l) => sum + l.total);
  CartPrices pricing({
    int takeawayPercent = 0,
    bool manual = true,
    bool promos = true,
    bool methodsEnabled = true,
  }) => priceCart(
    lines
        .map(
          (line) => (
            productId: line.product.id,
            base: line.unitPrice * line.quantity,
            discount: manual ? line.discount : null,
          ),
        )
        .toList(),
    promotions: promos ? selectedPromos : [],
    serviceMode: methodsEnabled ? serviceMode : null,
    takeawayPercent: takeawayPercent,
    manual: manual ? discount : null,
  );
  int totalWith({
    int takeawayPercent = 0,
    bool manual = true,
    bool promos = true,
    bool methodsEnabled = true,
  }) => pricing(
    takeawayPercent: takeawayPercent,
    manual: manual,
    promos: promos,
    methodsEnabled: methodsEnabled,
  ).total;

  int get total => totalWith();
  int get count => lines.fold(0, (sum, l) => sum + l.quantity);
  Map<String, dynamic> get checkout => {
    'channel': 'pos',
    'promoCodes': selectedPromos.map((p) => p['code']).toList(),
    if (promo != null) 'promoCode': promo!['code'],
    if (discount != null) 'discount': discount,
    'items': lines
        .map(
          (l) => {
            if (l.discount != null) 'discount': l.discount,
            'productId': l.product.id,
            'version': l.product.version,
            'quantity': l.quantity,
            'optionIds': l.optionIds,
            'note': l.note,
          },
        )
        .toList(),
    'note': note,
  };
}

abstract interface class DraftStorage {
  Map<String, dynamic>? load();
  Future<void> save(Map<String, dynamic> value);
}

class PreferencesDraftStorage implements DraftStorage {
  final SharedPreferences preferences;
  PreferencesDraftStorage(this.preferences);
  @override
  Map<String, dynamic>? load() {
    try {
      final raw = preferences.getString('duckling.pos.cart');
      return raw == null ? null : jsonDecode(raw);
    } catch (_) {
      return null;
    }
  }

  @override
  Future<void> save(Map<String, dynamic> value) async {
    await preferences.setString('duckling.pos.cart', jsonEncode(value));
  }
}

sealed class CartEvent {}

class AddLine extends CartEvent {
  final List<Map<String, dynamic>> promos;
  final CartLine line;
  final Catalog? catalog;
  final String? replacesId;
  AddLine(this.line, {this.catalog, this.promos = const [], this.replacesId});
}

class SetQuantity extends CartEvent {
  final String id;
  final int quantity;
  final Catalog? catalog;
  SetQuantity(this.id, this.quantity, {this.catalog});
}

class SetNote extends CartEvent {
  final String note;
  SetNote(this.note);
}

class SubmitCart extends CartEvent {
  final bool includeDiscounts;
  final bool includePromos;
  final bool includeServiceMode;
  final bool closedOrderingConfirmed;
  final bool productHoursConfirmed;
  SubmitCart({
    this.includeDiscounts = false,
    this.includePromos = false,
    this.includeServiceMode = false,
    this.closedOrderingConfirmed = false,
    this.productHoursConfirmed = false,
  });
}

class ReviewCatalog extends CartEvent {
  final Catalog catalog;
  ReviewCatalog(this.catalog);
}

class DismissReceipt extends CartEvent {}

class SetCartPromos extends CartEvent {
  final List<Map<String, dynamic>> promos;
  SetCartPromos(this.promos);
}

class SetCartPromo extends CartEvent {
  final Map<String, dynamic>? promo;
  SetCartPromo(this.promo);
}

class SetCartDiscount extends CartEvent {
  final String? lineId;
  final Map<String, dynamic>? discount;
  SetCartDiscount(this.discount, {this.lineId});
}

class SetServiceMode extends CartEvent {
  final String mode;
  SetServiceMode(this.mode);
}

class SyncPromotions extends CartEvent {
  final Catalog catalog;
  SyncPromotions(this.catalog);
}

class CartBloc extends Bloc<CartEvent, CartState> {
  Catalog? _catalog;
  final OrderSubmissionRepository orders;
  final DraftStorage storage;
  static const _uuid = Uuid();
  static const quantityLimitMessage =
      'You can order up to 20 of each product configuration.';
  CartBloc(this.orders, this.storage) : super(_restore(storage)) {
    on<CartEvent>((event, emit) async {
      if (event is SubmitCart) {
        await _submit(
          emit,
          event.closedOrderingConfirmed,
          event.productHoursConfirmed,
          event.includeServiceMode,
          event.includeDiscounts,
          event.includePromos,
        );
        return;
      }
      if (event is SyncPromotions) _catalog = event.catalog;
      if (state.locked) return;
      if (event is DismissReceipt) {
        emit(
          CartState(
            lines: state.lines,
            note: state.note,
            key: state.key,
            serviceMode: state.serviceMode,
            discount: state.discount,
            promo: state.promo,
            promoSelections: state.selectedPromos,
          ),
        );
        return;
      }
      var discount = state.discount;
      var promos = event is SetCartPromos
          ? event.promos
          : event is SetCartPromo
          ? (event.promo == null ? <Map<String, dynamic>>[] : [event.promo!])
          : state.selectedPromos;
      var lines = state.lines;
      var note = state.note;
      String? error;
      if (event is AddLine) {
        if (event.replacesId != null &&
            !lines.any((line) => line.id == event.replacesId)) {
          return;
        }
        lines = mergeCartLines(
          event.replacesId == null
              ? [...lines, event.line]
              : lines.map(
                  (line) => line.id == event.replacesId ? event.line : line,
                ),
        );
        if (lines.any((line) => line.quantity > 20)) {
          lines = state.lines;
          error = quantityLimitMessage;
        }
      }
      if (event is SetQuantity) {
        lines = lines
            .where((l) => l.id != event.id || event.quantity > 0)
            .map(
              (l) => l.id == event.id
                  ? l.withQuantity(
                      event.quantity.clamp(
                        1,
                        l.quantity > 20 ? l.quantity : 20,
                      ),
                    )
                  : l,
            )
            .toList();
      }
      final changedProduct = event is AddLine
          ? event.line.product.id
          : event is SetQuantity
          ? state.lines
                .where((line) => line.id == event.id)
                .firstOrNull
                ?.product
                .id
          : null;
      final catalog = event is AddLine
          ? event.catalog
          : event is SetQuantity
          ? event.catalog
          : null;
      final increasesQuantity =
          event is AddLine ||
          (event is SetQuantity &&
              event.quantity >
                  (state.lines
                          .where((line) => line.id == event.id)
                          .firstOrNull
                          ?.quantity ??
                      0));
      if (changedProduct != null && increasesQuantity) {
        final violations = cartQuantityViolations(
          lines,
          methodsEnabled: catalog?.settings.orderMethodsEnabled ?? false,
          mode: state.serviceMode,
          products: catalog?.products,
        ).where((v) => v.product.id == changedProduct);
        if (violations.isNotEmpty) {
          final v = violations.first;
          lines = state.lines;
          error =
              '${v.product.name}: maximum ${v.limit} per order across all configurations.';
        }
      }
      if (event is SetNote) note = event.note;
      if (event is SetCartDiscount) {
        if (event.lineId == null) {
          discount = event.discount;
        } else {
          lines = lines
              .map(
                (l) => l.id != event.lineId
                    ? l
                    : CartLine(
                        id: l.id,
                        product: l.product,
                        quantity: l.quantity,
                        optionIds: l.optionIds,
                        note: l.note,
                        discount: event.discount,
                      ),
              )
              .toList();
        }
      }
      if (event is ReviewCatalog) {
        lines = lines
            .where(
              (line) => event.catalog.products.any(
                (product) =>
                    product.id == line.product.id &&
                    product.isAvailable &&
                    !product.archived,
              ),
            )
            .map((line) {
              final matches = event.catalog.products.where(
                (p) => p.id == line.product.id,
              );
              if (matches.isEmpty) return line;
              final product = matches.first;
              final ids = product.groups
                  .expand((g) => g.options)
                  .where((o) => o.available != false)
                  .map((o) => o.id)
                  .toSet();
              return CartLine(
                id: line.id,
                discount: line.discount,
                product: product,
                quantity: line.quantity,
                optionIds: line.optionIds.where(ids.contains).toList(),
                note: line.note,
              );
            })
            .toList();
        lines = mergeCartLines(lines);
      }
      if (event is AddLine && error == null) {
        final combined = [...promos];
        for (final promo in event.promos) {
          if (!combined.any((p) => p['code'] == promo['code'])) {
            combined.add(promo);
          }
        }
        promos = combined;
      }
      if (catalog != null) _catalog = catalog;
      if (event is ReviewCatalog) _catalog = event.catalog;
      final mode = event is SetServiceMode ? event.mode : state.serviceMode;
      final currentCatalog = _catalog;
      if (currentCatalog != null) {
        promos = automaticCartPromos(
          lines
              .map(
                (l) => (
                  productId: l.product.id,
                  base: l.unitPrice * l.quantity,
                  discount: l.discount,
                ),
              )
              .toList(),
          promos,
          currentCatalog.settings.pricesEnabled &&
                  currentCatalog.settings.promoCodesEnabled == true
              ? (currentCatalog.promotions ?? [])
                    .map((p) => p.toJson())
                    .toList()
              : [],
          currentCatalog.settings.orderMethodsEnabled ? mode : null,
        );
      }
      if (lines.isEmpty) {
        promos = [];
        discount = null;
      }
      if (event is SyncPromotions &&
          jsonEncode(promos) == jsonEncode(state.selectedPromos)) {
        return;
      }
      final next = CartState(
        discount: discount,
        promo: promos.firstOrNull,
        promoSelections: promos,
        serviceMode: event is SetServiceMode ? event.mode : state.serviceMode,
        lines: List.unmodifiable(lines),
        note: note,
        key: _uuid.v4(),
        error:
            error ??
            (lines.any((line) => line.quantity > 20)
                ? quantityLimitMessage
                : null),
      );
      await _persist(next);
      emit(next);
    }, transformer: sequential());
  }
  static CartState _restore(DraftStorage storage) {
    try {
      final raw = storage.load();
      if (raw != null) {
        return CartState(
          lines: List.unmodifiable(
            mergeCartLines(
              (raw['lines'] as List).map((l) => CartLine.fromJson(l)),
            ),
          ),
          note: raw['note'] ?? '',
          promoSelections: raw['promos'] == null
              ? null
              : (raw['promos'] as List)
                    .map((p) => Map<String, dynamic>.from(p))
                    .toList(),
          promo: raw['promo'] == null
              ? null
              : Map<String, dynamic>.from(raw['promo']),
          discount: raw['discount'] == null
              ? null
              : Map<String, dynamic>.from(raw['discount']),
          key: raw['key'],
          pending: raw['pending'],
          serviceMode: raw['serviceMode'] == 'takeaway'
              ? 'takeaway'
              : 'dine-in',
        );
      }
    } catch (_) {
      /* A corrupt draft must not prevent sign-in. */
    }
    return CartState(key: _uuid.v4());
  }

  Future<void> _persist(CartState value) => storage.save({
    if (value.discount != null) 'discount': value.discount,
    if (value.promo != null) 'promo': value.promo,
    'promos': value.selectedPromos,
    'serviceMode': value.serviceMode,
    'lines': value.lines.map((l) => l.toJson()).toList(),
    'note': value.note,
    'key': value.key,
    'pending': value.pending,
  });
  Future<void> _submit(
    Emitter<CartState> emit,
    bool closedOrderingConfirmed,
    bool productHoursConfirmed,
    bool includeServiceMode,
    bool includeDiscounts,
    bool includePromos,
  ) async {
    if (state.busy || state.lines.isEmpty) return;
    final before = state;
    final violations = cartQuantityViolations(
      before.lines,
      methodsEnabled: includeServiceMode,
      mode: before.serviceMode,
    );
    if (before.pending == null && violations.isNotEmpty) {
      final v = violations.first;
      emit(
        CartState(
          lines: before.lines,
          note: before.note,
          key: before.key,
          serviceMode: before.serviceMode,
          discount: before.discount,
          promo: before.promo,
          promoSelections: before.selectedPromos,
          error:
              '${v.product.name}: maximum ${v.limit} per order across all configurations.',
          errorCode: 'PRODUCT_QUANTITY_LIMIT',
        ),
      );
      return;
    }
    if (before.pending == null &&
        before.lines.any((line) => line.quantity > 20)) {
      emit(
        CartState(
          lines: before.lines,
          note: before.note,
          key: before.key,
          error: quantityLimitMessage,
          serviceMode: before.serviceMode,
          discount: before.discount,
          promo: before.promo,
          promoSelections: before.selectedPromos,
        ),
      );
      return;
    }
    final body =
        before.pending ??
        {
          ...before.checkout,
          if (includeServiceMode) 'serviceMode': before.serviceMode,
          if (closedOrderingConfirmed) 'closedOrderingConfirmed': true,
          if (productHoursConfirmed) 'productHoursConfirmed': true,
        };
    if (before.pending == null && !includePromos) {
      body.remove('promoCode');
      body.remove('promoCodes');
    }
    if (before.pending == null && !includeDiscounts) {
      body.remove('discount');
      for (final line in body['items'] as List) {
        (line as Map).remove('discount');
      }
    }
    final sending = CartState(
      discount: before.discount,
      promo: before.promo,
      promoSelections: before.selectedPromos,
      lines: before.lines,
      note: before.note,
      key: before.key,
      pending: body,
      serviceMode: before.serviceMode,
      busy: true,
    );
    try {
      await _persist(sending);
      emit(sending);
      final result = await orders.submit(body, before.key);
      final completed = CartState(
        key: _uuid.v4(),
        receiptId: result.id,
        orderNumber: result.number,
        pickupCode: result.pickupCode,
      );
      await _persist(completed);
      emit(completed);
    } catch (error) {
      final definitive =
          error is ApiException && error.status >= 400 && error.status < 500;
      final failed = CartState(
        discount: before.discount,
        promo: before.promo,
        promoSelections: before.selectedPromos,
        lines: before.lines,
        note: before.note,
        key: before.key,
        pending: definitive ? null : body,
        serviceMode: before.serviceMode,
        error: error.toString(),
        errorCode: error is ApiException ? error.code : null,
      );
      await _persist(failed);
      emit(failed);
    }
  }
}
