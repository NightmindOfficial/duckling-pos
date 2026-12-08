import 'dart:io';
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
  test('editing a cart line preserves its position, note and discount and merges matching configurations', () async {
    final api = DucklingApi(
      base: Uri.parse('https://example.test/api/v1/'),
      client: MockClient((_) async => http.Response('{}', 200)),
    );
    final bloc = CartBloc(RemoteOrderRepository(api), MemoryDraft());
    final original = CartLine(
      id: 'edit',
      product: product,
      quantity: 2,
      optionIds: ['oat'],
      note: 'Before',
      discount: {'type': 'percent', 'value': 1000, 'description': 'Staff'},
    );
    bloc.add(AddLine(original));
    await Future<void>.delayed(Duration.zero);
    bloc.add(
      AddLine(
        CartLine(
          id: 'edit',
          product: product,
          quantity: 3,
          optionIds: ['oat'],
          note: 'After',
          discount: original.discount,
        ),
        replacesId: 'edit',
      ),
    );
    await Future<void>.delayed(Duration.zero);
    expect(bloc.state.lines.length, 1);
    expect(bloc.state.lines.single.quantity, 3);
    expect(bloc.state.lines.single.note, 'After');
    expect(bloc.state.lines.single.discount, original.discount);
    bloc.add(
      AddLine(
        CartLine(
          id: 'second',
          product: product,
          quantity: 1,
          optionIds: ['oat'],
          note: 'Other',
        ),
      ),
    );
    await Future<void>.delayed(Duration.zero);
    bloc.add(
      AddLine(
        CartLine(
          id: 'edit',
          product: product,
          quantity: 2,
          optionIds: ['oat'],
          note: 'Other',
          discount: original.discount,
        ),
        replacesId: 'edit',
      ),
    );
    await Future<void>.delayed(Duration.zero);
    expect(bloc.state.lines.length, 1);
    expect(bloc.state.lines.single.quantity, 3);
    await bloc.close();
    api.close();
  });

  test('automatic codes follow amount and method changes and cannot be removed while eligible', () async {
    final settings =
        Map<String, dynamic>.from(
          jsonDecode(File('test/fixtures/settings.json').readAsStringSync()),
        )..addAll({
          'pricesEnabled': true,
          'promoCodesEnabled': true,
          'orderMethodsEnabled': true,
        });
    final catalog = Catalog.fromJson({
      'settings': settings,
      'products': [product.toJson()],
      'categories': [],
      'promotions': [
        {
          'id': 'auto',
          'code': 'AUTO',
          'description': '',
          'type': 'amount',
          'value': 100,
          'minimum': 800,
          'maximumDiscount': null,
          'productIds': [],
          'serviceModes': ['takeaway'],
          'automatic': true,
          'valid': true,
        },
      ],
    });
    final api = DucklingApi(
      base: Uri.parse('https://test.example/api/v1/'),
      client: MockClient((_) async => http.Response('{}', 200)),
    );
    final bloc = CartBloc(RemoteOrderRepository(api), MemoryDraft());
    Future<void> send(CartEvent event) async {
      bloc.add(event);
      await Future<void>.delayed(const Duration(milliseconds: 30));
    }

    await send(SyncPromotions(catalog));
    await send(AddLine(line(), catalog: catalog));
    await send(SetServiceMode('takeaway'));
    expect(bloc.state.selectedPromos, isEmpty);
    await send(AddLine(line(quantity: 1), catalog: catalog));
    expect(bloc.state.selectedPromos.single['code'], 'AUTO');
    await send(SetCartPromos([]));
    expect(bloc.state.selectedPromos.single['code'], 'AUTO');
    await send(SetServiceMode('dine-in'));
    expect(bloc.state.selectedPromos, isEmpty);
    await send(SetServiceMode('takeaway'));
    expect(bloc.state.selectedPromos, isNotEmpty);
    await send(SetQuantity('line', 2, catalog: catalog));
    expect(bloc.state.selectedPromos, isEmpty);
    await bloc.close();
    api.close();
  });

  test('removing the final position clears promo selections and their persisted state', () async {
    final storage = MemoryDraft();
    final api = DucklingApi(
      base: Uri.parse('https://test.example/api/v1/'),
      client: MockClient((_) async => http.Response('{}', 200)),
    );
    final bloc = CartBloc(RemoteOrderRepository(api), storage);
    bloc.add(
      AddLine(
        line(),
        promos: [
          {
            'id': 'promo',
            'code': 'FIRST',
            'type': 'amount',
            'value': 100,
            'minimum': 0,
            'productIds': [],
          },
        ],
      ),
    );
    await Future<void>.delayed(const Duration(milliseconds: 30));
    expect(bloc.state.selectedPromos, isNotEmpty);
    bloc.add(SetQuantity('line', 0));
    await Future<void>.delayed(const Duration(milliseconds: 30));
    expect(bloc.state.lines, isEmpty);
    expect(bloc.state.selectedPromos, isEmpty);
    final restored = CartBloc(RemoteOrderRepository(api), storage);
    expect(restored.state.selectedPromos, isEmpty);
    await bloc.close();
    await restored.close();
    api.close();
  });

  test('merges automatic product offers once, permits manual code removal and restores multiple codes', () async {
    final storage = MemoryDraft();
    final api = DucklingApi(
      base: Uri.parse('https://test.example/api/v1/'),
      client: MockClient((_) async => http.Response('{}', 200)),
    );
    var bloc = CartBloc(RemoteOrderRepository(api), storage);
    final first = <String, dynamic>{
      'code': 'FIRST',
      'type': 'amount',
      'value': 100,
      'minimum': 0,
      'maximumDiscount': null,
      'productIds': ['coffee'],
    };
    final second = {...first, 'code': 'SECOND', 'value': 50};
    bloc.add(AddLine(line(), promos: [first]));
    await bloc.stream.firstWhere((s) => s.selectedPromos.isNotEmpty);
    bloc.add(AddLine(line(id: 'second'), promos: [first, second]));
    await bloc.stream.firstWhere((s) => s.selectedPromos.length == 2);
    expect(bloc.state.checkout['promoCodes'], ['FIRST', 'SECOND']);
    expect(bloc.state.lines, hasLength(1));
    await bloc.close();
    bloc = CartBloc(RemoteOrderRepository(api), storage);
    expect(bloc.state.selectedPromos.map((p) => p['code']), [
      'FIRST',
      'SECOND',
    ]);
    bloc.add(SetCartPromos([second]));
    await bloc.stream.firstWhere((s) => s.selectedPromos.length == 1);
    expect(bloc.state.checkout['promoCodes'], ['SECOND']);
    await bloc.close();
    api.close();
  });
  test('preserves a promo through draft edits, restart and uncertain submission retries', () async {
    final storage = MemoryDraft(), bodies = <Map<String, dynamic>>[];
    final api = DucklingApi(
      base: Uri.parse('https://test.example/api/v1/'),
      client: MockClient((request) async {
        bodies.add(jsonDecode(request.body));
        if (bodies.length == 1) throw http.ClientException('offline');
        return http.Response(
          '{"order":{"id":"promo-order","number":1},"trackingToken":"token"}',
          201,
        );
      }),
    );
    var bloc = CartBloc(RemoteOrderRepository(api), storage);
    bloc.add(AddLine(line()));
    await bloc.stream.firstWhere((s) => s.lines.isNotEmpty);
    bloc.add(
      SetCartPromo({
        'code': 'COFFEE',
        'type': 'amount',
        'value': 100,
        'minimum': 0,
        'maximumDiscount': null,
        'productIds': [],
      }),
    );
    await bloc.stream.firstWhere((s) => s.promo != null);
    bloc.add(SetNote('Saved note'));
    await bloc.stream.firstWhere((s) => s.note == 'Saved note');
    await bloc.close();
    bloc = CartBloc(RemoteOrderRepository(api), storage);
    expect(bloc.state.promo?['code'], 'COFFEE');
    bloc.add(SubmitCart(includePromos: true));
    await bloc.stream.firstWhere((s) => s.pending != null && !s.busy);
    bloc.add(SubmitCart(includePromos: false));
    await bloc.stream.firstWhere((s) => s.receiptId != null);
    expect(bodies[0]['promoCode'], 'COFFEE');
    expect(bodies[1], bodies[0]);
    expect(storage.value?['promo'], isNull);
    await bloc.close();
    api.close();
  });
  test('counts every configuration, enforces method limits and permits reducing an invalid basket', () async {
    var requests = 0;
    final api = DucklingApi(
      base: Uri.parse('http://localhost/api/v1/'),
      client: MockClient((_) async {
        requests++;
        return http.Response(
          '{"order":{"id":"limited-order","number":3},"trackingToken":"token"}',
          201,
        );
      }),
    );
    final limited = Product.fromJson({
      ...product.toJson(),
      'quantityLimits': {
        'maximum': 3,
        'perServiceMode': true,
        'dineIn': 2,
        'takeaway': 4,
      },
    });
    final settings = jsonDecode(
      File('test/fixtures/settings.json').readAsStringSync(),
    ) as Map<String, dynamic>;
    final catalog = Catalog.fromJson({
      'categories': [],
      'products': [limited.toJson()],
      'settings': {...settings, 'orderMethodsEnabled': true},
    });
    final bloc = CartBloc(RemoteOrderRepository(api), MemoryDraft());
    Future<CartState> dispatch(CartEvent event) {
      final next = bloc.stream.first;
      bloc.add(event);
      return next;
    }

    CartLine variant(String id, int quantity) => CartLine(
      id: id,
      product: limited,
      quantity: quantity,
      optionIds: const ['oat'],
      note: id,
    );
    await dispatch(AddLine(variant('first', 2), catalog: catalog));
    await dispatch(AddLine(variant('second', 1), catalog: catalog));
    expect(bloc.state.count, 2);
    expect(bloc.state.error, contains('maximum 2'));
    await dispatch(SetServiceMode('takeaway'));
    await dispatch(AddLine(variant('second', 2), catalog: catalog));
    expect(bloc.state.count, 4);
    expect(bloc.state.lines, hasLength(2));
    await dispatch(SetServiceMode('dine-in'));
    await dispatch(SubmitCart(includeServiceMode: true));
    expect(requests, 0);
    expect(bloc.state.errorCode, 'PRODUCT_QUANTITY_LIMIT');
    await dispatch(SetQuantity('first', 1, catalog: catalog));
    expect(bloc.state.count, 3);
    await dispatch(SetQuantity('second', 1, catalog: catalog));
    expect(
      cartQuantityViolations(
        bloc.state.lines,
        methodsEnabled: true,
        mode: 'dine-in',
      ),
      isEmpty,
    );
    final completed = bloc.stream.firstWhere((s) => s.receiptId != null);
    bloc.add(SubmitCart(includeServiceMode: true));
    await completed;
    expect(requests, 1);
    await bloc.close();
    api.close();
  });
  test('keeps unconfigured and disabled method limits unlimited and restores the general limit without the package', () {
    final limited = Product.fromJson({
      ...product.toJson(),
      'quantityLimits': {
        'maximum': 3,
        'perServiceMode': true,
        'dineIn': 2,
        'takeaway': null,
      },
    });
    expect(limited.quantityLimit(methodsEnabled: false, mode: 'takeaway'), 3);
    expect(limited.quantityLimit(methodsEnabled: true, mode: 'dine-in'), 2);
    expect(
      limited.quantityLimit(methodsEnabled: true, mode: 'takeaway'),
      isNull,
    );
    expect(limited.quantityLimit(methodsEnabled: true), isNull);
    expect(product.quantityLimit(methodsEnabled: true), isNull);
  });
  test('explicit catalog review removes unavailable items/options and preserves retained notes, quantities and discounts', () async {
    final api = DucklingApi(
      base: Uri.parse('http://localhost/api/v1/'),
      client: MockClient((_) async => http.Response('{}', 200)),
    );
    final storage = MemoryDraft();
    final bloc = CartBloc(RemoteOrderRepository(api), storage);
    bloc.add(AddLine(line()));
    await bloc.stream.firstWhere((s) => s.lines.isNotEmpty);
    final removed = Product.fromJson({
      ...product.toJson(),
      'id': 'unavailable',
    });
    bloc.add(
      AddLine(
        CartLine(
          id: 'removed',
          product: removed,
          quantity: 1,
          optionIds: const [],
          note: '',
        ),
      ),
    );
    await bloc.stream.firstWhere((s) => s.lines.length == 2);
    bloc.add(SetNote('Keep this note'));
    await bloc.stream.firstWhere((s) => s.note.isNotEmpty);
    bloc.add(
      SetCartDiscount({
        'type': 'percent',
        'value': 500,
        'description': 'Regular guest',
      }),
    );
    await bloc.stream.firstWhere((s) => s.discount != null);
    final key = bloc.state.key;
    final catalog = Catalog.fromJson({
      'products': [
        {
          ...product.toJson(),
          'version': 2,
          'groups': [
            {
              'id': 'milk',
              'name': 'Milk',
              'min': 1,
              'max': 1,
              'options': [
                {'id': 'oat', 'name': 'Oat', 'price': 50, 'available': false},
              ],
            },
          ],
        },
        {...removed.toJson(), 'available': false},
      ],
      'categories': [],
      'settings': jsonDecode(
        File('test/fixtures/settings.json').readAsStringSync(),
      ),
    });
    bloc.add(ReviewCatalog(catalog));
    await bloc.stream.firstWhere((s) => s.key != key);
    expect(bloc.state.lines, hasLength(1));
    expect(bloc.state.lines.single.product.version, 2);
    expect(bloc.state.lines.single.optionIds, isEmpty);
    expect(bloc.state.lines.single.quantity, 2);
    expect(bloc.state.lines.single.note, 'Warm');
    expect(bloc.state.note, 'Keep this note');
    expect(bloc.state.discount?['description'], 'Regular guest');
    expect(storage.value?['key'], bloc.state.key);
    await bloc.close();
    api.close();
  });

  test('persists position and order discounts and keeps an ambiguous discounted submission unchanged', () async {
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
      SetCartDiscount({'type': 'amount', 'value': 50, 'description': 'Order'}),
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
  });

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
