import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:material_ui/material_ui.dart';
import 'package:duckling_operations/core/app_brand.dart';
import 'package:duckling_operations/core/branding.g.dart';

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
    'startup completes its intro before revealing the initialized app',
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
      final image = tester.widget<Image>(find.byType(Image).first);
      image.frameBuilder!(
        tester.element(find.byType(Image).first),
        const SizedBox(),
        nativeIntroFrameCount - 1,
        false,
      );
      await tester.pump(const Duration(milliseconds: 50));
      await tester.pump(const Duration(milliseconds: 1400));
      await tester.pump(const Duration(milliseconds: 400));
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
    expect(find.byType(SvgPicture), findsOneWidget);
    expect(find.text('Duckling POS'), findsNothing);
    expect(tester.takeException(), isNull);
  });
  testWidgets('startup keeps loading until the initialized app is ready', (
    tester,
  ) async {
    final ready = ValueNotifier(false);
    addTearDown(ready.dispose);
    await tester.pumpWidget(
      AppStartup(
        readiness: ready,
        child: const MaterialApp(home: Text('Ready')),
      ),
    );
    final image = tester.widget<Image>(find.byType(Image).first);
    image.frameBuilder!(
      tester.element(find.byType(Image).first),
      const SizedBox(),
      nativeIntroFrameCount - 1,
      false,
    );
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump();
    expect(find.byType(AppLoading), findsOneWidget);
    expect(
      tester.widget<AnimatedOpacity>(find.byType(AnimatedOpacity)).opacity,
      1,
    );
    ready.value = true;
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.byType(AnimatedOpacity), findsNothing);
    expect(find.text('Ready'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox.shrink());
  });
}
