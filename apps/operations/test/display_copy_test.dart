import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:duckling_operations/features/display/display_screen.dart';

Widget page(String text, {bool reduced = false}) => MaterialApp(
  home: MediaQuery(
    data: MediaQueryData(disableAnimations: reduced),
    child: DisplayCopy(text),
  ),
);

void main() {
  testWidgets('fades old copy fully out before introducing the new language', (
    tester,
  ) async {
    await tester.pumpWidget(page('In Zubereitung'));
    await tester.pumpWidget(page('In preparation'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));
    final fade = find.descendant(
      of: find.byType(DisplayCopy),
      matching: find.byType(FadeTransition),
    );
    expect(
      tester.widget<FadeTransition>(fade).opacity.value,
      inExclusiveRange(0, 1),
    );
    expect(find.text('In Zubereitung'), findsOneWidget);
    expect(find.text('In preparation'), findsNothing);
    await tester.pump(const Duration(milliseconds: 120));
    expect(tester.widget<FadeTransition>(fade).opacity.value, 0);
    await tester.pump(const Duration(milliseconds: 1));
    await tester.pump();
    expect(find.text('In Zubereitung'), findsNothing);
    expect(find.text('In preparation'), findsOneWidget);
    await tester.pumpAndSettle();
    expect(tester.widget<FadeTransition>(fade).opacity.value, 1);
  });
  testWidgets('switches text immediately when reduced motion is requested', (
    tester,
  ) async {
    await tester.pumpWidget(page('Abholbereit', reduced: true));
    await tester.pumpWidget(page('Ready for pickup', reduced: true));
    expect(find.text('Abholbereit'), findsNothing);
    expect(find.text('Ready for pickup'), findsOneWidget);
  });
}
