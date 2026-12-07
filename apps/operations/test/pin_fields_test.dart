import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:duckling_operations/core/pin_fields.dart';

void main() {
  testWidgets(
    'pastes a six digit PIN into separate fields and allows correction',
    (tester) async {
      String pin = '';
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: StatefulBuilder(
              builder: (context, setState) => SizedBox(
                width: 360,
                child: PinFields(
                  value: pin,
                  onChanged: (value) => setState(() => pin = value),
                ),
              ),
            ),
          ),
        ),
      );
      expect(find.byType(TextFormField), findsNWidgets(6));
      await tester.enterText(find.byType(TextFormField).first, '483726');
      await tester.pump();
      expect(pin, '483726');
      expect(
        tester
            .widget<TextFormField>(find.byType(TextFormField).at(3))
            .controller!
            .text,
        '7',
      );
      await tester.enterText(find.byType(TextFormField).at(3), '9');
      await tester.pump();
      expect(pin, '483926');
    },
  );
}
