import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:duckling_operations/main.dart' show LoginScreen;
import 'package:duckling_operations/core/api.dart';
import 'package:duckling_operations/core/models.dart';
import 'package:duckling_operations/core/repository.dart';
import 'package:duckling_operations/core/session_cubit.dart';
import 'package:duckling_operations/core/pin_fields.dart';

void main() {
  for (final size in [
    const Size(360, 640),
    const Size(393, 852),
    const Size(1280, 800),
    const Size(800, 1280),
    const Size(800, 400),
  ]) {
    testWidgets(
      'PIN keypad fits $size without scrolling or the system keyboard',
      (tester) async {
        tester.view.physicalSize = size;
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        final api = DucklingApi(
          base: Uri.parse('https://example.test/api/v1/'),
        );
        final repository = OperationsRepository(api)
          ..current = OperationsSnapshot(
            settings: SettingsDto.fromJson(
              jsonDecode(
                File('test/fixtures/settings.json').readAsStringSync(),
              ),
            ),
            connected: true,
          );
        final session = SessionCubit(repository);
        await tester.pumpWidget(
          BlocProvider.value(
            value: session,
            child: MaterialApp(
              locale: const Locale('en'),
              supportedLocales: const [Locale('en')],
              localizationsDelegates: GlobalMaterialLocalizations.delegates,
              home: LoginScreen(changeServer: () {}),
            ),
          ),
        );
        await tester.pumpAndSettle();
        await tester.tap(
          find.text(size.width < 600 ? 'PIN' : 'Quick PIN login'),
        );
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
        expect(find.byType(SingleChildScrollView), findsNothing);
        final pad = find.byKey(const ValueKey('login-pin-pad'));
        expect(tester.getBottomRight(pad).dy, lessThanOrEqualTo(size.height));
        final inputs = tester.widgetList<EditableText>(
          find.byType(EditableText),
        );
        expect(inputs.length, 6);
        expect(
          inputs.every((field) => field.keyboardType == TextInputType.none),
          isTrue,
        );
        for (final digit in ['1', '2', '3']) {
          await tester.tap(find.widgetWithText(OutlinedButton, digit));
          await tester.pump();
        }
        expect(tester.widget<PinFields>(find.byType(PinFields)).value, '123');
        await tester.pumpWidget(const SizedBox.shrink());
        await tester.runAsync(() async {
          await session.close();
          await repository.close();
        });
      },
    );
  }
}
