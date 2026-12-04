import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../../core/models.dart';
import '../../core/l10n.dart';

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
