import 'dart:async';
import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:intl/intl.dart';

import '../../core/browser.dart';
import '../../core/l10n.dart';
import '../../core/models.dart';
import '../../core/theme.dart';
import '../../core/venue_logo.dart';
import 'display_cubit.dart';
import '../../core/session_cubit.dart';
import 'pairing_dialog.dart';

class DisplayScreen extends StatefulWidget {
  const DisplayScreen({super.key});
  @override
  State<DisplayScreen> createState() => _DisplayScreenState();
}

class _DisplayScreenState extends State<DisplayScreen> {
  late Timer timer;
  int ticks = 0, languageIndex = 0;
  final Map<String, DateTime> highlights = {};
  Map<String, String> previous = {};
  @override
  void initState() {
    super.initState();
    previous = {
      for (final o in context.read<DisplayCubit>().state.orders) o.id: o.status,
    };
    timer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) {
        setState(() {
          ticks++;
          final config = context.read<DisplayCubit>().state.settings?.display;
          if (config?.rotateLanguages == true &&
              ticks % config!.languageIntervalSeconds == 0) {
            languageIndex++;
          }
          highlights.removeWhere((_, until) => until.isBefore(DateTime.now()));
        });
      }
    });
  }

  @override
  void dispose() {
    timer.cancel();
    super.dispose();
  }

  Widget lane(
    BuildContext context,
    DisplayState state,
    bool ready,
    Color accent,
    Color text,
  ) {
    final settings = state.settings!.display;
    final orders = state.orders
        .where((o) => ready ? o.status == 'ready' : o.status != 'ready')
        .toList();
    return Expanded(
      child: Container(
        margin: const EdgeInsets.all(12),
        padding: EdgeInsets.all(
          MediaQuery.sizeOf(context).width < 650 ? 14 : 24,
        ),
        decoration: BoxDecoration(
          color: ready
              ? paper
              : Color.alphaBlend(text.withValues(alpha: .08), accent),
          borderRadius: BorderRadius.circular(24),
        ),
        clipBehavior: Clip.antiAlias,
        child: Stack(
          fit: StackFit.expand,
          children: [
            if (settings.ambientAnimation)
              Positioned.fill(
                child: IgnorePointer(
                  child: PanelAtmosphere(
                    ready: ready,
                    color: ready ? ink : text,
                  ),
                ),
              ),
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Icon(
                      ready
                          ? Icons.check_circle_outline
                          : Icons.timelapse_outlined,
                      color: ready ? ink : text,
                      size: 28,
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: DisplayCopy(
                        tr(
                          context,
                          ready ? 'Ready for pickup' : 'In preparation',
                        ),
                        style: TextStyle(
                          color: ready ? ink : text,
                          fontSize: MediaQuery.sizeOf(context).width < 650
                              ? 18
                              : 24,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 22),
                Expanded(
                  child: LayoutBuilder(
                    builder: (context, constraints) {
                      final columns = math.min(
                        settings.columns,
                        math.max(1, (constraints.maxWidth / 125).floor()),
                      );
                      final width =
                          (constraints.maxWidth - (columns - 1) * 14) / columns;
                      return SingleChildScrollView(
                        child: Wrap(
                          spacing: 14,
                          runSpacing: 14,
                          children: [
                            for (final order in orders)
                              SizedBox(
                                width: width,
                                child: OrderNumberTile(
                                  key: ValueKey('${order.id}:${order.status}'),
                                  order: order,
                                  fontSize:
                                      settings.numberSize *
                                      (MediaQuery.sizeOf(context).width / 1280)
                                          .clamp(.8, 2.5),
                                  highlight: highlights.containsKey(order.id),
                                  ready: ready,
                                  accent: accent,
                                  text: text,
                                ),
                              ),
                          ],
                        ),
                      );
                    },
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(
    BuildContext context,
  ) => BlocConsumer<DisplayCubit, DisplayState>(
    listener: (context, state) {
      final seconds = state.settings?.display.animationSeconds ?? 8;
      setState(() {
        for (final order in state.orders) {
          if (previous[order.id] != order.status) {
            highlights[order.id] = DateTime.now().add(
              Duration(seconds: seconds),
            );
          }
        }
        previous = {for (final o in state.orders) o.id: o.status};
      });
    },
    builder: (context, state) {
      final settings = state.settings;
      if (settings == null) {
        return const Center(child: CircularProgressIndicator());
      }
      final config = settings.display,
          accent = productColor(settings.accentColor);
      final language = config.rotateLanguages
          ? config.languages[languageIndex % config.languages.length]
          : Localizations.localeOf(context).languageCode;
      final background = config.background == 'accent' ? accent : paper;
      final text = readableOn(background);
      final closed =
          config.showClosedNotice &&
          !(state.ordering?.isOpen ?? settings.isOpen);
      final activeCount = math.max(
        state.ordering?.activeOrderCount ?? 0,
        state.orders.length,
      );
      final closedFullScreen = closed && activeCount == 0;
      return Localizations.override(
        context: context,
        locale: Locale(language),
        child: Builder(
          builder: (context) => ColoredBox(
            color: background,
            child: SafeArea(
              child: Column(
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(18, 18, 18, 16),
                    child: Row(
                      children: [
                        Expanded(
                          child: Align(
                            alignment: Alignment.centerLeft,
                            child:
                                config.showLogo &&
                                    (settings.logo.isNotEmpty ||
                                        settings.smallLogo.isNotEmpty)
                                ? Semantics(
                                    image: true,
                                    label: settings.name,
                                    excludeSemantics: true,
                                    child: Container(
                                      padding: const EdgeInsets.all(6),
                                      decoration: BoxDecoration(
                                        color: paper,
                                        borderRadius: BorderRadius.circular(12),
                                      ),
                                      child: VenueLogo(
                                        fallback: Text(
                                          settings.name,
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(
                                            fontFamily: 'Lora',
                                            fontSize: 22,
                                            color: ink,
                                          ),
                                        ),
                                        path: settings.logo.isNotEmpty
                                            ? settings.logo
                                            : settings.smallLogo,
                                        width:
                                            MediaQuery.sizeOf(context).width <
                                                650
                                            ? 160
                                            : 230,
                                        height:
                                            MediaQuery.sizeOf(context).width <
                                                650
                                            ? 54
                                            : 76,
                                      ),
                                    ),
                                  )
                                : Text(
                                    settings.name,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      fontFamily: 'Lora',
                                      fontSize:
                                          MediaQuery.sizeOf(context).width < 650
                                          ? 22
                                          : 32,
                                      color: text,
                                    ),
                                  ),
                          ),
                        ),
                        const SizedBox(width: 12),
                        if (config.showClock)
                          Text(
                            DateFormat('HH:mm').format(DateTime.now()),
                            style: TextStyle(
                              fontSize: 24,
                              color: text,
                              fontWeight: FontWeight.w500,
                            ),
                          ),
                        const SizedBox(width: 10),
                        if (!state.connected) Icon(Icons.wifi_off, color: text),
                        if (context.watch<SessionCubit>().state.session?.kind ==
                            'staff')
                          IconButton(
                            onPressed: () => showDialog<void>(
                              context: context,
                              builder: (_) => const PairingDialog(),
                            ),
                            tooltip: tr(context, 'Pair a display'),
                            icon: Icon(Icons.link, color: text),
                          ),
                        IconButton(
                          onPressed: fullscreen,
                          tooltip: tr(context, 'Full screen'),
                          icon: Icon(Icons.fullscreen, color: text),
                        ),
                      ],
                    ),
                  ),
                  if (!closedFullScreen)
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 28),
                      child: DisplayCopy(
                        language == 'en' && config.titleEn.isNotEmpty
                            ? config.titleEn
                            : config.title.isEmpty
                            ? tr(context, 'Watch for your pickup code.')
                            : config.title,
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontFamily: 'Lora',
                          fontSize: (MediaQuery.sizeOf(context).width / 40)
                              .clamp(22, 44),
                          color: text,
                        ),
                      ),
                    ),
                  if (!closedFullScreen &&
                      (config.subtitle.isNotEmpty ||
                          (language == 'en' && config.subtitleEn.isNotEmpty)))
                    Padding(
                      padding: const EdgeInsets.only(top: 10),
                      child: DisplayCopy(
                        language == 'en' && config.subtitleEn.isNotEmpty
                            ? config.subtitleEn
                            : config.subtitle,
                        textAlign: TextAlign.center,
                        style: TextStyle(fontSize: 18, color: text),
                      ),
                    ),
                  const SizedBox(height: 20),
                  if (closed && !closedFullScreen)
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 28),
                      child: ClosedDisplayNotice(
                        title: language == 'en'
                            ? (config.closedTitleEn.isNotEmpty
                                  ? config.closedTitleEn
                                  : config.closedTitle)
                            : config.closedTitle,
                        message: language == 'en'
                            ? (config.closedTextEn.isNotEmpty
                                  ? config.closedTextEn
                                  : config.closedText)
                            : config.closedText,
                        color: text,
                        fullscreen: false,
                      ),
                    ),
                  Expanded(
                    child: closedFullScreen
                        ? Center(
                            child: SingleChildScrollView(
                              padding: const EdgeInsets.all(28),
                              child: ClosedDisplayNotice(
                                title: language == 'en'
                                    ? (config.closedTitleEn.isNotEmpty
                                          ? config.closedTitleEn
                                          : config.closedTitle)
                                    : config.closedTitle,
                                message: language == 'en'
                                    ? (config.closedTextEn.isNotEmpty
                                          ? config.closedTextEn
                                          : config.closedText)
                                    : config.closedText,
                                color: text,
                                fullscreen: true,
                              ),
                            ),
                          )
                        : Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 16),
                            child: LayoutBuilder(
                              builder: (context, constraints) => Flex(
                                direction: constraints.maxWidth < 650
                                    ? Axis.vertical
                                    : Axis.horizontal,
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  if (config.layout == 'split')
                                    lane(
                                      context,
                                      state,
                                      false,
                                      background,
                                      text,
                                    ),
                                  lane(context, state, true, background, text),
                                ],
                              ),
                            ),
                          ),
                  ),
                  Padding(
                    padding: const EdgeInsets.all(18),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Flexible(
                          child: DisplayCopy(
                            language == 'en' && config.footerEn.isNotEmpty
                                ? config.footerEn
                                : config.footer.isEmpty
                                ? tr(context, 'Enjoy your coffee.')
                                : config.footer,
                            textAlign: TextAlign.center,
                            style: TextStyle(color: text, fontSize: 17),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      );
    },
  );
}

class ClosedDisplayNotice extends StatelessWidget {
  final String title, message;
  final Color color;
  final bool fullscreen;
  const ClosedDisplayNotice({
    super.key,
    required this.title,
    required this.message,
    required this.color,
    required this.fullscreen,
  });
  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    padding: EdgeInsets.all(fullscreen ? 28 : 18),
    decoration: BoxDecoration(
      color: color.withValues(alpha: .08),
      borderRadius: BorderRadius.circular(20),
      border: Border.all(color: color.withValues(alpha: .2)),
    ),
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(
          Icons.pause_circle_outline,
          color: color,
          size: fullscreen ? 64 : 28,
        ),
        const SizedBox(height: 12),
        DisplayCopy(
          title.isEmpty ? tr(context, 'The café is taking a break.') : title,
          textAlign: TextAlign.center,
          style: TextStyle(
            color: color,
            fontSize: fullscreen
                ? (MediaQuery.sizeOf(context).width / 22).clamp(28, 72)
                : 22,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 10),
        DisplayCopy(
          message.isEmpty
              ? tr(context, 'We are not accepting new orders right now.')
              : message,
          textAlign: TextAlign.center,
          style: TextStyle(
            color: color,
            fontSize: fullscreen ? 22 : 17,
            height: 1.5,
          ),
        ),
      ],
    ),
  );
}

class OrderNumberTile extends StatefulWidget {
  final DisplayOrder order;
  final double fontSize;
  final bool highlight, ready;
  final Color accent, text;
  const OrderNumberTile({
    super.key,
    required this.order,
    required this.fontSize,
    required this.highlight,
    required this.ready,
    required this.accent,
    required this.text,
  });
  @override
  State<OrderNumberTile> createState() => _OrderNumberTileState();
}

class _OrderNumberTileState extends State<OrderNumberTile>
    with SingleTickerProviderStateMixin {
  late final AnimationController pulse;
  @override
  void initState() {
    super.initState();
    pulse = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1200),
    );
    if (widget.highlight) pulse.repeat(reverse: true);
  }

  @override
  void didUpdateWidget(OrderNumberTile old) {
    super.didUpdateWidget(old);
    if (widget.highlight && !old.highlight) pulse.repeat(reverse: true);
    if (!widget.highlight) pulse.stop();
  }

  @override
  void dispose() {
    pulse.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reduced = MediaQuery.disableAnimationsOf(context);
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: reduced ? 1 : .88, end: 1),
      duration: Duration(milliseconds: reduced ? 0 : 600),
      curve: Curves.easeOutBack,
      builder: (context, scale, child) =>
          Transform.scale(scale: scale, child: child),
      child: AnimatedBuilder(
        animation: pulse,
        builder: (context, _) => Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 20),
          decoration: BoxDecoration(
            color: widget.highlight && widget.ready
                ? const Color(0xfff7e4ad)
                : widget.ready
                ? Colors.white
                : widget.text.withValues(alpha: .10),
            borderRadius: BorderRadius.circular(18),
            border: Border.all(
              color: widget.highlight
                  ? (widget.ready ? const Color(0xff92702b) : widget.text)
                        .withValues(alpha: reduced ? 1 : .4 + pulse.value * .6)
                  : Colors.transparent,
              width: 3,
            ),
            boxShadow: widget.highlight && !reduced
                ? [
                    BoxShadow(
                      color: widget.text.withValues(alpha: .12 * pulse.value),
                      blurRadius: 20,
                      spreadRadius: 4,
                    ),
                  ]
                : null,
          ),
          child: FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(
              widget.order.pickupLabel,
              style: TextStyle(
                color: widget.ready ? ink : widget.text,
                fontSize: widget.fontSize,
                fontWeight: FontWeight.w600,
                letterSpacing: -2,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Finish fading out before swapping text; never superimpose two languages.
class DisplayCopy extends StatefulWidget {
  final String text;
  final TextStyle? style;
  final TextAlign? textAlign;
  const DisplayCopy(this.text, {super.key, this.style, this.textAlign});
  @override
  State<DisplayCopy> createState() => _DisplayCopyState();
}

class _DisplayCopyState extends State<DisplayCopy>
    with SingleTickerProviderStateMixin {
  late String shown = widget.text;
  late final AnimationController fade = AnimationController(
    vsync: this,
    value: 1,
    duration: const Duration(milliseconds: 340),
    reverseDuration: const Duration(milliseconds: 220),
  );
  @override
  void initState() {
    super.initState();
    fade.addStatusListener((status) {
      if (status == AnimationStatus.dismissed && mounted) {
        setState(() => shown = widget.text);
        fade.forward();
      }
    });
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      fade.stop();
      shown = widget.text;
      fade.value = 1;
    }
  }

  @override
  void didUpdateWidget(DisplayCopy old) {
    super.didUpdateWidget(old);
    if (old.text == widget.text) return;
    if (MediaQuery.disableAnimationsOf(context)) {
      fade.stop();
      shown = widget.text;
      fade.value = 1;
    } else {
      fade.reverse();
    }
  }

  @override
  void dispose() {
    fade.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Semantics(
    container: true,
    label: shown,
    excludeSemantics: true,
    child: AnimatedSize(
      duration: Duration(
        milliseconds: MediaQuery.disableAnimationsOf(context) ? 0 : 340,
      ),
      curve: Curves.easeInOut,
      child: FadeTransition(
        opacity: fade,
        child: Text(shown, style: widget.style, textAlign: widget.textAlign),
      ),
    ),
  );
}

/// Slow movement lives inside each panel and never moves ticket layout.
class PanelAtmosphere extends StatefulWidget {
  final bool ready;
  final Color color;
  const PanelAtmosphere({super.key, required this.ready, required this.color});
  @override
  State<PanelAtmosphere> createState() => _PanelAtmosphereState();
}

class _PanelAtmosphereState extends State<PanelAtmosphere>
    with SingleTickerProviderStateMixin {
  late final AnimationController motion = AnimationController(
    vsync: this,
    duration: const Duration(seconds: 12),
  );
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      motion.stop();
    } else {
      motion.repeat();
    }
  }

  @override
  void dispose() {
    motion.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: AnimatedBuilder(
      animation: motion,
      builder: (_, _) => CustomPaint(
        painter: _PanelPainter(motion.value, widget.ready, widget.color),
      ),
    ),
  );
}

class _PanelPainter extends CustomPainter {
  final double phase;
  final bool ready;
  final Color color;
  _PanelPainter(this.phase, this.ready, this.color);
  @override
  void paint(Canvas canvas, Size size) {
    final angle = phase * math.pi * 2;
    final center = Offset(
      size.width * (.78 + .07 * math.sin(angle)),
      size.height * (.78 + .09 * math.cos(angle)),
    );
    final radius = math.min(size.width, size.height) * .65;
    canvas.drawCircle(
      center,
      radius,
      Paint()
        ..shader = RadialGradient(
          colors: [
            color.withValues(alpha: ready ? .065 : .05),
            color.withValues(alpha: 0),
          ],
        ).createShader(Rect.fromCircle(center: center, radius: radius)),
    );
    if (!ready) {
      for (var i = 0; i < 3; i++) {
        final wave = .5 + .5 * math.sin(angle * 2 - i * .9);
        canvas.drawRRect(
          RRect.fromRectAndRadius(
            Rect.fromLTWH(size.width - 54 + i * 18, 39 - wave * 3, 10, 4),
            const Radius.circular(3),
          ),
          Paint()..color = color.withValues(alpha: .18 + wave * .35),
        );
      }
    } else {
      for (var i = 0; i < 4; i++) {
        final wave = .5 + .5 * math.sin(angle + i * 1.6);
        final x = size.width * (.16 + i * .22),
            y = size.height - 28 - wave * 14;
        final pen = Paint()
          ..color = color.withValues(alpha: .10 + wave * .16)
          ..strokeWidth = 1.6
          ..strokeCap = StrokeCap.round;
        canvas.drawLine(Offset(x - 3, y), Offset(x + 3, y), pen);
        canvas.drawLine(Offset(x, y - 3), Offset(x, y + 3), pen);
      }
    }
  }

  @override
  bool shouldRepaint(_PanelPainter old) =>
      old.phase != phase || old.ready != ready || old.color != color;
}
