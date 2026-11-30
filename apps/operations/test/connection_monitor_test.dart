import 'package:fake_async/fake_async.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:duckling_operations/core/connection_monitor.dart';

void main() {
  test(
    'a recovered startup retries data without ever showing a modal',
    () => fakeAsync((clock) {
      var retries = 0;
      final changes = <bool>[];
      final monitor = ConnectionMonitor(
        changed: changes.add,
        check: () {},
        recovered: () => retries++,
      );
      monitor.failure();
      clock.elapse(const Duration(seconds: 1));
      monitor.success();
      expect(changes, isEmpty);
      expect(retries, 1);
      monitor.close();
    }),
  );
  test(
    'a brief startup timeout never covers the loading screen',
    () => fakeAsync((clock) {
      final changes = <bool>[];
      final monitor = ConnectionMonitor(changed: changes.add, check: () {});
      monitor.failure();
      monitor.failure();
      clock.elapse(const Duration(seconds: 4));
      expect(monitor.unreachable, isFalse);
      monitor.success();
      clock.elapse(const Duration(seconds: 3));
      expect(changes, isEmpty);
      monitor.close();
    }),
  );
  test(
    'confirmed loss blocks actions and a successful response restores them immediately',
    () => fakeAsync((clock) {
      final changes = <bool>[];
      final monitor = ConnectionMonitor(changed: changes.add, check: () {});
      monitor.success();
      monitor.failure();
      monitor.failure();
      clock.elapse(const Duration(seconds: 1));
      expect(changes, isEmpty);
      clock.elapse(const Duration(seconds: 1));
      expect(changes, [true]);
      monitor.success();
      expect(changes, [true, false]);
      monitor.close();
    }),
  );
}
