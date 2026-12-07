import 'dart:async';

import 'package:material_ui/material_ui.dart';

import 'l10n.dart';

class HoverAccountMenu extends StatefulWidget {
  final String username;
  final bool compact;
  final VoidCallback account, logout, license;
  final VoidCallback? changeServer;
  const HoverAccountMenu({
    super.key,
    required this.username,
    required this.compact,
    required this.account,
    required this.logout,
    required this.license,
    this.changeServer,
  });
  @override
  State<HoverAccountMenu> createState() => _HoverAccountMenuState();
}

class _HoverAccountMenuState extends State<HoverAccountMenu> {
  final controller = MenuController();
  Timer? timer;
  bool fromHover = false;
  void enter() {
    timer?.cancel();
    fromHover = true;
    if (!controller.isOpen) controller.open();
  }

  void leave() {
    timer?.cancel();
    timer = Timer(const Duration(milliseconds: 160), () {
      if (mounted) controller.close();
    });
  }

  @override
  void dispose() {
    timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => MenuAnchor(
    controller: controller,
    style: const MenuStyle(alignment: AlignmentDirectional.bottomStart),
    alignmentOffset: const Offset(0, 4),
    menuChildren: [
      MouseRegion(
        onEnter: (_) => timer?.cancel(),
        onExit: (_) => leave(),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            MenuItemButton(
              leadingIcon: const Icon(Icons.manage_accounts_outlined, size: 18),
              onPressed: widget.account,
              child: Text(tr(context, 'Account settings')),
            ),
            MenuItemButton(
              leadingIcon: const Icon(Icons.logout, size: 18),
              onPressed: widget.logout,
              child: Text(tr(context, 'Sign out')),
            ),
            if (widget.changeServer != null)
              MenuItemButton(
                leadingIcon: const Icon(Icons.dns_outlined, size: 18),
                onPressed: widget.changeServer,
                child: Text(tr(context, 'Change server')),
              ),
            MenuItemButton(
              onPressed: widget.license,
              child: Text(
                tr(context, 'License'),
                style: TextStyle(
                  fontSize: 12,
                  color: Theme.of(context).colorScheme.onSurfaceVariant,
                ),
              ),
            ),
          ],
        ),
      ),
    ],
    builder: (context, control, child) => MouseRegion(
      onEnter: (_) => enter(),
      onExit: (_) => leave(),
      child: Tooltip(
        message: tr(context, 'Account'),
        excludeFromSemantics: true,
        child: TextButton(
          style: TextButton.styleFrom(
            shape: widget.compact
                ? const CircleBorder()
                : const StadiumBorder(),
            padding: EdgeInsets.symmetric(
              horizontal: widget.compact ? 6 : 8,
              vertical: 6,
            ),
            minimumSize: const Size(48, 48),
          ),
          onPressed: () {
            if (control.isOpen && !fromHover) {
              control.close();
            } else {
              control.open();
            }
            fromHover = false;
          },
          child: Semantics(
            label: '${tr(context, 'Account')} ${widget.username}',
            excludeSemantics: true,
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (!widget.compact) ...[
                  Text(
                    widget.username,
                    style: TextStyle(
                      color: Theme.of(context).colorScheme.onSurface,
                      fontSize: 14,
                    ),
                  ),
                  const SizedBox(width: 10),
                ],
                CircleAvatar(
                  radius: 18,
                  child: Text(
                    widget.username.isEmpty
                        ? '?'
                        : widget.username.characters.first.toUpperCase(),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    ),
  );
}
