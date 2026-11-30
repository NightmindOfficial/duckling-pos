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
CartLine line() => CartLine(
  id: 'line',
  product: product,
  quantity: 2,
  optionIds: const ['oat'],
  note: 'Warm',
);
void main() {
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
      bloc.add(SubmitCart());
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
