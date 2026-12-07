import 'theme.dart';

import 'dart:async';
import 'dart:ui';

import 'package:material_ui/material_ui.dart';

import 'l10n.dart';

class ConnectionOverlay extends StatefulWidget {
  final Widget child;
  final bool disconnected;
  const ConnectionOverlay({
    super.key,
    required this.child,
    required this.disconnected,
  });
  @override
  State<ConnectionOverlay> createState() => _ConnectionOverlayState();
}

class _ConnectionOverlayState extends State<ConnectionOverlay>
    with SingleTickerProviderStateMixin {
  late final AnimationController sheet = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 350),
    value: widget.disconnected ? 1 : 0,
  );
  bool restored = false;
  Timer? toast;
  @override
  void didUpdateWidget(ConnectionOverlay old) {
    super.didUpdateWidget(old);
    if (old.disconnected == widget.disconnected) return;
    if (widget.disconnected) {
      toast?.cancel();
      restored = false;
      sheet.forward();
    } else {
      sheet.reverse();
      setState(() => restored = true);
      toast = Timer(const Duration(milliseconds: 4500), () {
        if (mounted) setState(() => restored = false);
      });
    }
  }

  @override
  void dispose() {
    toast?.cancel();
    sheet.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !widget.disconnected,
    child: Stack(
      children: [
        FocusScope(
          canRequestFocus: !widget.disconnected,
          child: ExcludeSemantics(
            excluding: widget.disconnected,
            child: widget.child,
          ),
        ),
        AnimatedBuilder(
          animation: sheet,
          builder: (context, _) => sheet.value == 0
              ? const SizedBox.shrink()
              : Positioned.fill(
                  child: Semantics(
                    container: true,
                    scopesRoute: true,
                    namesRoute: true,
                    explicitChildNodes: true,
                    role: SemanticsRole.dialog,
                    label: tr(context, 'Connection interrupted'),
                    child: Stack(
                      children: [
                        Positioned.fill(
                          child: BackdropFilter(
                            filter: ImageFilter.blur(
                              sigmaX: 8 * sheet.value,
                              sigmaY: 8 * sheet.value,
                            ),
                            child: AbsorbPointer(
                              child: ColoredBox(
                                color: Colors.black.withValues(
                                  alpha: .28 * sheet.value,
                                ),
                              ),
                            ),
                          ),
                        ),
                        Align(
                          alignment: Alignment.bottomCenter,
                          child: FractionalTranslation(
                            translation: Offset(
                              0,
                              1 - Curves.easeOutCubic.transform(sheet.value),
                            ),
                            child: Opacity(
                              opacity: sheet.value,
                              child: SafeArea(
                                child: Padding(
                                  padding: const EdgeInsets.all(18),
                                  child: Material(
                                    color: surfaceOf(context),
                                    borderRadius: BorderRadius.circular(26),
                                    child: ConstrainedBox(
                                      constraints: const BoxConstraints(
                                        maxWidth: 580,
                                      ),
                                      child: Padding(
                                        padding: const EdgeInsets.all(26),
                                        child: Column(
                                          mainAxisSize: MainAxisSize.min,
                                          children: [
                                            Container(
                                              width: 40,
                                              height: 4,
                                              decoration: BoxDecoration(
                                                color: Colors.black12,
                                                borderRadius:
                                                    BorderRadius.circular(4),
                                              ),
                                            ),
                                            const SizedBox(height: 24),
                                            Icon(
                                              Icons.wifi_off_rounded,
                                              size: 34,
                                              color: tintText(
                                                context,
                                                const Color(0xff7c663b),
                                              ),
                                            ),
                                            const SizedBox(height: 18),
                                            Text(
                                              tr(
                                                context,
                                                'Connection interrupted',
                                              ),
                                              textAlign: TextAlign.center,
                                              style: const TextStyle(
                                                fontSize: 24,
                                                fontWeight: FontWeight.w600,
                                              ),
                                            ),
                                            const SizedBox(height: 12),
                                            Text(
                                              tr(
                                                context,
                                                'We retry every four seconds. Keep this window open; your current entries are safe here.',
                                              ),
                                              textAlign: TextAlign.center,
                                              style: TextStyle(
                                                fontSize: 16,
                                                height: 1.6,
                                                color: mutedOf(context),
                                              ),
                                            ),
                                            const SizedBox(height: 22),
                                            Row(
                                              mainAxisAlignment:
                                                  MainAxisAlignment.center,
                                              children: [
                                                const SizedBox(
                                                  width: 16,
                                                  height: 16,
                                                  child:
                                                      CircularProgressIndicator(
                                                        strokeWidth: 2,
                                                      ),
                                                ),
                                                const SizedBox(width: 12),
                                                Text(
                                                  tr(
                                                    context,
                                                    'Waiting for the server',
                                                  ),
                                                  style: const TextStyle(
                                                    fontSize: 14,
                                                  ),
                                                ),
                                              ],
                                            ),
                                          ],
                                        ),
                                      ),
                                    ),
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
        Positioned(
          top: 24,
          left: 18,
          right: 18,
          child: SafeArea(
            child: Align(
              alignment: Alignment.topCenter,
              child: AnimatedSwitcher(
                duration: const Duration(milliseconds: 300),
                transitionBuilder: (child, animation) => SlideTransition(
                  position: Tween<Offset>(
                    begin: const Offset(0, -.3),
                    end: Offset.zero,
                  ).animate(animation),
                  child: FadeTransition(opacity: animation, child: child),
                ),
                child: !restored
                    ? const SizedBox.shrink()
                    : Semantics(
                        key: const ValueKey('restored'),
                        container: true,
                        role: SemanticsRole.status,
                        liveRegion: true,
                        label: tr(context, 'Connection restored'),
                        excludeSemantics: true,
                        child: Material(
                          color: const Color(0xffe5f7ea),
                          borderRadius: BorderRadius.circular(18),
                          elevation: 6,
                          child: Padding(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 22,
                              vertical: 17,
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const Icon(
                                  Icons.check_circle_rounded,
                                  color: Color(0xff257341),
                                ),
                                const SizedBox(width: 12),
                                Flexible(
                                  child: Text(
                                    tr(context, 'Connection restored'),
                                    style: const TextStyle(
                                      color: Color(0xff205e37),
                                      fontWeight: FontWeight.w600,
                                      fontSize: 16,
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
          ),
        ),
      ],
    ),
  );
}
