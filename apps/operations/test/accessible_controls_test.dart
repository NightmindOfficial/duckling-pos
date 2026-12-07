import 'dart:ui' show CheckedState, PointerDeviceKind;

import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:duckling_operations/core/accessible_controls.dart';
import 'package:duckling_operations/core/connection_overlay.dart';

void main() {
  testWidgets(
    'a connection modal exposes its explanation and hides the blocked screen from assistive technology',
    (tester) async {
      final semantics = tester.ensureSemantics();
      try {
        await tester.pumpWidget(
          MaterialApp(
            builder: (_, child) =>
                ConnectionOverlay(disconnected: true, child: child!),
            home: const Scaffold(body: Text('Underlying screen')),
          ),
        );
        await tester.pump(const Duration(milliseconds: 400));
        expect(
          find.bySemanticsLabel(RegExp('Connection interrupted')),
          findsWidgets,
        );
        expect(find.bySemanticsLabel('Underlying screen'), findsNothing);
        await tester.pumpWidget(const SizedBox.shrink());
      } finally {
        semantics.dispose();
      }
    },
  );
  testWidgets(
    'toolbar names belong to the button and stay singular when a hovered action changes',
    (tester) async {
      final semantics = tester.ensureSemantics();
      try {
        var sound = true;
        await tester.pumpWidget(
          MaterialApp(
            home: Scaffold(
              body: StatefulBuilder(
                builder: (context, update) => LabeledIconButton(
                  tooltip: sound ? 'Sound on' : 'Sound off',
                  icon: const Icon(Icons.volume_up),
                  onPressed: () => update(() => sound = !sound),
                ),
              ),
            ),
          ),
        );
        var node = tester
            .getSemantics(find.bySemanticsLabel('Sound on').first)
            .getSemanticsData();
        expect(node.flagsCollection.isButton, isTrue);
        final mouse = await tester.createGesture(kind: PointerDeviceKind.mouse);
        await mouse.addPointer(
          location: tester.getCenter(find.byType(LabeledIconButton)),
        );
        await tester.pump(const Duration(seconds: 1));
        await tester.tap(find.byType(LabeledIconButton));
        await tester.pump();
        node = tester
            .getSemantics(find.bySemanticsLabel('Sound off').first)
            .getSemanticsData();
        expect(node.label, 'Sound off');
        expect(node.flagsCollection.isButton, isTrue);
        await mouse.removePointer();
        await tester.pumpAndSettle();
      } finally {
        semantics.dispose();
      }
    },
  );

  testWidgets('exclusive choices expose and update checked radio state', (
    tester,
  ) async {
    final semantics = tester.ensureSemantics();
    try {
      var selected = {'here'};
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: StatefulBuilder(
              builder: (context, update) => SingleChoiceSegments<String>(
                segments: const [
                  ButtonSegment(value: 'here', label: Text('For here')),
                  ButtonSegment(value: 'away', label: Text('To Go')),
                ],
                selected: selected,
                onSelectionChanged: (value) => update(() => selected = value),
              ),
            ),
          ),
        ),
      );
      var node = tester
          .getSemantics(find.bySemanticsLabel('For here').first)
          .getSemanticsData();
      expect(node.flagsCollection.isChecked, CheckedState.isTrue);
      expect(node.flagsCollection.isInMutuallyExclusiveGroup, isTrue);
      await tester.tap(find.text('To Go'));
      await tester.pumpAndSettle();
      node = tester
          .getSemantics(find.bySemanticsLabel('To Go').first)
          .getSemanticsData();
      expect(node.flagsCollection.isChecked, CheckedState.isTrue);
      expect(selected, {'away'});
    } finally {
      semantics.dispose();
    }
  });
}
