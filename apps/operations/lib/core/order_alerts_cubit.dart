import 'dart:async';

import 'package:flutter_bloc/flutter_bloc.dart';

import 'models.dart';
import 'order_deadline.dart';
import 'repository.dart';

class OrderAlert {
  final Order order;
  final bool created, edited;
  final String? overrideAction;
  String get action =>
      overrideAction ??
      (created
          ? 'created'
          : edited
          ? 'edited'
          : order.status);
  const OrderAlert(
    this.order, {
    this.created = false,
    this.edited = false,
    this.overrideAction,
  });
}

class OrderAlertsState {
  final List<OrderAlert> alerts;
  final int sequence;
  const OrderAlertsState({this.alerts = const [], this.sequence = 0});
}

class OrderAlertsCubit extends Cubit<OrderAlertsState> {
  late final StreamSubscription<OperationsSnapshot> subscription;
  Map<String, Order> known;
  String? user;
  late final Timer timer;
  final Set<String> warned = {};
  final Map<String, DateTime> overdue = {};
  final DateTime Function() now;
  OrderAlertsCubit(
    OperationsRepository repository, {
    DateTime Function()? clock,
  }) : now = clock ?? DateTime.now,
       known = {
         for (final order in repository.current.recentOrders) order.id: order,
       },
       user = repository.current.session?.username,
       super(const OrderAlertsState()) {
    subscription = repository.snapshots.listen((snapshot) {
      final currentUser = snapshot.session?.username;
      if (currentUser != user) {
        user = currentUser;
        warned.clear();
        overdue.clear();
        known = {for (final order in snapshot.recentOrders) order.id: order};
        return;
      }
      final alerts = <OrderAlert>[];
      if (snapshot.error != null || snapshot.unreachable) return;
      for (final order in snapshot.recentOrders) {
        final previous = known[order.id];
        final edited =
            previous != null &&
            order.status == previous.status &&
            ['pending', 'accepted', 'preparing'].contains(order.status) &&
            order.updatedAt != previous.updatedAt;
        if ((previous == null &&
                ![
                  'completed',
                  'cancelled',
                  'rejected',
                ].contains(order.status)) ||
            edited ||
            (previous != null && previous.status != order.status)) {
          alerts.add(
            OrderAlert(order, created: previous == null, edited: edited),
          );
        }
      }
      known = {for (final order in snapshot.recentOrders) order.id: order};
      if (alerts.isNotEmpty) {
        emit(
          OrderAlertsState(
            alerts: List.unmodifiable(alerts),
            sequence: state.sequence + 1,
          ),
        );
      }
    });
    timer = Timer.periodic(
      const Duration(seconds: 1),
      (_) => checkTime(repository.current),
    );
  }
  void checkTime(OperationsSnapshot snapshot) {
    if (snapshot.session?.kind != 'staff' ||
        snapshot.unreachable ||
        snapshot.error != null) {
      return;
    }
    final alerts = <OrderAlert>[];
    final active = <String>{};
    for (final order in snapshot.orders) {
      final deadline = OrderDeadline.forOrder(
        order,
        now: now(),
        autoRejectAfterMinutes: snapshot.settings?.autoRejectAfterMinutes ?? 0,
      );
      if (deadline == null ||
          (deadline.acceptance && snapshot.session?.role == 'kitchen')) {
        continue;
      }
      final key = deadline.key(order.id);
      active.add(key);
      final remaining = deadline.remaining;
      if (deadline.acceptance) {
        final editing =
            order.editingUntil != null &&
            DateTime.parse(order.editingUntil!).isAfter(now());
        if (editing) continue;
        if (deadline.urgency == 2 && !overdue.containsKey(key)) {
          overdue[key] = now();
          warned.add(key);
          alerts.add(OrderAlert(order, overrideAction: 'acceptance-urgent'));
        } else if (deadline.urgency == 1 && warned.add(key)) {
          alerts.add(OrderAlert(order, overrideAction: 'acceptance-expiring'));
        }
        continue;
      }
      if (remaining <= 0) {
        if (overdue[key] == null ||
            now().difference(overdue[key]!).inSeconds >= 25) {
          overdue[key] = now();
          warned.add(key);
          alerts.add(OrderAlert(order, overrideAction: 'overdue'));
        }
      } else if (remaining <= deadline.warningSeconds && warned.add(key)) {
        alerts.add(OrderAlert(order, overrideAction: 'expiring'));
      }
    }
    warned.removeWhere((key) => !active.contains(key));
    overdue.removeWhere((key, _) => !active.contains(key));
    if (alerts.isNotEmpty) {
      emit(
        OrderAlertsState(
          alerts: List.unmodifiable(alerts),
          sequence: state.sequence + 1,
        ),
      );
    }
  }

  @override
  Future<void> close() async {
    timer.cancel();
    await subscription.cancel();
    return super.close();
  }
}
