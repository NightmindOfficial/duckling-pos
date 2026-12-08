import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:duckling_operations/core/theme.dart';

double contrast(Color a, Color b) {
  final x = a.computeLuminance(), y = b.computeLuminance();
  return ((x > y ? x : y) + .05) / ((x > y ? y : x) + .05);
}

void main() {
  testWidgets(
    'notification text and actions contrast with the business accent in both themes',
    (tester) async {
      for (final dark in [false, true]) {
        for (final accent in [
          green,
          const Color(0xff734b96),
          const Color(0xfff6d997),
          const Color(0xffb6d9cd),
        ]) {
          await tester.pumpWidget(
            MaterialApp(
              key: ValueKey('$dark-$accent'),
              theme: ducklingTheme(accent, dark),
              home: Scaffold(
                body: Builder(
                  builder: (context) => TextButton(
                    onPressed: () => ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: const Text('New order received'),
                        action: SnackBarAction(label: 'View', onPressed: () {}),
                      ),
                    ),
                    child: const Text('Notify'),
                  ),
                ),
              ),
            ),
          );
          await tester.tap(find.text('Notify'));
          await tester.pumpAndSettle();
          final material = tester.widget<Material>(
            find
                .descendant(
                  of: find.byType(SnackBar),
                  matching: find.byType(Material),
                )
                .first,
          );
          expect(material.color, accent);
          for (final label in ['New order received', 'View']) {
            final rich = tester.widget<RichText>(
              find
                  .descendant(
                    of: find.text(label),
                    matching: find.byType(RichText),
                  )
                  .first,
            );
            final color = rich.text.style!.color!;
            expect(color, readableOn(accent));
            expect(contrast(color, material.color!), greaterThanOrEqualTo(4.5));
          }
          await tester.pumpWidget(const SizedBox());
        }
      }
    },
  );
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
  test('dark surfaces stay neutral across different business accents', () {
    final blue = ducklingTheme(Colors.blue, true);
    final red = ducklingTheme(Colors.red, true);
    expect(blue.scaffoldBackgroundColor, red.scaffoldBackgroundColor);
    expect(blue.colorScheme.surface, red.colorScheme.surface);
    expect(
      blue.colorScheme.surfaceContainerHigh,
      red.colorScheme.surfaceContainerHigh,
    );
    expect(
      blue.inputDecorationTheme.fillColor,
      red.inputDecorationTheme.fillColor,
    );
    expect(blue.colorScheme.primary, isNot(red.colorScheme.primary));
    for (final color in [
      blue.scaffoldBackgroundColor,
      blue.colorScheme.surface,
      blue.colorScheme.surfaceContainerHigh,
    ]) {
      final channels = [color.r, color.g, color.b]..sort();
      expect(channels.last - channels.first, lessThan(.04));
    }
  });
}
