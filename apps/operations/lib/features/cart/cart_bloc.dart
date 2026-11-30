import 'dart:convert';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:bloc_concurrency/bloc_concurrency.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:uuid/uuid.dart';
import '../../core/api.dart';
import '../../core/order_repository.dart';
import '../../core/models.dart';

class CartLine {
  final String id;
  final Product product;
  final int quantity;
  final List<String> optionIds;
  final String note;
  const CartLine({
    required this.id,
    required this.product,
    required this.quantity,
    required this.optionIds,
    required this.note,
  });
  int get unitPrice =>
      product.price +
      product.groups
          .expand((g) => g.options)
          .where((o) => optionIds.contains(o.id))
          .fold(0, (sum, o) => sum + o.price);
  CartLine withQuantity(int value) => CartLine(
    id: id,
    product: product,
    quantity: value,
    optionIds: optionIds,
    note: note,
  );
  Map<String, dynamic> toJson() => {
    'id': id,
    'product': product.toJson(),
    'quantity': quantity,
    'optionIds': optionIds,
    'note': note,
  };
  factory CartLine.fromJson(Map<String, dynamic> json) => CartLine(
    id: json['id'],
    product: Product.fromJson(json['product']),
    quantity: json['quantity'],
    optionIds: List<String>.from(json['optionIds']),
    note: json['note'],
  );
}

class CartState {
  final List<CartLine> lines;
  final String note, key;
  final Map<String, dynamic>? pending;
  final bool busy;
  final String? error, receiptId;
  final int? orderNumber;
  const CartState({
    this.lines = const [],
    this.note = '',
    required this.key,
    this.pending,
    this.busy = false,
    this.error,
    this.receiptId,
    this.orderNumber,
  });
  bool get locked => busy || pending != null;
  int get total => lines.fold(0, (sum, l) => sum + l.unitPrice * l.quantity);
  int get count => lines.fold(0, (sum, l) => sum + l.quantity);
  Map<String, dynamic> get checkout => {
    'items': lines
        .map(
          (l) => {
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
  final CartLine line;
  AddLine(this.line);
}

class SetQuantity extends CartEvent {
  final String id;
  final int quantity;
  SetQuantity(this.id, this.quantity);
}

class SetNote extends CartEvent {
  final String note;
  SetNote(this.note);
}

class SubmitCart extends CartEvent {}

class ReviewCatalog extends CartEvent {
  final Catalog catalog;
  ReviewCatalog(this.catalog);
}

class DismissReceipt extends CartEvent {}

class CartBloc extends Bloc<CartEvent, CartState> {
  final OrderSubmissionRepository orders;
  final DraftStorage storage;
  static const _uuid = Uuid();
  CartBloc(this.orders, this.storage) : super(_restore(storage)) {
    on<CartEvent>((event, emit) async {
      if (event is SubmitCart) {
        await _submit(emit);
        return;
      }
      if (state.locked) return;
      if (event is DismissReceipt) {
        emit(CartState(lines: state.lines, note: state.note, key: state.key));
        return;
      }
      var lines = state.lines;
      var note = state.note;
      if (event is AddLine) lines = [...lines, event.line];
      if (event is SetQuantity) {
        lines = lines
            .where((l) => l.id != event.id || event.quantity > 0)
            .map(
              (l) => l.id == event.id
                  ? l.withQuantity(event.quantity.clamp(1, 20))
                  : l,
            )
            .toList();
      }
      if (event is SetNote) note = event.note;
      if (event is ReviewCatalog) {
        lines = lines.map((line) {
          final matches = event.catalog.products.where(
            (p) => p.id == line.product.id,
          );
          if (matches.isEmpty) return line;
          final product = matches.first;
          final ids = product.groups
              .expand((g) => g.options)
              .map((o) => o.id)
              .toSet();
          return CartLine(
            id: line.id,
            product: product,
            quantity: line.quantity,
            optionIds: line.optionIds.where(ids.contains).toList(),
            note: line.note,
          );
        }).toList();
      }
      final next = CartState(
        lines: List.unmodifiable(lines),
        note: note,
        key: _uuid.v4(),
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
            (raw['lines'] as List).map((l) => CartLine.fromJson(l)),
          ),
          note: raw['note'] ?? '',
          key: raw['key'],
          pending: raw['pending'],
        );
      }
    } catch (_) {
      /* A corrupt draft must not prevent sign-in. */
    }
    return CartState(key: _uuid.v4());
  }

  Future<void> _persist(CartState value) => storage.save({
    'lines': value.lines.map((l) => l.toJson()).toList(),
    'note': value.note,
    'key': value.key,
    'pending': value.pending,
  });
  Future<void> _submit(Emitter<CartState> emit) async {
    if (state.busy || state.lines.isEmpty) return;
    final before = state;
    final body = before.pending ?? before.checkout;
    final sending = CartState(
      lines: before.lines,
      note: before.note,
      key: before.key,
      pending: body,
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
      );
      await _persist(completed);
      emit(completed);
    } catch (error) {
      final definitive =
          error is ApiException && error.status >= 400 && error.status < 500;
      final failed = CartState(
        lines: before.lines,
        note: before.note,
        key: before.key,
        pending: definitive ? null : body,
        error: error.toString(),
      );
      await _persist(failed);
      emit(failed);
    }
  }
}
