import 'dart:convert';
import 'dart:io';
import 'package:fake_async/fake_async.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:duckling_operations/core/api.dart';
import 'package:duckling_operations/core/models.dart';
import 'package:duckling_operations/core/repository.dart';
import 'package:duckling_operations/core/order_alerts_cubit.dart';

void main() {
  test(
    'warns once before the estimate, repeats overdue alerts every 25 seconds and stops when ready',
    () => fakeAsync((clock) {
      final base = DateTime.parse('2026-11-30T12:00:00Z');
      final settings = SettingsDto.fromJson(
        jsonDecode(File('test/fixtures/settings.json').readAsStringSync()),
      );
      final session = Session.fromJson({
        'kind': 'staff',
        'role': 'admin',
        'username': 'owner',
      });
      Order ticket(String status) => Order.fromJson({
        'id': 'timed',
        'number': 1,
        'pickupCode': 'Berlin',
        'orderNumber': '20261130130000-Berlin',
        'status': status,
        'version': 1,
        'source': 'pos',
        'items': [],
        'note': '',
        'total': 0,
        'pricesEnabled': false,
        'currency': 'EUR',
        'createdAt': base.toIso8601String(),
        'updatedAt': base.toIso8601String(),
        'history': [],
        'preparationSeconds': 20,
        'preparationStartedAt': base.toIso8601String(),
      });
      final repository = OperationsRepository(
        DucklingApi(
          base: Uri.parse('http://example.test/api/v1/'),
          client: MockClient((_) async => http.Response('{}', 200)),
        ),
      );
      repository.current = OperationsSnapshot(
        session: session,
        settings: settings,
        orders: [ticket('preparing')],
        recentOrders: [ticket('preparing')],
      );
      final alerts = OrderAlertsCubit(
            repository,
            clock: clock.getClock(base).now,
          ),
          actions = <String>[];
      final subscription = alerts.stream.listen(
        (state) => actions.addAll(state.alerts.map((alert) => alert.action)),
      );
      clock.elapse(const Duration(seconds: 15));
      expect(actions, ['expiring']);
      clock.elapse(const Duration(seconds: 5));
      expect(actions, ['expiring', 'overdue']);
      clock.elapse(const Duration(seconds: 24));
      expect(actions.length, 2);
      clock.elapse(const Duration(seconds: 1));
      expect(actions, ['expiring', 'overdue', 'overdue']);
      repository.current = OperationsSnapshot(
        session: session,
        settings: settings,
        orders: [ticket('ready')],
      );
      clock.elapse(const Duration(seconds: 40));
      expect(actions.length, 3);
      subscription.cancel();
      alerts.close();
      repository.close();
      clock.flushMicrotasks();
    }),
  );
}
