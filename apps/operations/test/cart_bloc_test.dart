import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:bloc_test/bloc_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:duckling_operations/core/api.dart';
import 'package:duckling_operations/core/order_repository.dart';
import 'package:duckling_operations/core/models.dart';
import 'package:duckling_operations/features/cart/cart_bloc.dart';

class MemoryDraft implements DraftStorage {
  Map<String, dynamic>? value;
  @override
  Map<String, dynamic>? load() => value;
  @override
  Future<void> save(Map<String, dynamic> next) async {
    value = jsonDecode(jsonEncode(next));
  }
}

final product = Product.fromJson({
  'id': 'coffee',
  'version': 1,
  'name': 'Latte',
  'description': '',
  'categoryId': 'coffee',
  'price': 300,
  'available': true,
  'archived': false,
  'image': '',
  'color': '#ffffff',
  'sort': 0,
  'groups': [
    {
      'id': 'milk',
      'name': 'Milk',
      'min': 1,
      'max': 1,
      'options': [
        {'id': 'oat', 'name': 'Oat', 'price': 50},
      ],
    },
  ],
});
CartLine line({
  String id = 'line',
  int quantity = 2,
  List<String> options = const ['oat'],
  String note = 'Warm',
}) => CartLine(
  id: id,
  product: product,
  quantity: quantity,
  optionIds: options,
  note: note,
);
void main() {
  test(
    'persists position and order discounts and keeps an ambiguous discounted submission unchanged',
    () async {
      final storage = MemoryDraft();
      final bodies = <Map<String, dynamic>>[];
      final api = DucklingApi(
        base: Uri.parse('http://localhost/api/v1/'),
        client: MockClient((request) async {
          bodies.add(jsonDecode(request.body));
          if (bodies.length == 1) {
            return http.Response('{"error":"Unavailable"}', 503);
          }
          return http.Response(
            '{"order":{"id":"discounted","number":8},"trackingToken":"token"}',
            201,
          );
        }),
      );
      var bloc = CartBloc(RemoteOrderRepository(api), storage);
      bloc.add(AddLine(line()));
      await bloc.stream.firstWhere((s) => s.lines.isNotEmpty);
      bloc.add(
        SetCartDiscount({
          'type': 'percent',
          'value': 1000,
          'description': 'Position',
        }, lineId: 'line'),
      );
      await bloc.stream.firstWhere((s) => s.lines.first.discount != null);
      bloc.add(
        SetCartDiscount({
          'type': 'amount',
          'value': 50,
          'description': 'Order',
        }),
      );
      await bloc.stream.firstWhere((s) => s.discount != null);
      expect(bloc.state.totalWith(takeawayPercent: 1000), 517);
      await bloc.close();
      bloc = CartBloc(RemoteOrderRepository(api), storage);
      expect(bloc.state.lines.first.discount!['description'], 'Position');
      expect(bloc.state.discount!['value'], 50);
      bloc.add(SubmitCart(includeDiscounts: true));
      await bloc.stream.firstWhere((s) => s.pending != null && !s.busy);
      bloc.add(SubmitCart(includeDiscounts: false));
      await bloc.stream.firstWhere((s) => s.receiptId != null);
      expect(bodies[1], bodies[0]);
      expect(bodies[0]['discount']['value'], 50);
      expect(bodies[0]['items'][0]['discount']['value'], 1000);
      await bloc.close();
      api.close();
    },
  );

  test(
    'merges matching configurations and preserves different options or notes',
    () {
      final lines = mergeCartLines([
        line(options: ['oat', 'syrup']),
        line(
          id: 'second',
          quantity: 3,
          options: ['syrup', 'oat'],
          note: ' Warm ',
        ),
        line(id: 'third', note: 'Cold'),
        line(id: 'fourth', options: []),
      ]);
      expect(lines.length, 3);
      expect(lines.first.id, 'line');
      expect(lines.first.quantity, 5);
    },
  );
  test(
    'restores duplicate positions while preserving an ambiguous checkout body',
    () async {
      final storage = MemoryDraft();
      final originals = [line(), line(id: 'second')];
      final pending = CartState(lines: originals, key: 'original-key').checkout;
      storage.value = {
        'lines': originals.map((l) => l.toJson()).toList(),
        'key': 'original-key',
        'pending': pending,
      };
      final api = DucklingApi(
        base: Uri.parse('http://localhost/api/v1/'),
        client: MockClient((_) async => http.Response('{}', 200)),
      );
      final bloc = CartBloc(RemoteOrderRepository(api), storage);
      expect(bloc.state.lines.single.quantity, 4);
      expect(bloc.state.key, 'original-key');
      expect(bloc.state.pending, pending);
      await bloc.close();
      api.close();
    },
  );
  blocTest<CartBloc, CartState>(
    'adds to the existing quantity and reports the limit without dropping items',
    build: () => CartBloc(
      RemoteOrderRepository(
        DucklingApi(
          base: Uri.parse('http://localhost/api/v1/'),
          client: MockClient((_) async => http.Response('{}', 200)),
        ),
      ),
      MemoryDraft(),
    ),
    act: (bloc) async {
      bloc.add(AddLine(line(quantity: 10)));
      bloc.add(AddLine(line(id: 'second', quantity: 10)));
      bloc.add(AddLine(line(id: 'third', quantity: 1)));
    },
    verify: (bloc) {
      expect(bloc.state.lines.single.quantity, 20);
      expect(bloc.state.error, CartBloc.quantityLimitMessage);
    },
  );
  test('keeps the draft and checkout key across reloads', () async {
    final storage = MemoryDraft();
    final api = DucklingApi(
      base: Uri.parse('http://localhost/api/v1/'),
      client: MockClient((_) async => http.Response('{}', 200)),
    );
    final bloc = CartBloc(RemoteOrderRepository(api), storage)
      ..add(AddLine(line()));
    await Future<void>.delayed(const Duration(milliseconds: 30));
    final key = bloc.state.key;
    expect(bloc.state.total, 700);
    await bloc.close();
    final restored = CartBloc(RemoteOrderRepository(api), storage);
    expect(restored.state.key, key);
    expect(restored.state.lines.single.note, 'Warm');
    expect(restored.state.checkout['items'][0]['version'], 1);
    await restored.close();
    api.close();
  });
  test(
    'retries an ambiguous response with the original key and body',
    () async {
      final keys = <String>[], bodies = <String>[];
      var count = 0;
      final api = DucklingApi(
        base: Uri.parse('http://localhost/api/v1/'),
        client: MockClient((request) async {
          keys.add(request.headers['Idempotency-Key']!);
          bodies.add(request.body);
          if (count++ == 0) throw http.ClientException('Connection lost');
          return http.Response(
            jsonEncode({
              'order': {'id': 'order', 'number': 7},
              'trackingToken': 'token',
            }),
            201,
          );
        }),
      );
      final storage = MemoryDraft();
      final bloc = CartBloc(RemoteOrderRepository(api), storage)
        ..add(AddLine(line()));
      await Future<void>.delayed(const Duration(milliseconds: 30));
      bloc.add(
        SubmitCart(closedOrderingConfirmed: true, productHoursConfirmed: true),
      );
      await Future<void>.delayed(const Duration(milliseconds: 30));
      expect(bloc.state.locked, true);
      expect(storage.value!['pending'], isNotNull);
      bloc.add(SetQuantity('line', 9));
      await Future<void>.delayed(const Duration(milliseconds: 30));
      expect(bloc.state.lines.single.quantity, 2);
      bloc.add(SubmitCart());
      await Future<void>.delayed(const Duration(milliseconds: 30));
      expect(keys.length, 2);
      expect(keys[0], keys[1]);
      expect(bodies[0], bodies[1]);
      expect(jsonDecode(bodies[1])['closedOrderingConfirmed'], true);
      expect(jsonDecode(bodies[1])['productHoursConfirmed'], true);
      expect(bloc.state.lines, isEmpty);
      expect(bloc.state.orderNumber, 7);
      await bloc.close();
      api.close();
    },
  );
  blocTest<CartBloc, CartState>(
    'unlocks a rejected cart for correction',
    build: () => CartBloc(
      RemoteOrderRepository(
        DucklingApi(
          base: Uri.parse('http://localhost/api/v1/'),
          client: MockClient(
            (_) async => http.Response(
              '{"error":"Menu changed","code":"CATALOG_CHANGED"}',
              409,
            ),
          ),
        ),
      ),
      MemoryDraft(),
    ),
    act: (bloc) async {
      bloc.add(AddLine(line()));
      await Future<void>.delayed(const Duration(milliseconds: 30));
      bloc.add(SubmitCart());
    },
    verify: (bloc) {
      expect(bloc.state.locked, false);
      expect(bloc.state.lines.single.quantity, 2);
      expect(bloc.state.error, 'Menu changed');
    },
  );
}
