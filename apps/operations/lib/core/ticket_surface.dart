import 'package:material_ui/material_ui.dart';

import 'theme.dart';

/// Slow amber pulse near a deadline, faster red pulse for critical/overdue tickets.
/// Reduced-motion users receive the same information through a static border.
class TicketSurface extends StatefulWidget {
  final int urgency;
  final bool attention;
  final Widget child;
  const TicketSurface({
    super.key,
    required this.urgency,
    required this.attention,
    required this.child,
  });
  @override
  State<TicketSurface> createState() => _TicketSurfaceState();
}

class _TicketSurfaceState extends State<TicketSurface>
    with SingleTickerProviderStateMixin {
  late final AnimationController pulse = AnimationController(vsync: this);
  void configure() {
    pulse.stop();
    if (widget.urgency > 0 && !MediaQuery.disableAnimationsOf(context)) {
      pulse.duration = Duration(milliseconds: widget.urgency == 2 ? 550 : 1400);
      pulse.repeat(reverse: true);
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    configure();
  }

  @override
  void didUpdateWidget(TicketSurface oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.urgency != widget.urgency) configure();
  }

  @override
  void dispose() {
    pulse.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: pulse,
    child: widget.child,
    builder: (context, child) {
      final alert = widget.urgency == 2
          ? tintText(context, const Color(0xffa62f2f))
          : tintText(context, const Color(0xff946714));
      final base = widget.urgency == 2
          ? const Color(0xffffdeda)
          : const Color(0xffffedbd);
      return Container(
        margin: const EdgeInsets.only(bottom: 14),
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(8),
          color: widget.urgency > 0
              ? Color.lerp(
                  surfaceOf(context),
                  softTint(context, base),
                  .25 + pulse.value * .75,
                )
              : widget.attention
              ? softTint(context, const Color(0xfffff3d5))
              : surfaceOf(context),
          border: Border.all(
            color: widget.urgency > 0
                ? alert
                : widget.attention
                ? const Color(0xffa17928)
                : lineOf(context),
            width: widget.urgency > 0 || widget.attention ? 2 : 1,
          ),
        ),
        child: child,
      );
    },
  );
}
