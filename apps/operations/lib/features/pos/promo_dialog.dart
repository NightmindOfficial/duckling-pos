import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../core/l10n.dart';
import '../../core/models.dart';
import '../../core/repository.dart';
import '../../core/session_cubit.dart';
import '../../core/theme.dart';
import '../cart/cart_bloc.dart';
import 'promo_eligibility.dart';

Future<void> showPromoCode(
  BuildContext context,
  CartBloc bloc,
  Catalog catalog,
) => showDialog(
  context: context,
  builder: (_) => PromoDialog(
    bloc: bloc,
    catalog: catalog,
    repository: context.read<OperationsRepository>(),
  ),
);

class PromoDialog extends StatefulWidget {
  final CartBloc bloc;
  final Catalog catalog;
  final OperationsRepository repository;
  const PromoDialog({
    super.key,
    required this.bloc,
    required this.catalog,
    required this.repository,
  });
  @override
  State<PromoDialog> createState() => _PromoDialogState();
}

class _PromoDialogState extends State<PromoDialog> {
  late List<Map<String, dynamic>> selected = [
    ...widget.bloc.state.selectedPromos,
  ];
  bool busy = false;
  String? error;
  Future<void> apply() async {
    if (busy) return;
    final cart = widget.bloc.state;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final input = <String, dynamic>{
        ...cart.checkout,
        'promoCodes': selected.map((p) => p['code']).toList(),
        'productHoursConfirmed': true,
        if (widget.catalog.settings.orderMethodsEnabled)
          'serviceMode': cart.serviceMode,
      }..remove('promoCode');
      if (!widget.catalog.settings.discountsEnabled) {
        input.remove('discount');
        for (final item in input['items'] as List) {
          (item as Map).remove('discount');
        }
      }
      final quote = await widget.repository.api.request(
        'promotions/quote',
        method: 'POST',
        body: input,
      );
      if (!mounted) return;
      if (cart.key != widget.bloc.state.key || widget.bloc.state.locked) {
        throw StateError(
          tr(context, 'The basket changed. Check the code again.'),
        );
      }
      widget.bloc.add(
        SetCartPromos(
          (quote['promos'] as List)
              .map((p) => Map<String, dynamic>.from(p))
              .toList(),
        ),
      );
      Navigator.pop(context);
    } catch (e) {
      if (mounted) setState(() => error = e.toString());
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final catalog =
        context.watch<SessionCubit>().state.catalog ?? widget.catalog;
    final offers = catalog.promotions ?? [];
    final cart = widget.bloc.state;
    return AlertDialog(
      title: Text(tr(context, 'Promo codes')),
      content: SizedBox(
        width: 520,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              DropdownButtonFormField<String>(
                key: ValueKey(selected.map((p) => p['code']).join(',')),
                isExpanded: true,
                itemHeight: null,
                decoration: InputDecoration(
                  labelText: tr(context, 'Select promo code'),
                ),
                items: offers
                    .where(
                      (offer) => !selected.any((p) => p['code'] == offer.code),
                    )
                    .map((offer) {
                      final reason = promoReason(
                        catalog,
                        cart,
                        offer.toJson(),
                        selected: selected,
                      );
                      final selectable =
                          reason == null ||
                          reason.contains('minimum order value');
                      return DropdownMenuItem<String>(
                        value: offer.code,
                        enabled: selectable,
                        child: Semantics(
                          enabled: selectable,
                          child: Padding(
                            padding: const EdgeInsets.symmetric(vertical: 10),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Text(
                                  '${offer.code} · ${offer.type == 'percent' ? '${offer.value / 100} %' : formatMoney(context, offer.value, catalog.settings.currency)}',
                                  style: TextStyle(
                                    fontWeight: FontWeight.w600,
                                    color: selectable ? null : mutedOf(context),
                                  ),
                                ),
                                if (reason != null)
                                  Padding(
                                    padding: const EdgeInsets.only(top: 5),
                                    child: Text(
                                      reason.contains('minimum order value')
                                          ? '${tr(context, 'Minimum order value')}: ${formatMoney(context, offer.minimum, catalog.settings.currency)}'
                                          : tr(context, reason),
                                      style: TextStyle(
                                        color: mutedOf(context),
                                        fontSize: 14,
                                      ),
                                      maxLines: 3,
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ),
                              ],
                            ),
                          ),
                        ),
                      );
                    })
                    .toList(),
                onChanged: busy
                    ? null
                    : (code) {
                        if (code != null) {
                          setState(() {
                            selected = [
                              ...selected,
                              offers
                                  .firstWhere((offer) => offer.code == code)
                                  .toJson(),
                            ];
                            error = null;
                          });
                        }
                      },
              ),
              if (offers.isEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 16),
                  child: Text(
                    tr(context, 'No active promo codes are available.'),
                  ),
                ),
              if (selected.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 20),
                  child: Wrap(
                    spacing: 10,
                    runSpacing: 10,
                    children: [
                      for (final offer in selected)
                        InputChip(
                          label: Text(offer['code'] as String),
                          onDeleted: busy || offer['automatic'] == true
                              ? null
                              : () => setState(() => selected.remove(offer)),
                        ),
                    ],
                  ),
                ),
              if (selected.length > 1)
                Padding(
                  padding: const EdgeInsets.only(top: 16),
                  child: Text(
                    tr(
                      context,
                      'Promo codes are applied from top to bottom to the remaining eligible amount.',
                    ),
                  ),
                ),
              if (error != null)
                Padding(
                  padding: const EdgeInsets.only(top: 16),
                  child: Text(
                    tr(context, error!),
                    style: TextStyle(
                      color: Theme.of(context).colorScheme.error,
                    ),
                  ),
                ),
              if (busy) const LinearProgressIndicator(),
            ],
          ),
        ),
      ),
      actions: [
        TextButton(
          onPressed: busy ? null : () => Navigator.pop(context),
          child: Text(tr(context, 'Cancel')),
        ),
        FilledButton(
          onPressed: busy ? null : apply,
          child: Text(tr(context, 'Apply')),
        ),
      ],
    );
  }
}
