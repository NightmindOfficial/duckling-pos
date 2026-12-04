import 'package:flutter_test/flutter_test.dart';
import 'package:duckling_operations/core/models.dart';
import 'package:duckling_operations/core/order_deadline.dart';

final base = DateTime.parse('2026-12-02T10:00:00Z');
Order ticket(String status, {bool preparing = false}) => Order.fromJson({
  'id': 'deadline',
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
  if (preparing) 'preparationStartedAt': base.toIso8601String(),
  if (preparing) 'preparationSeconds': 60,
});

void main() {
  test(
    'pending tickets count down only with an enabled acceptance deadline and warn before expiry',
    () {
      final order = ticket('pending');
      expect(OrderDeadline.forOrder(order, now: base), isNull);
      OrderDeadline at(int seconds) => OrderDeadline.forOrder(
        order,
        now: base.add(Duration(seconds: seconds)),
        autoRejectAfterMinutes: 1,
      )!;
      expect(at(0).remaining, 60);
      expect(at(47).urgency, 0);
      expect(at(48).urgency, 1);
      expect(at(55).urgency, 2);
      expect(at(61).remaining, -1);
      expect(at(61).urgency, 2);
      expect(at(0).acceptance, true);
      expect(
        OrderDeadline.forOrder(
          ticket('rejected'),
          now: base,
          autoRejectAfterMinutes: 1,
        ),
        isNull,
      );
    },
  );
  test('preparation timing remains independent of the pending deadline', () {
    expect(
      OrderDeadline.forOrder(
        ticket('accepted'),
        now: base,
        autoRejectAfterMinutes: 1,
      ),
      isNull,
    );
    final order = ticket('preparing', preparing: true);
    final near = OrderDeadline.forOrder(
      order,
      now: base.add(const Duration(seconds: 55)),
      autoRejectAfterMinutes: 10,
    )!;
    expect(near.acceptance, false);
    expect(near.remaining, 5);
    expect(near.urgency, 1);
    expect(
      OrderDeadline.forOrder(
        order,
        now: base.add(const Duration(seconds: 60)),
      )!.urgency,
      2,
    );
  });
}
