import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:uuid/uuid.dart';
import '../../core/browser.dart';
import '../../core/l10n.dart';
import '../../core/models.dart';
import '../../core/session_cubit.dart';
import '../../core/theme.dart';
import '../cart/cart_bloc.dart';

class PosScreen extends StatefulWidget {
  const PosScreen({super.key});
  @override
  State<PosScreen> createState() => _PosScreenState();
}

class _PosScreenState extends State<PosScreen> {
  String category = 'all', search = '';
  bool availabilityMode = false;
  final Set<String> saving = {};
  Future<void> toggleAvailability(Product product) async {
    if (saving.contains(product.id)) return;
    setState(() => saving.add(product.id));
    try {
      await context.read<SessionCubit>().availability(
        product,
        !product.available,
      );
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(error.toString())));
      }
    } finally {
      if (mounted) setState(() => saving.remove(product.id));
    }
  }

  @override
  Widget build(BuildContext context) {
    final catalog = context.select<SessionCubit, Catalog?>(
      (c) => c.state.catalog,
    );
    if (catalog == null) {
      return const Center(child: CircularProgressIndicator());
    }
    final products =
        catalog.products
            .where(
              (p) =>
                  !p.archived &&
                  (category == 'all' || category == p.categoryId) &&
                  '${p.name} ${p.description}'.toLowerCase().contains(
                    search.toLowerCase(),
                  ),
            )
            .toList()
          ..sort((a, b) => a.sort.compareTo(b.sort));
    final menu = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(26, 25, 26, 17),
          child: Row(
            children: [
              Expanded(
                child: TextField(
                  onChanged: (value) => setState(() => search = value),
                  decoration: InputDecoration(
                    prefixIcon: const Icon(Icons.search),
                    hintText: tr(context, 'Search menu'),
                  ),
                ),
              ),
              const SizedBox(width: 12),
              FilterChip(
                selected: availabilityMode,
                label: Text(tr(context, 'Availability')),
                avatar: const Icon(Icons.inventory_2_outlined, size: 18),
                onSelected: (value) => setState(() => availabilityMode = value),
              ),
            ],
          ),
        ),
        SizedBox(
          height: 55,
          child: ListView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 26),
            children: [
              for (final item in [
                ('all', tr(context, 'All'), '#e4ebd9'),
                ...catalog.categories.map((c) => (c.id, c.name, c.color)),
              ])
                Padding(
                  padding: const EdgeInsets.only(right: 9),
                  child: ChoiceChip(
                    label: Text(item.$2),
                    selected: category == item.$1,
                    backgroundColor: productColor(item.$3),
                    selectedColor: productColor(item.$3),
                    labelStyle: const TextStyle(color: ink),
                    side: BorderSide(
                      color: category == item.$1 ? ink : Colors.transparent,
                      width: 2,
                    ),
                    showCheckmark: false,
                    onSelected: (_) => setState(() => category = item.$1),
                    padding: const EdgeInsets.symmetric(
                      vertical: 12,
                      horizontal: 9,
                    ),
                  ),
                ),
            ],
          ),
        ),
        if (availabilityMode)
          Padding(
            padding: const EdgeInsets.fromLTRB(26, 10, 26, 0),
            child: Text(
              tr(context, 'Tap a product to change availability.'),
              style: const TextStyle(color: muted, fontSize: 14),
            ),
          ),
        Expanded(
          child: GridView.builder(
            padding: const EdgeInsets.all(26),
            gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
              maxCrossAxisExtent: 230,
              childAspectRatio: 1.1,
              crossAxisSpacing: 12,
              mainAxisSpacing: 12,
            ),
            itemCount: products.length,
            itemBuilder: (context, index) {
              final product = products[index];
              final VoidCallback? chooseProduct = saving.contains(product.id)
                  ? null
                  : availabilityMode
                  ? () => toggleAvailability(product)
                  : !product.available || context.read<CartBloc>().state.locked
                  ? null
                  : () => showDialog<void>(
                      context: context,
                      builder: (dialogContext) => BlocProvider.value(
                        value: context.read<CartBloc>(),
                        child: ProductDialog(
                          product: product,
                          catalog: catalog,
                        ),
                      ),
                    );
              return Semantics(
                onTap: chooseProduct,
                enabled: chooseProduct != null,
                button: true,
                excludeSemantics: true,
                label: product.name,
                child: Material(
                  color: product.available
                      ? Colors.white
                      : const Color(0xffffeeea),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(8),
                    side: BorderSide(
                      color: product.available ? line : const Color(0xffe2b0a7),
                    ),
                  ),
                  clipBehavior: Clip.antiAlias,
                  child: InkWell(
                    onTap: chooseProduct,
                    child: Opacity(
                      opacity: saving.contains(product.id) ? .6 : 1,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Expanded(
                            child: product.image.isEmpty
                                ? ProductPlaceholder(
                                    color: productColor(product.color),
                                  )
                                : Image.network(
                                    Uri.base.resolve(product.image).toString(),
                                    width: double.infinity,
                                    fit: BoxFit.cover,
                                    errorBuilder: (_, error, stack) =>
                                        ProductPlaceholder(
                                          color: productColor(product.color),
                                        ),
                                  ),
                          ),
                          Padding(
                            padding: const EdgeInsets.all(14),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  product.name,
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w600,
                                    fontSize: 16,
                                  ),
                                  maxLines: 1,
                                ),
                                const SizedBox(height: 6),
                                Text(
                                  product.available
                                      ? (catalog.settings.pricesEnabled
                                            ? formatMoney(
                                                context,
                                                product.price,
                                                catalog.settings.currency,
                                              )
                                            : product.description)
                                      : tr(context, 'Not available'),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    color: product.available
                                        ? muted
                                        : const Color(0xff963c31),
                                    fontWeight: product.available
                                        ? FontWeight.normal
                                        : FontWeight.w600,
                                    fontSize: 16,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              );
            },
          ),
        ),
      ],
    );
    return LayoutBuilder(
      builder: (context, constraints) {
        if (constraints.maxWidth < 700) {
          return Column(
            children: [
              Expanded(child: menu),
              SizedBox(
                height: 75,
                child: CartSummary(catalog: catalog, compact: true),
              ),
            ],
          );
        }
        return Row(
          children: [
            Expanded(child: menu),
            SizedBox(width: 335, child: CartSummary(catalog: catalog)),
          ],
        );
      },
    );
  }
}

class ProductDialog extends StatefulWidget {
  final Product product;
  final Catalog catalog;
  const ProductDialog({
    super.key,
    required this.product,
    required this.catalog,
  });
  @override
  State<ProductDialog> createState() => _ProductDialogState();
}

class _ProductDialogState extends State<ProductDialog> {
  final selected = <String>{};
  final note = TextEditingController();
  int quantity = 1;
  @override
  void initState() {
    super.initState();
    selected.addAll(
      widget.product.groups
          .expand((g) => g.options)
          .where((o) => o.defaultActive == true)
          .map((o) => o.id),
    );
  }

  @override
  void dispose() {
    note.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final product = widget.product, settings = widget.catalog.settings;
    final valid = product.groups.every((g) {
      final n = g.options.where((o) => selected.contains(o.id)).length;
      return n >= g.min && n <= g.max;
    });
    final price =
        (product.price +
            product.groups
                .expand((g) => g.options)
                .where((o) => selected.contains(o.id))
                .fold<int>(0, (sum, o) => sum + o.price)) *
        quantity;
    return Dialog(
      clipBehavior: Clip.antiAlias,
      child: ConstrainedBox(
        constraints: BoxConstraints(
          maxWidth: 580,
          maxHeight: MediaQuery.sizeOf(context).height * .9,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(24, 16, 12, 10),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      product.name,
                      style: Theme.of(context).textTheme.headlineSmall,
                    ),
                  ),
                  IconButton(
                    onPressed: () => Navigator.pop(context),
                    icon: const Icon(Icons.close),
                    tooltip: tr(context, 'Close'),
                  ),
                ],
              ),
            ),
            Flexible(
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(24, 0, 24, 16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    SizedBox(
                      height: product.image.isEmpty ? 92 : 170,
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(8),
                        child: product.image.isEmpty
                            ? ProductPlaceholder(
                                color: productColor(product.color),
                              )
                            : Image.network(
                                Uri.base.resolve(product.image).toString(),
                                fit: BoxFit.cover,
                                errorBuilder: (_, error, stack) =>
                                    ProductPlaceholder(
                                      color: productColor(product.color),
                                    ),
                              ),
                      ),
                    ),
                    if (product.description.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 16),
                        child: Text(
                          product.description,
                          style: const TextStyle(color: muted, height: 1.5),
                        ),
                      ),
                    for (final group in product.groups) ...[
                      const SizedBox(height: 20),
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              group.name,
                              style: const TextStyle(
                                fontWeight: FontWeight.w600,
                                fontSize: 17,
                              ),
                            ),
                          ),
                          Text(
                            '${tr(context, group.min > 0 ? 'Required' : 'Optional')} · ${group.min}–${group.max}',
                            style: const TextStyle(fontSize: 13, color: muted),
                          ),
                        ],
                      ),
                      const SizedBox(height: 10),
                      for (final option in group.options)
                        Builder(
                          builder: (context) {
                            final checked = selected.contains(option.id);
                            final limit =
                                group.options
                                    .where((o) => selected.contains(o.id))
                                    .length >=
                                group.max;
                            final enabled = checked || !limit || group.max == 1;
                            return Padding(
                              padding: const EdgeInsets.only(bottom: 8),
                              child: Semantics(
                                checked: checked,
                                inMutuallyExclusiveGroup: group.max == 1,
                                enabled: enabled,
                                child: Material(
                                  color: checked
                                      ? Theme.of(context).colorScheme.primary
                                            .withValues(alpha: .06)
                                      : Colors.white,
                                  shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(8),
                                    side: BorderSide(
                                      color: checked
                                          ? Theme.of(
                                              context,
                                            ).colorScheme.primary
                                          : line,
                                    ),
                                  ),
                                  child: InkWell(
                                    borderRadius: BorderRadius.circular(8),
                                    onTap: !enabled
                                        ? null
                                        : () => setState(() {
                                            if (checked) {
                                              selected.remove(option.id);
                                            } else {
                                              if (group.max == 1) {
                                                selected.removeAll(
                                                  group.options.map(
                                                    (o) => o.id,
                                                  ),
                                                );
                                              }
                                              selected.add(option.id);
                                            }
                                          }),
                                    child: Padding(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 14,
                                        vertical: 15,
                                      ),
                                      child: Row(
                                        children: [
                                          ExcludeSemantics(
                                            child: Icon(
                                              group.max == 1
                                                  ? (checked
                                                        ? Icons
                                                              .radio_button_checked
                                                        : Icons
                                                              .radio_button_unchecked)
                                                  : (checked
                                                        ? Icons.check_box
                                                        : Icons
                                                              .check_box_outline_blank),
                                              color: checked
                                                  ? Theme.of(
                                                      context,
                                                    ).colorScheme.primary
                                                  : muted,
                                              size: 23,
                                            ),
                                          ),
                                          const SizedBox(width: 12),
                                          Expanded(
                                            child: Text(
                                              option.name,
                                              style: TextStyle(
                                                color: enabled ? ink : muted,
                                              ),
                                            ),
                                          ),
                                          if (settings.pricesEnabled &&
                                              option.price > 0)
                                            Text(
                                              '+ ${formatMoney(context, option.price, settings.currency)}',
                                              style: const TextStyle(
                                                color: muted,
                                                fontSize: 14,
                                              ),
                                            ),
                                        ],
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                            );
                          },
                        ),
                    ],
                    const SizedBox(height: 20),
                    TextField(
                      controller: note,
                      maxLength: 300,
                      minLines: 2,
                      maxLines: 3,
                      decoration: InputDecoration(
                        labelText: tr(context, 'Note'),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            Container(
              padding: const EdgeInsets.all(20),
              decoration: const BoxDecoration(
                color: Colors.white,
                border: Border(top: BorderSide(color: line)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (settings.pricesEnabled)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text(tr(context, 'Total')),
                          Text(
                            formatMoney(context, price, settings.currency),
                            style: const TextStyle(
                              fontSize: 22,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ],
                      ),
                    ),
                  Row(
                    children: [
                      IconButton(
                        onPressed: quantity > 1
                            ? () => setState(() => quantity--)
                            : null,
                        tooltip: tr(context, 'Decrease quantity'),
                        icon: const Icon(Icons.remove),
                      ),
                      SizedBox(
                        width: 28,
                        child: Text(
                          '$quantity',
                          textAlign: TextAlign.center,
                          style: const TextStyle(fontWeight: FontWeight.w600),
                        ),
                      ),
                      IconButton(
                        onPressed: quantity < 20
                            ? () => setState(() => quantity++)
                            : null,
                        tooltip: tr(context, 'Increase quantity'),
                        icon: const Icon(Icons.add),
                      ),
                      const SizedBox(width: 16),
                      Expanded(
                        child: FilledButton(
                          onPressed: !valid
                              ? null
                              : () {
                                  context.read<CartBloc>().add(
                                    AddLine(
                                      CartLine(
                                        id: const Uuid().v4(),
                                        product: product,
                                        quantity: quantity,
                                        optionIds: List.unmodifiable(selected),
                                        note: note.text,
                                      ),
                                    ),
                                  );
                                  Navigator.pop(context);
                                },
                          child: Text(tr(context, 'Add to order')),
                        ),
                      ),
                    ],
                  ),
                  if (!valid)
                    Padding(
                      padding: const EdgeInsets.only(top: 10),
                      child: Text(
                        tr(context, 'Choose the required options.'),
                        style: const TextStyle(color: muted, fontSize: 13),
                      ),
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class CartSummary extends StatelessWidget {
  final Catalog catalog;
  final bool compact;
  const CartSummary({super.key, required this.catalog, this.compact = false});
  @override
  Widget build(BuildContext context) => BlocBuilder<CartBloc, CartState>(
    builder: (context, state) {
      if (compact) {
        return Container(
          color: green,
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: Row(
            children: [
              Expanded(
                child: Text(
                  '${tr(context, 'Your order')} · ${state.count}',
                  style: const TextStyle(color: Colors.white, fontSize: 17),
                ),
              ),
              FilledButton.tonal(
                onPressed: () => showDialog<void>(
                  context: context,
                  builder: (ctx) => BlocProvider.value(
                    value: context.read<CartBloc>(),
                    child: Dialog(
                      child: SizedBox(
                        width: 400,
                        height: 650,
                        child: CartSummary(catalog: catalog),
                      ),
                    ),
                  ),
                ),
                child: const Icon(Icons.arrow_forward),
              ),
            ],
          ),
        );
      }
      final bloc = context.read<CartBloc>();
      final invalid = state.lines.any((l) {
        final products = catalog.products.where((p) => p.id == l.product.id);
        if (products.isEmpty || !products.first.available) return true;
        return products.first.groups.any((g) {
          final n = g.options.where((o) => l.optionIds.contains(o.id)).length;
          return n < g.min || n > g.max;
        });
      });
      return Container(
        decoration: const BoxDecoration(
          color: Colors.white,
          border: Border(left: BorderSide(color: line)),
        ),
        padding: const EdgeInsets.all(23),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    tr(context, 'Your order'),
                    style: Theme.of(context).textTheme.headlineSmall,
                  ),
                ),
                Badge(
                  label: Text('${state.count}'),
                  child: const Icon(Icons.shopping_bag_outlined),
                ),
              ],
            ),
            const SizedBox(height: 22),
            if (state.receiptId != null)
              Container(
                padding: const EdgeInsets.all(15),
                decoration: BoxDecoration(
                  color: const Color(0xffe1ead9),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${tr(context, 'Order sent')} #${state.orderNumber}',
                      style: const TextStyle(fontWeight: FontWeight.bold),
                    ),
                    TextButton(
                      onPressed: () => openReceipt(state.receiptId!),
                      child: Text(tr(context, 'Open receipt')),
                    ),
                  ],
                ),
              ),
            Expanded(
              child: state.lines.isEmpty
                  ? Center(
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(
                            Icons.coffee_outlined,
                            size: 45,
                            color: muted,
                          ),
                          const SizedBox(height: 18),
                          Text(
                            tr(context, 'No items yet.'),
                            textAlign: TextAlign.center,
                          ),
                          const SizedBox(height: 10),
                          Text(
                            tr(context, 'Choose an item to start an order.'),
                            textAlign: TextAlign.center,
                            style: const TextStyle(fontSize: 14, color: muted),
                          ),
                        ],
                      ),
                    )
                  : ListView(
                      children: [
                        for (final item in state.lines)
                          Container(
                            padding: const EdgeInsets.symmetric(vertical: 14),
                            decoration: const BoxDecoration(
                              border: Border(bottom: BorderSide(color: line)),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Expanded(
                                      child: Text(
                                        item.product.name,
                                        style: const TextStyle(
                                          fontWeight: FontWeight.w600,
                                        ),
                                      ),
                                    ),
                                    IconButton(
                                      onPressed: state.locked
                                          ? null
                                          : () => bloc.add(
                                              SetQuantity(item.id, 0),
                                            ),
                                      icon: const Icon(Icons.close, size: 18),
                                    ),
                                  ],
                                ),
                                Text(
                                  item.product.groups
                                      .expand((g) => g.options)
                                      .where(
                                        (o) => item.optionIds.contains(o.id),
                                      )
                                      .map((o) => o.name)
                                      .join(' · '),
                                  style: const TextStyle(
                                    fontSize: 13,
                                    color: muted,
                                  ),
                                ),
                                if (item.note.isNotEmpty)
                                  Text(
                                    item.note,
                                    style: const TextStyle(fontSize: 14),
                                  ),
                                Row(
                                  children: [
                                    IconButton(
                                      onPressed: state.locked
                                          ? null
                                          : () => bloc.add(
                                              SetQuantity(
                                                item.id,
                                                item.quantity - 1,
                                              ),
                                            ),
                                      icon: const Icon(Icons.remove, size: 17),
                                    ),
                                    Text('${item.quantity}'),
                                    IconButton(
                                      onPressed:
                                          state.locked || item.quantity >= 20
                                          ? null
                                          : () => bloc.add(
                                              SetQuantity(
                                                item.id,
                                                item.quantity + 1,
                                              ),
                                            ),
                                      icon: const Icon(Icons.add, size: 17),
                                    ),
                                    const Spacer(),
                                    if (catalog.settings.pricesEnabled)
                                      Text(
                                        formatMoney(
                                          context,
                                          item.unitPrice * item.quantity,
                                          catalog.settings.currency,
                                        ),
                                        style: const TextStyle(fontSize: 14),
                                      ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                      ],
                    ),
            ),
            if (state.lines.isNotEmpty) ...[
              const SizedBox(height: 14),
              TextFormField(
                key: ValueKey('note-${state.receiptId}'),
                initialValue: state.note,
                enabled: !state.locked,
                maxLength: 500,
                maxLines: 2,
                decoration: InputDecoration(
                  labelText: tr(context, 'Order note'),
                  counterText: '',
                ),
                onChanged: (value) => bloc.add(SetNote(value)),
              ),
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 20),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      tr(
                        context,
                        catalog.settings.pricesEnabled
                            ? 'Total'
                            : 'Free of charge',
                      ),
                    ),
                    if (catalog.settings.pricesEnabled)
                      Text(
                        formatMoney(
                          context,
                          state.total,
                          catalog.settings.currency,
                        ),
                        style: const TextStyle(
                          fontSize: 22,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                  ],
                ),
              ),
              if (state.error != null)
                Container(
                  padding: const EdgeInsets.all(12),
                  margin: const EdgeInsets.only(bottom: 12),
                  color: const Color(0xffffebe0),
                  child: Column(
                    children: [
                      Text(
                        state.pending != null
                            ? tr(
                                context,
                                'Your order may have arrived. Retry to check it safely.',
                              )
                            : state.error!,
                        style: const TextStyle(
                          fontSize: 14,
                          color: Color(0xff954d33),
                        ),
                      ),
                      if (state.pending == null)
                        TextButton(
                          onPressed: () => bloc.add(ReviewCatalog(catalog)),
                          child: Text(tr(context, 'Update cart')),
                        ),
                    ],
                  ),
                ),
              SizedBox(
                width: double.infinity,
                child: FilledButton(
                  onPressed: state.busy || (state.pending == null && invalid)
                      ? null
                      : () => bloc.add(SubmitCart()),
                  child: state.busy
                      ? const SizedBox(
                          height: 20,
                          width: 20,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: Colors.white,
                          ),
                        )
                      : Text(
                          tr(
                            context,
                            state.pending != null
                                ? 'Check order again'
                                : 'Send to bar',
                          ),
                        ),
                ),
              ),
            ],
          ],
        ),
      );
    },
  );
}
