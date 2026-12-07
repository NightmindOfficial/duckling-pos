import 'package:material_ui/material_ui.dart';

import '../../core/accessible_controls.dart';

import '../../core/l10n.dart';
import '../cart/cart_bloc.dart';

Future<void> showCartDiscounts(
  BuildContext context,
  CartBloc bloc,
  String currency,
) async {
  final result = await showDialog<SetCartDiscount>(
    context: context,
    builder: (_) => DiscountDialog(cart: bloc.state, currency: currency),
  );
  if (result != null && !bloc.isClosed) bloc.add(result);
}

class DiscountDialog extends StatefulWidget {
  final CartState cart;
  final String currency;
  const DiscountDialog({super.key, required this.cart, required this.currency});
  @override
  State<DiscountDialog> createState() => _DiscountDialogState();
}

class _DiscountDialogState extends State<DiscountDialog> {
  final amount = TextEditingController(), description = TextEditingController();
  String scope = '', type = 'percent';
  final form = GlobalKey<FormState>();
  @override
  void initState() {
    super.initState();
    load();
  }

  void load() {
    final discount = scope.isEmpty
        ? widget.cart.discount
        : widget.cart.lines.firstWhere((l) => l.id == scope).discount;
    type = discount?['type'] ?? 'percent';
    amount.text = discount == null
        ? ''
        : ((discount['value'] as int) /
                  (type == 'percent'
                      ? 100
                      : currencyMinorUnits(widget.currency)))
              .toString();
    description.text = discount?['description'] ?? '';
  }

  @override
  void dispose() {
    amount.dispose();
    description.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: Text(tr(context, 'Discounts')),
    content: SizedBox(
      width: 440,
      child: SingleChildScrollView(
        child: Form(
          key: form,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              DropdownButtonFormField<String>(
                initialValue: scope,
                isExpanded: true,
                decoration: InputDecoration(labelText: tr(context, 'Apply to')),
                items: [
                  DropdownMenuItem(
                    value: '',
                    child: Text(tr(context, 'Entire order')),
                  ),
                  ...widget.cart.lines.map(
                    (l) => DropdownMenuItem(
                      value: l.id,
                      child: Text(
                        '${l.quantity} × ${l.product.name}',
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                  ),
                ],
                onChanged: (value) => setState(() {
                  scope = value!;
                  load();
                }),
              ),
              const SizedBox(height: 18),
              SingleChoiceSegments<String>(
                style: const ButtonStyle(
                  shape: WidgetStatePropertyAll(
                    RoundedRectangleBorder(
                      borderRadius: BorderRadius.all(Radius.circular(8)),
                    ),
                  ),
                ),
                segments: [
                  ButtonSegment(
                    value: 'percent',
                    label: Text(tr(context, 'Percentage')),
                  ),
                  ButtonSegment(value: 'amount', label: Text(widget.currency)),
                ],
                selected: {type},
                onSelectionChanged: (v) => setState(() {
                  type = v.first;
                  amount.clear();
                }),
              ),
              const SizedBox(height: 18),
              TextFormField(
                controller: amount,
                keyboardType: const TextInputType.numberWithOptions(
                  decimal: true,
                ),
                decoration: InputDecoration(
                  labelText: tr(context, 'Discount value'),
                  suffixText: type == 'percent' ? '%' : widget.currency,
                ),
                validator: (text) {
                  final value = double.tryParse(
                    (text ?? '').replaceAll(',', '.'),
                  );
                  return value == null ||
                          value <= 0 ||
                          (value *
                                      (type == 'percent'
                                          ? 100
                                          : currencyMinorUnits(
                                              widget.currency,
                                            )))
                                  .round() <
                              1 ||
                          (type == 'percent' && value > 100) ||
                          (type == 'amount' &&
                              value * currencyMinorUnits(widget.currency) >
                                  10000000)
                      ? tr(context, 'Enter a valid discount.')
                      : null;
                },
              ),
              const SizedBox(height: 18),
              TextFormField(
                controller: description,
                maxLength: 160,
                decoration: InputDecoration(
                  labelText: tr(context, 'Description (optional)'),
                ),
              ),
              Text(
                tr(
                  context,
                  'Discounts are capped at the remaining amount. Order discounts follow position and takeaway discounts.',
                ),
              ),
            ],
          ),
        ),
      ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(
          context,
          SetCartDiscount(null, lineId: scope.isEmpty ? null : scope),
        ),
        child: Text(tr(context, 'Remove discount')),
      ),
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: Text(tr(context, 'Cancel')),
      ),
      FilledButton(
        onPressed: () {
          if (form.currentState!.validate()) {
            Navigator.pop(
              context,
              SetCartDiscount({
                'type': type,
                'value':
                    (double.parse(amount.text.replaceAll(',', '.')) *
                            (type == 'percent'
                                ? 100
                                : currencyMinorUnits(widget.currency)))
                        .round(),
                'description': description.text.trim(),
              }, lineId: scope.isEmpty ? null : scope),
            );
          }
        },
        child: Text(tr(context, 'Save')),
      ),
    ],
  );
}
