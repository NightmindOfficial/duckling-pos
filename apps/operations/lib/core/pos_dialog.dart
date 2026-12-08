import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

bool compactPosDialog(BuildContext context) {
  final size = MediaQuery.sizeOf(context);
  return size.width < 700 || (size.width < 1000 && size.height < 500);
}

/// Dialog supplies keyboard insets; descendants size against the remaining space.
class PosDialogFrame extends StatelessWidget {
  final Widget child;
  final double maxWidth;
  const PosDialogFrame({super.key, required this.child, this.maxWidth = 580});
  @override
  Widget build(BuildContext context) {
    if (compactPosDialog(context)) {
      return Dialog.fullscreen(child: SafeArea(child: child));
    }
    final media = MediaQuery.of(context);
    return Dialog(
      insetPadding: const EdgeInsets.all(24),
      clipBehavior: Clip.antiAlias,
      child: ConstrainedBox(
        constraints: BoxConstraints(
          maxWidth: maxWidth,
          maxHeight: math.max(
            100,
            media.size.height -
                media.viewInsets.bottom -
                media.padding.vertical -
                48,
          ),
        ),
        child: child,
      ),
    );
  }
}

class ProductSheetLayout extends StatelessWidget {
  final Widget header, details, actions;
  const ProductSheetLayout({
    super.key,
    required this.header,
    required this.details,
    required this.actions,
  });
  @override
  Widget build(BuildContext context) => PosDialogFrame(
    child: LayoutBuilder(
      builder: (context, bounds) {
        if (bounds.maxHeight < 240) {
          return SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [header, details, actions],
            ),
          );
        }
        return Column(
          mainAxisSize: compactPosDialog(context)
              ? MainAxisSize.max
              : MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            header,
            Flexible(
              fit: compactPosDialog(context) ? FlexFit.tight : FlexFit.loose,
              child: details,
            ),
            actions,
          ],
        );
      },
    ),
  );
}

class CompactCartNotice extends StatelessWidget {
  final String title, details;
  final Widget? action;
  const CompactCartNotice({
    super.key,
    required this.title,
    required this.details,
    this.action,
  });
  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(bottom: 12),
    decoration: BoxDecoration(
      color: Theme.of(context).colorScheme.errorContainer
          .withValues(alpha: .35),
      borderRadius: BorderRadius.circular(8),
    ),
    child: Material(
      color: Colors.transparent,
      child: Column(
        children: [
          ExpansionTile(
            shape: const Border(),
            collapsedShape: const Border(),
            tilePadding: const EdgeInsets.symmetric(horizontal: 12),
            leading: const Icon(Icons.info_outline, size: 22),
            title: Text(
              title,
              style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
            ),
            childrenPadding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
            children: [
              Align(alignment: Alignment.centerLeft, child: Text(details)),
            ],
          ),
          ?action,
        ],
      ),
    ),
  );
}
