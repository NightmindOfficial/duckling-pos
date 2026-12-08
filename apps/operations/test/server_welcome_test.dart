import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:duckling_operations/core/app_brand.dart';
import 'package:duckling_operations/core/server_connection.dart';
import 'package:duckling_operations/core/server_welcome.dart';

void main() {
  test('release onboarding never prefills a development server', () {
    expect(initialServerAddress(null, development: false), '');
    expect(
      initialServerAddress('http://10.0.2.2:5173', development: false),
      '',
    );
    expect(
      initialServerAddress('https://pos.example.com', development: false),
      'https://pos.example.com/',
    );
    expect(
      initialServerAddress(null, development: true),
      'http://10.0.2.2:5173',
    );
  });
  for (final development in [true, false]) {
    testWidgets(
      'onboarding shows development guidance only in debug: $development',
      (tester) async {
        final address = TextEditingController();
        await tester.pumpWidget(
          MaterialApp(
            locale: const Locale('en'),
            supportedLocales: const [Locale('en')],
            localizationsDelegates: GlobalMaterialLocalizations.delegates,
            home: ServerWelcome(
              address: address,
              changing: false,
              busy: false,
              connect: () {},
              back: () {},
              development: development,
            ),
          ),
        );
        await tester.pumpAndSettle();
        expect(
          find.text('Development only'),
          development ? findsOneWidget : findsNothing,
        );
        expect(
          find.textContaining('npm run dev'),
          development ? findsOneWidget : findsNothing,
        );
        expect(
          tester.widget<Scaffold>(find.byType(Scaffold)).backgroundColor,
          brandBackground,
        );
        if (development) {
          expect(
            tester.widget<Text>(find.text('Development only')).style!.color,
            const Color(0xffa61b29),
          );
        }
        await tester.pumpWidget(const SizedBox.shrink());
        address.dispose();
      },
    );
  }
}
