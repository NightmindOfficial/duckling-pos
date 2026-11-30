import 'dart:async';
import 'dart:math' as math;
import 'package:flutter/material.dart';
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
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(
                  ready ? Icons.check_circle_outline : Icons.coffee_outlined,
                  color: ready ? ink : text,
                  size: 28,
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    tr(context, ready ? 'Ready for pickup' : 'In preparation'),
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
      ),
    );
  }

  @override
  Widget build(BuildContext context) =>
      BlocConsumer<DisplayCubit, DisplayState>(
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
          final background = config.background == 'accent' ? accent : paper;
          final text = readableOn(background);
          return ColoredBox(
            color: background,
            child: SafeArea(
              child: Column(
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(18, 18, 18, 16),
                    child: Row(
                      children: [
                        if (config.showLogo)
                          Container(
                            padding: const EdgeInsets.all(6),
                            decoration: BoxDecoration(
                              color: paper,
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: VenueLogo(
                              path: settings.logo.isNotEmpty
                                  ? settings.logo
                                  : settings.smallLogo,
                              width: MediaQuery.sizeOf(context).width < 650
                                  ? 70
                                  : 115,
                              height: MediaQuery.sizeOf(context).width < 650
                                  ? 40
                                  : 54,
                            ),
                          ),
                        const SizedBox(width: 16),
                        Expanded(
                          child: Text(
                            settings.name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontFamily: 'Lora',
                              fontSize: MediaQuery.sizeOf(context).width < 650
                                  ? 18
                                  : 29,
                              color: text,
                            ),
                          ),
                        ),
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
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 28),
                    child: Text(
                      config.title.isEmpty
                          ? tr(context, 'Watch for your number.')
                          : config.title,
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontFamily: 'Lora',
                        fontSize: (MediaQuery.sizeOf(context).width / 40).clamp(
                          22,
                          44,
                        ),
                        color: text,
                      ),
                    ),
                  ),
                  if (config.subtitle.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.only(top: 10),
                      child: Text(
                        config.subtitle,
                        textAlign: TextAlign.center,
                        style: TextStyle(fontSize: 18, color: text),
                      ),
                    ),
                  const SizedBox(height: 20),
                  Expanded(
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      child: LayoutBuilder(
                        builder: (context, constraints) => Flex(
                          direction: constraints.maxWidth < 650
                              ? Axis.vertical
                              : Axis.horizontal,
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            if (config.layout == 'split')
                              lane(context, state, false, background, text),
                            lane(context, state, true, background, text),
                          ],
                        ),
                      ),
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.all(18),
                    child: Text(
                      config.footer.isEmpty
                          ? tr(context, 'Enjoy your coffee.')
                          : config.footer,
                      textAlign: TextAlign.center,
                      style: TextStyle(color: text, fontSize: 17),
                    ),
                  ),
                ],
              ),
            ),
          );
        },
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
              widget.order.number.toString().padLeft(3, '0'),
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
