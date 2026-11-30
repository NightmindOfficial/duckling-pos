import 'dart:async';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'models.dart';
import 'repository.dart';

class OrderAlert {
  final Order order;
  final bool created, edited;
  String get action => created
      ? 'created'
      : edited
      ? 'edited'
      : order.status;
  const OrderAlert(this.order, {this.created = false, this.edited = false});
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
  OrderAlertsCubit(OperationsRepository repository)
    : known = {
        for (final order in repository.current.recentOrders) order.id: order,
      },
      user = repository.current.session?.username,
      super(const OrderAlertsState()) {
    subscription = repository.snapshots.listen((snapshot) {
      final currentUser = snapshot.session?.username;
      if (currentUser != user) {
        user = currentUser;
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
            ['pending', 'accepted'].contains(order.status) &&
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
  }
  @override
  Future<void> close() async {
    await subscription.cancel();
    return super.close();
  }
}
