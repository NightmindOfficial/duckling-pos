import 'models.dart';

enum DeadlineKind { acceptance, preparation }

/// Shared clock/threshold rules for the ticket surface and notification BLoC.
class OrderDeadline {
  final DeadlineKind kind;
  final DateTime start, now;
  final int durationSeconds;
  const OrderDeadline(this.kind, this.start, this.durationSeconds, this.now);

  static OrderDeadline? forOrder(
    Order order, {
    required DateTime now,
    int autoRejectAfterMinutes = 0,
  }) {
    if (order.status == 'pending' && autoRejectAfterMinutes > 0) {
      return OrderDeadline(
        DeadlineKind.acceptance,
        DateTime.parse(order.createdAt),
        autoRejectAfterMinutes * 60,
        now,
      );
    }
    if (['accepted', 'preparing'].contains(order.status) &&
        order.preparationStartedAt != null &&
        (order.preparationSeconds ?? 0) > 0) {
      return OrderDeadline(
        DeadlineKind.preparation,
        DateTime.parse(order.preparationStartedAt!),
        order.preparationSeconds!,
        now,
      );
    }
    return null;
  }

  bool get acceptance => kind == DeadlineKind.acceptance;
  int get remaining =>
      (start
                  .add(Duration(seconds: durationSeconds))
                  .difference(now)
                  .inMilliseconds /
              1000)
          .ceil();
  int get warningSeconds => (durationSeconds * .2).clamp(5, 60).toInt();
  int get urgency => remaining <= (acceptance ? 5 : 0)
      ? 2
      : remaining <= warningSeconds
      ? 1
      : 0;
  String key(String id) =>
      '$id:${kind.name}:${start.toIso8601String()}:$durationSeconds';
}
