import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:duckling_operations/core/screen_awake_cubit.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  test(
    'persists device preference but releases the display on background/logout',
    () async {
      SharedPreferences.setMockInitialValues({});
      final preferences = await SharedPreferences.getInstance(),
          calls = <bool>[];
      final cubit = ScreenAwakeCubit(
        preferences,
        driver: (enabled) async {
          calls.add(enabled);
        },
      );
      await cubit.active(true);
      await cubit.setEnabled(true);
      await cubit.active(false);
      await cubit.active(true);
      expect(calls, [false, true, false, true]);
      expect(preferences.getBool('duckling.keepAwake'), true);
      await cubit.setEnabled(false);
      expect(calls.last, false);
      await cubit.close();
    },
  );
  test(
    'failed activation reports a useful error without claiming success',
    () async {
      SharedPreferences.setMockInitialValues({});
      final cubit = ScreenAwakeCubit(
        await SharedPreferences.getInstance(),
        driver: (enabled) async {
          if (enabled) throw StateError('unsupported');
        },
      );
      await cubit.active(true);
      await cubit.setEnabled(true);
      expect(cubit.state.enabled, false);
      expect(cubit.state.error, isNotNull);
      await cubit.close();
    },
  );
}
