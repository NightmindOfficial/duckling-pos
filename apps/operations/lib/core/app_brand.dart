import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_svg/flutter_svg.dart';

import 'l10n.dart';
import 'branding.g.dart';

const brandBackground = Color(0xfffff8e9);
final nativeStartupReady = ValueNotifier(false);
void markNativeStartupReady() {
  if (nativeStartupReady.value) return;
  nativeStartupReady.value = true;
  if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
    unawaited(
      const MethodChannel('dev.nightmind.ducklingpos/startup')
          .invokeMethod<void>('ready')
          .catchError((Object _) {}),
    );
  }
}

class AppLogo extends StatelessWidget {
  final double size;
  final bool transparent;
  const AppLogo({super.key, this.size = 48, this.transparent = false});
  @override
  Widget build(BuildContext context) => SvgPicture.asset(
    transparent ? 'assets/branding/logo-mark.svg' : 'assets/branding/logo.svg',
    width: size,
    height: size,
    fit: BoxFit.contain,
    semanticsLabel: 'Duckling POS',
  );
}

class AppLoading extends StatelessWidget {
  final double size;
  const AppLoading({super.key, this.size = 80});
  @override
  Widget build(BuildContext context) => Semantics(
    textDirection: Directionality.maybeOf(context) ?? TextDirection.ltr,
    label: Localizations.maybeLocaleOf(context) == null
        ? 'Loading…'
        : tr(context, 'Loading…'),
    liveRegion: true,
    child: ExcludeSemantics(
      child:
          (MediaQuery.maybeOf(context) ??
                      MediaQueryData.fromView(View.of(context)))
                  .disableAnimations ||
              !TickerMode.valuesOf(context).enabled
          ? AppLogo(size: size, transparent: true)
          : EdgeFadeMedia(
              child: Image.asset(
                'assets/branding/loading.webp',
                width: size,
                height: size,
                fit: BoxFit.contain,
                errorBuilder: (_, error, stack) =>
                    AppLogo(size: size, transparent: true),
              ),
            ),
    ),
  );
}

/// Plays once per process start, while the actual application initializes below it.
class AppStartup extends StatefulWidget {
  final Widget child;
  final ValueListenable<bool>? readiness;
  const AppStartup({super.key, required this.child, this.readiness});
  @override
  State<AppStartup> createState() => _AppStartupState();
}

class _AppStartupState extends State<AppStartup>
    with SingleTickerProviderStateMixin {
  late final wordmark = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 650),
  );
  Timer? wordmarkDelay;
  Timer? timer, removal;
  bool visible = true, fading = false;
  bool introFinished = false, lastFrameShown = false;
  @override
  void initState() {
    super.initState();
    widget.readiness?.addListener(finish);
  }

  void onIntroFrame(int frame) {
    if (frame == 0 && wordmarkDelay == null) {
      wordmarkDelay = Timer(const Duration(milliseconds: 120), () {
        if (mounted) wordmark.forward();
      });
    }
    if (lastFrameShown || frame < nativeIntroFrameCount - 1) return;
    lastFrameShown = true;
    timer = Timer(
      const Duration(milliseconds: nativeIntroLastFrameMilliseconds),
      completeIntro,
    );
  }

  void completeIntro() {
    if (!mounted || introFinished) return;
    setState(() => introFinished = true);
    finish();
  }

  void finish() {
    if (!mounted ||
        fading ||
        !introFinished ||
        widget.readiness?.value == false) {
      return;
    }
    setState(() => fading = true);
    removal = Timer(const Duration(milliseconds: 320), () {
      if (mounted) setState(() => visible = false);
    });
  }

  @override
  void dispose() {
    wordmarkDelay?.cancel();
    wordmark.dispose();
    timer?.cancel();
    widget.readiness?.removeListener(finish);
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
            child: AbsorbPointer(
              child: AnimatedOpacity(
                opacity: fading ? 0 : 1,
                duration: const Duration(milliseconds: 320),
                child: ColoredBox(
                  color: brandBackground,
                  child: Center(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        SizedBox.square(
                          dimension: 240,
                          child: introFinished
                              ? const AppLoading(size: 240)
                              : Image(
                                  image: const AssetImage(
                                    'assets/branding/intro.webp',
                                  ),
                                  width: 240,
                                  height: 240,
                                  fit: BoxFit.contain,
                                  frameBuilder:
                                      (context, child, frame, synchronous) {
                                        if (frame != null) onIntroFrame(frame);
                                        return child;
                                      },
                                  errorBuilder: (_, error, stack) {
                                    WidgetsBinding.instance
                                        .addPostFrameCallback(
                                          (_) => completeIntro(),
                                        );
                                    return const AppLoading(size: 240);
                                  },
                                ),
                        ),
                        const SizedBox(height: 12),
                        FadeTransition(
                          opacity: wordmark,
                          child: SlideTransition(
                            position:
                                Tween(
                                  begin: const Offset(0, .2),
                                  end: Offset.zero,
                                ).animate(
                                  CurvedAnimation(
                                    parent: wordmark,
                                    curve: Curves.easeOutCubic,
                                  ),
                                ),
                            child: ScaleTransition(
                              scale: Tween(begin: .88, end: 1.0).animate(
                                CurvedAnimation(
                                  parent: wordmark,
                                  curve: Curves.easeOutBack,
                                ),
                              ),
                              child: Semantics(
                                label: 'Duckling POS',
                                textDirection: TextDirection.ltr,
                                child: ExcludeSemantics(
                                  child: SvgPicture.asset(
                                    'assets/branding/wordmark.svg',
                                    width: 320,
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ),
                      ],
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

/// Feather video/WebP borders without changing the artwork's aspect ratio.
class EdgeFadeMedia extends StatelessWidget {
  final Widget child;
  const EdgeFadeMedia({super.key, required this.child});
  @override
  Widget build(BuildContext context) => ShaderMask(
    blendMode: BlendMode.dstIn,
    shaderCallback: (bounds) => const LinearGradient(
      colors: [
        Colors.transparent,
        Colors.black,
        Colors.black,
        Colors.transparent,
      ],
      stops: [0, .05, .95, 1],
    ).createShader(bounds),
    child: ShaderMask(
      blendMode: BlendMode.dstIn,
      shaderCallback: (bounds) => const LinearGradient(
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
        colors: [
          Colors.transparent,
          Colors.black,
          Colors.black,
          Colors.transparent,
        ],
        stops: [0, .05, .95, 1],
      ).createShader(bounds),
      child: child,
    ),
  );
}
