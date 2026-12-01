import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:duckling_operations/core/theme.dart';

double contrast(Color a, Color b) {
  final x = a.computeLuminance(), y = b.computeLuminance();
  return ((x > y ? x : y) + .05) / ((x > y ? y : x) + .05);
}

void main() {
  testWidgets('dark staff palettes keep text and tinted warnings readable', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: ducklingTheme(green, true),
        home: Builder(
          builder: (context) {
            final theme = Theme.of(context);
            expect(theme.brightness, Brightness.dark);
            expect(
              contrast(inkOf(context), surfaceOf(context)),
              greaterThan(7),
            );
            expect(
              contrast(mutedOf(context), surfaceOf(context)),
              greaterThan(4.5),
            );
            expect(
              contrast(theme.colorScheme.primary, theme.colorScheme.onPrimary),
              greaterThan(4.5),
            );
            for (final tint in [
              const Color(0xfffff1cf),
              const Color(0xffffe2de),
            ]) {
              expect(
                contrast(inkOf(context), softTint(context, tint)),
                greaterThan(4.5),
              );
            }
            return const SizedBox();
          },
        ),
      ),
    );
  });
}
