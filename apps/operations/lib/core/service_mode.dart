import 'package:material_ui/material_ui.dart';

import 'models.dart';
import 'l10n.dart';
import 'theme.dart';

bool optionMethodAllowed(Product product, ProductOption option, String? mode) =>
    methodAllowed(product.serviceModes, mode) &&
    (product.serviceModes?.length == 1 ||
        methodAllowed(option.serviceModes, mode));
List<String> configurationMethods(Product product, Iterable<String> ids) =>
    ['dine-in', 'takeaway']
        .where(
          (mode) =>
              methodAllowed(product.serviceModes, mode) &&
              product.groups
                  .expand((g) => g.options)
                  .where((o) => ids.contains(o.id))
                  .every((o) => optionMethodAllowed(product, o, mode)),
        )
        .toList();

class MethodBadge extends StatelessWidget {
  final List<String>? modes;
  const MethodBadge({super.key, this.modes});
  @override
  Widget build(BuildContext context) {
    if (modes?.length != 1) return const SizedBox.shrink();
    final takeaway = modes!.first == 'takeaway';
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 6),
      margin: const EdgeInsets.symmetric(vertical: 4),
      decoration: BoxDecoration(
        color: softTint(context, const Color(0xffeee6fb)),
        border: Border.all(color: const Color(0xffb5a0cf)),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            takeaway ? Icons.shopping_bag_outlined : Icons.coffee_outlined,
            size: 15,
            color: tintText(context, const Color(0xff65507f)),
          ),
          const SizedBox(width: 5),
          Flexible(
            child: Text(
              tr(context, takeaway ? 'Takeaway only' : 'For here only'),
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
                color: tintText(context, const Color(0xff65507f)),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
