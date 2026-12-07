import 'dart:async';

import 'package:material_ui/material_ui.dart';

import 'l10n.dart';

class AppLogo extends StatelessWidget {
  final double size;
  const AppLogo({super.key, this.size = 48});
  @override
  Widget build(BuildContext context) => Image.asset(
    'assets/branding/logo-512.png',
    width: size,
    height: size,
    fit: BoxFit.contain,
    semanticLabel: 'Duckling POS',
  );
}

class AppLoading extends StatelessWidget {
  final double size;
  const AppLoading({super.key, this.size = 80});
  @override
  Widget build(BuildContext context) => Semantics(
    label: tr(context, 'Loading…'),
    liveRegion: true,
    child: ExcludeSemantics(
      child:
          MediaQuery.disableAnimationsOf(context) ||
              !TickerMode.valuesOf(context).enabled
          ? AppLogo(size: size)
          : Image.asset(
              'assets/branding/loading.webp',
              width: size,
              height: size,
              fit: BoxFit.contain,
              errorBuilder: (_, error, stack) => AppLogo(size: size),
            ),
    ),
  );
}

/// Plays once per process start, while the actual application initializes below it.
class AppStartup extends StatefulWidget {
  final Widget child;
  const AppStartup({super.key, required this.child});
  @override
  State<AppStartup> createState() => _AppStartupState();
}

class _AppStartupState extends State<AppStartup> {
  Timer? timer, removal;
  bool visible = true, fading = false;
  @override
  void initState() {
    super.initState();
    timer = Timer(const Duration(milliseconds: 1400), finish);
  }

  void finish() {
    if (!mounted || fading) return;
    setState(() => fading = true);
    removal = Timer(const Duration(milliseconds: 180), () {
      if (mounted) setState(() => visible = false);
    });
  }

  @override
  void dispose() {
    timer?.cancel();
    removal?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final showing =
        visible && !MediaQueryData.fromView(View.of(context)).disableAnimations;
    return Stack(
      alignment: Alignment.center,
      fit: StackFit.expand,
      children: [
        ExcludeSemantics(excluding: showing, child: widget.child),
        if (showing)
          Positioned.fill(
            child: GestureDetector(
              onTap: finish,
              child: AnimatedOpacity(
                opacity: fading ? 0 : 1,
                duration: const Duration(milliseconds: 180),
                child: const ColoredBox(
                  color: Color(0xfffff8e9),
                  child: Center(
                    child: Image(
                      image: AssetImage('assets/branding/intro.webp'),
                      width: 240,
                      height: 240,
                      fit: BoxFit.contain,
                    ),
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }
}
