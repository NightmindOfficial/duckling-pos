import 'package:material_ui/material_ui.dart';

import '../../core/l10n.dart';
import '../../core/models.dart';

class OrderReason {
  final String? code, text;
  const OrderReason({this.code, this.text});
}

Future<OrderReason?> askOrderReason(
  BuildContext context,
  Order order,
  String status,
) => showDialog<OrderReason>(
  context: context,
  builder: (_) => OrderReasonDialog(order: order, status: status),
);

class OrderReasonDialog extends StatefulWidget {
  final Order order;
  final String status;
  const OrderReasonDialog({
    super.key,
    required this.order,
    required this.status,
  });
  @override
  State<OrderReasonDialog> createState() => _OrderReasonDialogState();
}

class _OrderReasonDialogState extends State<OrderReasonDialog> {
  final text = TextEditingController();
  String code = '';
  @override
  void dispose() {
    text.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final cancelling = widget.status == 'cancelled';
    final choices = <String, String>{
      '': 'No reason',
      'cannot-prepare': 'Product cannot be prepared',
      if (cancelling) ...{
        'test-order': 'Test order',
        'customer-request': 'Cancelled at the customer’s request',
        'mistake': 'Order entered incorrectly',
      },
      'closed': 'Outside opening hours',
      if (cancelling && widget.order.status == 'ready')
        'not-collected': 'Order was not collected',
      if (!cancelling) ...{
        'too-many': 'Too many order requests',
        'link-blocked': 'Ordering link blocked',
      },
    };
    return AlertDialog(
      title: Text(
        tr(context, cancelling ? 'Cancel order' : 'Decline this order?'),
      ),
      content: SizedBox(
        width: 460,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(widget.order.pickupLabel),
              if (!cancelling)
                Padding(
                  padding: const EdgeInsets.only(top: 12),
                  child: Text(
                    tr(
                      context,
                      'Are you sure? The guest will be notified that this order was declined.',
                    ),
                  ),
                ),
              const SizedBox(height: 18),
              DropdownButtonFormField<String>(
                initialValue: code,
                isExpanded: true,
                decoration: InputDecoration(
                  labelText: tr(context, 'Reason (optional)'),
                ),
                items: choices.entries
                    .map(
                      (entry) => DropdownMenuItem(
                        value: entry.key,
                        child: Text(
                          tr(context, entry.value),
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    )
                    .toList(),
                onChanged: (v) => setState(() => code = v!),
              ),
              const SizedBox(height: 18),
              TextField(
                controller: text,
                maxLength: 500,
                minLines: 2,
                maxLines: 4,
                decoration: InputDecoration(
                  labelText: tr(context, 'Additional details (optional)'),
                ),
              ),
            ],
          ),
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: Text(tr(context, 'Cancel')),
        ),
        FilledButton(
          onPressed: () => Navigator.pop(
            context,
            OrderReason(
              code: code.isEmpty ? null : code,
              text: text.text.trim().isEmpty ? null : text.text.trim(),
            ),
          ),
          child: Text(
            tr(context, cancelling ? 'Confirm' : 'Yes, decline order'),
          ),
        ),
      ],
    );
  }
}
