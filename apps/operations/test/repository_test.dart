import 'dart:convert';
import 'dart:io';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:duckling_operations/core/api.dart';
import 'package:duckling_operations/core/repository.dart';
import 'package:duckling_operations/core/order_alerts_cubit.dart';

Map<String, dynamic> order(
  String status, {
  int number = 1,
  int version = 1,
  String at = '2026-11-30T10:00:00Z',
}) => {
  'id': 'order-$number',
  'number': number,
  'version': version,
  'status': status,
  'source': 'guest',
  'items': [],
  'note': '',
  'total': 0,
  'pricesEnabled': false,
  'currency': 'EUR',
  'createdAt': '2026-11-30T10:00:00Z',
  'updatedAt': at,
  'history': [],
};

void main() {
  test('health probes stay under the configured API base', () async {
    final api = DucklingApi(
      base: Uri.parse('http://example.test/nested/api/v1/'),
      client: MockClient((request) async {
        expect(
          request.url.toString(),
          'http://example.test/nested/api/v1/health',
        );
        return http.Response('{"ok":true}', 200);
      }),
    );
    await api.health();
    api.close();
  });
  final settings = jsonDecode(
    File('test/fixtures/settings.json').readAsStringSync(),
  );
  test(
    'retains board data on transport failure and recovers without treating auth errors as offline',
    () async {
      var offline = false, unauthorized = false;
      final api = DucklingApi(
        base: Uri.parse('http://localhost/api/v1/'),
        client: MockClient((request) async {
          if (offline) throw const SocketException('server unavailable');
          if (request.url.path.endsWith('/bootstrap')) {
            return http.Response(
              jsonEncode({
                'revision': 0,
                'info': {
                  'settings': settings,
                  'ordering': {
                    'isOpen': true,
                    'autoAccept': false,
                    'inSchedule': false,
                    'activeOrderCount': 1,
                  },
                },
                if (!unauthorized)
                  'session': {
                    'kind': 'staff',
                    'username': 'owner',
                    'role': 'admin',
                  },
                if (!unauthorized)
                  'catalog': {
                    'settings': settings,
                    'products': [],
                    'categories': [],
                  },
                'orders': [order('preparing')],
              }),
              200,
              headers: const {
                'content-type': 'application/json; charset=utf-8',
              },
            );
          }
          if (request.url.path.endsWith('/info')) {
            return http.Response(
              jsonEncode({'settings': settings}),
              200,
              headers: const {
                'content-type': 'application/json; charset=utf-8',
              },
            );
          }
          if (request.url.path.endsWith('/session')) {
            return http.Response(
              jsonEncode(
                unauthorized
                    ? {'error': 'Sign in', 'code': 'UNAUTHORIZED'}
                    : {'kind': 'staff', 'username': 'owner', 'role': 'admin'},
              ),
              unauthorized ? 401 : 200,
            );
          }
          if (request.url.path.endsWith('/catalog')) {
            return http.Response(
              jsonEncode({
                'settings': settings,
                'products': [],
                'categories': [],
              }),
              200,
              headers: const {
                'content-type': 'application/json; charset=utf-8',
              },
            );
          }
          return http.Response(
            jsonEncode(
              request.url.path.endsWith('/orders') ? [order('preparing')] : [],
            ),
            200,
          );
        }),
      );
      final repository = OperationsRepository(api);
      await repository.refresh();
      expect(repository.current.error, isNull);
      expect(repository.current.orders.single.status, 'preparing');
      offline = true;
      await repository.refresh();
      expect(repository.current.unreachable, isFalse);
      await Future<void>.delayed(const Duration(milliseconds: 4200));
      expect(repository.current.unreachable, isTrue);
      expect(repository.current.orders.single.status, 'preparing');
      expect(repository.current.session?.username, 'owner');
      offline = false;
      await repository.refresh();
      expect(repository.current.unreachable, isFalse);
      expect(repository.current.error, isNull);
      unauthorized = true;
      await repository.refresh();
      expect(repository.current.unreachable, isFalse);
      expect(repository.current.session, isNull);
      await repository.close();
    },
  );

  test(
    'distinguishes created, edited, ready and cancelled alerts without replaying old terminal orders',
    () async {
      var rows = [order('pending')];
      var catalogReads = 0;
      final api = DucklingApi(
        base: Uri.parse('http://localhost/api/v1/'),
        client: MockClient((request) async {
          if (request.url.path.endsWith('/catalog') ||
              request.url.path.endsWith('/bootstrap')) {
            catalogReads++;
          }
          final dynamic data = switch (request.url.path) {
            '/api/v1/bootstrap' => {
              'revision': 0,
              'info': {
                'settings': settings,
                'ordering': {
                  'isOpen': true,
                  'autoAccept': false,
                  'inSchedule': false,
                  'activeOrderCount': rows.length,
                },
              },
              'session': {
                'kind': 'staff',
                'username': 'owner',
                'role': 'admin',
              },
              'catalog': {
                'settings': settings,
                'products': [],
                'categories': [],
              },
              'orders': rows,
            },
            '/api/v1/info' => {'settings': settings},
            '/api/v1/session' => {
              'kind': 'staff',
              'username': 'owner',
              'role': 'admin',
            },
            '/api/v1/catalog' => {
              'settings': settings,
              'products': [],
              'categories': [],
            },
            '/api/v1/orders' => rows,
            _ => [],
          };
          return http.Response(
            jsonEncode(data),
            200,
            headers: const {'content-type': 'application/json; charset=utf-8'},
          );
        }),
      );
      final repository = OperationsRepository(api);
      await repository.refresh();
      final alerts = OrderAlertsCubit(repository), events = <String>[];
      final subscription = alerts.stream.listen(
        (state) => events.addAll(state.alerts.map((a) => a.action)),
      );
      Future<void> refresh() async {
        await repository.refresh(ordersOnly: true);
        await Future<void>.delayed(Duration.zero);
      }

      rows = [
        order('pending'),
        order('pending', number: 2),
        order('cancelled', number: 90),
      ];
      await refresh();
      rows = [
        order('pending', version: 2, at: '2026-11-30T10:01:00Z'),
        order('pending', number: 2),
      ];
      await refresh();
      rows = [
        order('ready', version: 3),
        order('cancelled', number: 2, version: 2),
      ];
      await refresh();
      expect(events, ['created', 'edited', 'ready', 'cancelled']);
      expect(repository.current.orders.map((o) => o.status), ['ready']);
      await refresh();
      expect(events, hasLength(4));
      expect(catalogReads, 1);
      await subscription.cancel();
      await alerts.close();
      await repository.close();
    },
  );
}
