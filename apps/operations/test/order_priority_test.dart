import 'package:flutter_test/flutter_test.dart';
import 'package:duckling_operations/core/models.dart';

Order ticket(String id, String created, {String? started, int? estimate}) =>
    Order.fromJson({
      'id': id,
      'number': 1,
      'status': 'preparing',
      'version': 1,
      'source': 'guest',
      'items': [],
      'note': '',
      'total': 0,
      'pricesEnabled': false,
      'currency': 'EUR',
      'createdAt': created,
      'updatedAt': created,
      'history': [],
      'preparationStartedAt': started,
      'preparationSeconds': estimate,
    });

void main() {
  test(
    'keeps normal tickets FIFO, including untimed tickets and differing estimates',
    () {
      final older = ticket(
        'older-long',
        '2026-11-30T11:40:00Z',
        started: '2026-11-30T12:00:00Z',
        estimate: 1200,
      );
      final later = ticket(
        'later-short',
        '2026-11-30T11:55:00Z',
        started: '2026-11-30T12:00:00Z',
        estimate: 600,
      );
      final untimed = ticket('untimed', '2026-11-30T11:50:00Z');
      final orders = [later, untimed, older]
        ..sort(
          (a, b) => comparePreparationUrgency(
            a,
            b,
            at: DateTime.parse('2026-11-30T12:00:00Z'),
          ),
        );
      expect(orders.map((order) => order.id), [
        'older-long',
        'untimed',
        'later-short',
      ]);
      orders.sort(
        (a, b) => comparePreparationUrgency(
          a,
          b,
          at: DateTime.parse('2026-11-30T12:09:10Z'),
        ),
      );
      expect(orders.map((order) => order.id), [
        'later-short',
        'older-long',
        'untimed',
      ]);
    },
  );
  test('prioritizes overdue and near-due tickets, then resumes FIFO', () {
    final orders =
        [
          ticket(
            'normal',
            '2026-11-30T11:50:00Z',
            started: '2026-11-30T12:00:00Z',
            estimate: 300,
          ),
          ticket(
            'near',
            '2026-11-30T11:59:00Z',
            started: '2026-11-30T11:59:00Z',
            estimate: 75,
          ),
          ticket(
            'overdue',
            '2026-11-30T11:55:00Z',
            started: '2026-11-30T11:55:00Z',
            estimate: 60,
          ),
          ticket('untimed-old', '2026-11-30T11:40:00Z'),
        ]..sort(
          (a, b) => comparePreparationUrgency(
            a,
            b,
            at: DateTime.parse('2026-11-30T12:00:00Z'),
          ),
        );
    expect(orders.map((order) => order.id), [
      'overdue',
      'near',
      'untimed-old',
      'normal',
    ]);
  });
}
