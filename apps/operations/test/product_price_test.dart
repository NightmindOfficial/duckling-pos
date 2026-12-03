import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:duckling_operations/core/l10n.dart';

void main() {
  for (final language in ['de', 'en']) {
    testWidgets('labels free products in $language without changing totals', (
      tester,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          locale: Locale(language),
          supportedLocales: const [Locale('de'), Locale('en')],
          localizationsDelegates: GlobalMaterialLocalizations.delegates,
          home: Builder(
            builder: (context) => Column(
              children: [
                Text(formatProductPrice(context, 0, 'EUR')),
                Text(formatMoney(context, 0, 'EUR'), key: const Key('total')),
                Text(
                  formatProductPrice(context, 350, 'EUR'),
                  key: const Key('paid'),
                ),
              ],
            ),
          ),
        ),
      );
      expect(find.text(language == 'de' ? 'gratis' : 'free'), findsOneWidget);
      expect(
        tester.widget<Text>(find.byKey(const Key('total'))).data,
        contains(language == 'de' ? '0,00' : '0.00'),
      );
      expect(
        tester.widget<Text>(find.byKey(const Key('paid'))).data,
        contains(language == 'de' ? '3,50' : '3.50'),
      );
    });
  }
}
