import 'package:material_ui/material_ui.dart';
import 'package:intl/intl.dart';

import '../../core/models.dart';
import '../../core/l10n.dart';

import 'package:flutter_bloc/flutter_bloc.dart';

import '../../core/repository.dart';
import '../../core/session_cubit.dart';

class CategoryAvailabilityDialog extends StatefulWidget {
  const CategoryAvailabilityDialog({super.key});
  @override
  State<CategoryAvailabilityDialog> createState() =>
      _CategoryAvailabilityDialogState();
}

class _CategoryAvailabilityDialogState
    extends State<CategoryAvailabilityDialog> {
  bool busy = false;
  String? error;
  @override
  Widget build(BuildContext context) => AlertDialog(
    title: Text(tr(context, 'Category availability')),
    content: SizedBox(
      width: 480,
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              tr(
                context,
                'Unavailable categories block all their products. Individual product settings stay saved.',
              ),
            ),
            const SizedBox(height: 16),
            for (final category
                in context.watch<SessionCubit>().state.catalog?.categories ??
                    <Category>[])
              SwitchListTile.adaptive(
                title: Text(category.name),
                value: category.available != false,
                onChanged: busy
                    ? null
                    : (enabled) async {
                        setState(() {
                          busy = true;
                          error = null;
                        });
                        try {
                          await context
                              .read<OperationsRepository>()
                              .categoryAvailability(category, enabled);
                        } catch (e) {
                          if (mounted) setState(() => error = e.toString());
                        } finally {
                          if (mounted) setState(() => busy = false);
                        }
                      },
              ),
            if (busy) const LinearProgressIndicator(),
            if (error != null)
              Text(
                error!,
                style: TextStyle(color: Theme.of(context).colorScheme.error),
              ),
          ],
        ),
      ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: Text(tr(context, 'Close')),
      ),
    ],
  );
}

class ProductScheduleDialog extends StatelessWidget {
  final Product product;
  final Catalog catalog;
  const ProductScheduleDialog({
    super.key,
    required this.product,
    required this.catalog,
  });
  Widget periods(
    BuildContext context,
    String title,
    List<({List<int> days, String start, String end})> slots,
  ) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Text(title, style: const TextStyle(fontWeight: FontWeight.w600)),
      const SizedBox(height: 12),
      for (final slot in slots)
        Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: Text(
            '${slot.days.map((day) => DateFormat.E(Localizations.localeOf(context).languageCode).format(DateTime.utc(2024, 1, 7 + day))).join(', ')}  ${slot.start}–${slot.end}${slot.end.compareTo(slot.start) < 0 ? ' · ${tr(context, 'Ends on the following day.')}' : ''}',
          ),
        ),
      const SizedBox(height: 12),
    ],
  );
  @override
  Widget build(BuildContext context) {
    final category = catalog.categories
        .where((item) => item.id == product.categoryId)
        .firstOrNull;
    return AlertDialog(
      title: Text(product.name),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(tr(context, 'Available at these times')),
            const SizedBox(height: 22),
            if (category?.availability?.isNotEmpty == true)
              periods(
                context,
                category!.name,
                category.availability!
                    .map(
                      (slot) =>
                          (days: slot.days, start: slot.start, end: slot.end),
                    )
                    .toList(),
              ),
            if (product.availability?.isNotEmpty == true)
              periods(
                context,
                product.name,
                product.availability!
                    .map(
                      (slot) =>
                          (days: slot.days, start: slot.start, end: slot.end),
                    )
                    .toList(),
              ),
            Text(
              '${tr(context, 'Timezone')}: ${catalog.settings.timezone}',
              style: const TextStyle(fontSize: 13),
            ),
          ],
        ),
      ),
      actions: [
        FilledButton(
          onPressed: () => Navigator.pop(context),
          child: Text(tr(context, 'Got it')),
        ),
      ],
    );
  }
}
