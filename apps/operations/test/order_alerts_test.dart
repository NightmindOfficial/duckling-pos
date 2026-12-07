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
  acceptanceAlertsTests();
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

void acceptanceAlertsTests() {
  for (final editing in [false, true]) {
    test(
      'acceptance warnings are one-shot and stop after acceptance (editing: $editing)',
      () => fakeAsync((clock) {
        final base = DateTime.parse('2026-12-02T10:00:00Z');
        final settings = SettingsDto.fromJson({
          ...jsonDecode(File('test/fixtures/settings.json').readAsStringSync())
              as Map<String, dynamic>,
          'autoRejectAfterMinutes': 1,
        });
        final session = Session.fromJson({
          'kind': 'staff',
          'role': 'barista',
          'username': 'barista',
        });
        Order ticket(String status, {bool editing = false}) => Order.fromJson({
          'id': 'pending',
          'number': 1,
          'status': status,
          'version': 1,
          'source': 'guest',
          'items': [],
          'note': '',
          'total': 0,
          'pricesEnabled': false,
          'currency': 'EUR',
          'createdAt': base.toIso8601String(),
          'updatedAt': base.toIso8601String(),
          'history': [],
          if (editing)
            'editingUntil': base
                .add(const Duration(seconds: 70))
                .toIso8601String(),
        });
        final repository = OperationsRepository(
          DucklingApi(
            base: Uri.parse('http://example.test/api/v1/'),
            client: MockClient((_) async => http.Response('{}', 200)),
          ),
        );
        void update(String status, {bool edit = false, SettingsDto? config}) {
          repository.current = OperationsSnapshot(
            session: session,
            settings: config ?? settings,
            orders: [ticket(status, editing: edit)],
            recentOrders: [ticket(status, editing: edit)],
          );
        }

        update('pending', edit: editing);
        final cubit = OrderAlertsCubit(
          repository,
          clock: clock.getClock(base).now,
        );
        final actions = <String>[];
        final subscription = cubit.stream.listen(
          (state) => actions.addAll(state.alerts.map((a) => a.action)),
        );
        clock.elapse(const Duration(seconds: 47));
        expect(actions, isEmpty);
        clock.elapse(const Duration(seconds: 1));
        expect(actions, editing ? isEmpty : ['acceptance-expiring']);
        clock.elapse(const Duration(seconds: 7));
        expect(
          actions,
          editing ? isEmpty : ['acceptance-expiring', 'acceptance-urgent'],
        );
        if (editing) {
          update('pending');
          clock.elapse(const Duration(seconds: 1));
          expect(actions, ['acceptance-urgent']);
        }
        final count = actions.length;
        clock.elapse(const Duration(seconds: 35));
        expect(actions.length, count);
        update('accepted');
        clock.elapse(const Duration(seconds: 30));
        expect(actions.length, count);
        update(
          'pending',
          config: SettingsDto.fromJson({
            ...settings.toJson(),
            'autoRejectAfterMinutes': 0,
          }),
        );
        clock.elapse(const Duration(seconds: 30));
        expect(actions.length, count);
        subscription.cancel();
        cubit.close();
        repository.close();
        clock.flushMicrotasks();
      }),
    );
  }
}
