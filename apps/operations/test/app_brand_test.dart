import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:duckling_operations/core/app_brand.dart';

class StatefulApplication extends StatefulWidget {
  final VoidCallback started, stopped;
  const StatefulApplication({
    super.key,
    required this.started,
    required this.stopped,
  });
  @override
  State<StatefulApplication> createState() => _ApplicationState();
}

class _ApplicationState extends State<StatefulApplication> {
  @override
  void initState() {
    super.initState();
    widget.started();
  }

  @override
  void dispose() {
    widget.stopped();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) =>
      const MaterialApp(home: Scaffold(body: Text('Ready')));
}

void main() {
  testWidgets(
    'startup works outside MaterialApp and reveals the initialized app after one intro',
    (tester) async {
      var starts = 0, stops = 0;
      await tester.pumpWidget(
        AppStartup(
          child: StatefulApplication(
            started: () => starts++,
            stopped: () => stops++,
          ),
        ),
      );
      expect(find.byType(AppStartup), findsOneWidget);
      await tester.pump(const Duration(milliseconds: 1400));
      await tester.pump(const Duration(milliseconds: 200));
      await tester.pump();
      expect(find.byType(AnimatedOpacity), findsNothing);
      expect(find.text('Ready'), findsOneWidget);
      expect(starts, 1);
      expect(stops, 0);
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets('reduced-motion loading uses the static app mark', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: MediaQuery(
          data: MediaQueryData(disableAnimations: true),
          child: AppLoading(),
        ),
      ),
    );
    expect(find.byType(AppLogo), findsOneWidget);
    final image = tester.widget<Image>(find.byType(Image));
    expect(
      (image.image as AssetImage).assetName,
      'assets/branding/logo-512.png',
    );
    expect(tester.takeException(), isNull);
  });
}
