import 'promo_eligibility.dart';
import 'promo_dialog.dart';

import 'package:material_ui/material_ui.dart';

import 'dart:math' as math;

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:uuid/uuid.dart';

import '../../core/order_links.dart';
import '../../core/accessible_controls.dart';
import '../../core/backend.dart';
import '../../core/l10n.dart';
import '../../core/models.dart';
import '../../core/service_mode.dart';
import '../../core/session_cubit.dart';
import '../../core/theme.dart';
import '../../core/food_information.dart';
import '../cart/cart_bloc.dart';
import 'availability_dialog.dart';
import 'discount_dialog.dart';

class PosScreen extends StatefulWidget {
  const PosScreen({super.key});
  @override
  State<PosScreen> createState() => _PosScreenState();
}

class _PosScreenState extends State<PosScreen> {
  Catalog? _promotionCatalog;
  String category = 'all', search = '';
  bool availabilityMode = false;
  final Set<String> saving = {};
  Future<void> toggleAvailability(Product product) async {
    if (saving.contains(product.id)) return;
    setState(() => saving.add(product.id));
    try {
      await context.read<SessionCubit>().availability(
        product,
        !product.isAvailable,
      );
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(error.toString())));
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
    if (!identical(_promotionCatalog, catalog)) {
      _promotionCatalog = catalog;
      context.read<CartBloc>().add(SyncPromotions(catalog));
    }
    final appearance = catalog.settings.appearance.pos;
    final phone = MediaQuery.sizeOf(context).width < 700;
    final menuPadding = phone ? 14.0 : 26.0;
    final menuMethod = catalog.settings.orderMethodsEnabled
        ? context.select<CartBloc, String>((bloc) => bloc.state.serviceMode)
        : null;
    final orderingOpen =
        context.watch<SessionCubit>().state.ordering?.isOpen ??
        catalog.ordering?.isOpen ??
        catalog.settings.isOpen;
    final products =
        catalog.products
            .where(
              (p) =>
                  !p.archived &&
                  (!appearance.showCategoryFilter ||
                      category == 'all' ||
                      category == p.categoryId) &&
                  (!appearance.showSearch ||
                      '${p.name} ${p.description}'.toLowerCase().contains(
                        search.toLowerCase(),
                      )),
            )
            .toList()
          ..sort((a, b) => a.sort.compareTo(b.sort));
    final menu = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (!orderingOpen)
          Container(
            width: double.infinity,
            margin: const EdgeInsets.fromLTRB(26, 18, 26, 0),
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: const Color(0xfffff2cf),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Icon(
                  Icons.pause_circle_outline,
                  color: Color(0xff6a4b11),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    tr(
                      context,
                      'Guest ordering is paused. POS orders are still possible and need an extra confirmation.',
                    ),
                    style: const TextStyle(
                      color: Color(0xff6a4b11),
                      height: 1.4,
                    ),
                  ),
                ),
              ],
            ),
          ),
        Padding(
          padding: EdgeInsets.fromLTRB(menuPadding, 25, menuPadding, 17),
          child: Row(
            children: [
              Expanded(
                child: appearance.showSearch
                    ? SizedBox(
                        height: 52,
                        child: TextField(
                          onChanged: (value) => setState(() => search = value),
                          decoration: InputDecoration(
                            prefixIcon: const Icon(Icons.search),
                            prefixIconConstraints: const BoxConstraints(
                              minWidth: 48,
                              minHeight: 52,
                            ),
                            hintText: tr(context, 'Search menu'),
                          ),
                        ),
                      )
                    : Text(
                        tr(context, 'Products'),
                        style: Theme.of(context).textTheme.titleLarge,
                      ),
              ),
              const SizedBox(width: 12),
              Tooltip(
                message: tr(context, 'Availability'),
                excludeFromSemantics: true,
                child: SizedBox(
                  height: 52,
                  child: OutlinedButton(
                    style: OutlinedButton.styleFrom(
                      backgroundColor: availabilityMode
                          ? Theme.of(context).colorScheme.primaryContainer
                          : null,
                      foregroundColor: availabilityMode
                          ? Theme.of(context).colorScheme.onPrimaryContainer
                          : null,
                    ),
                    child: phone
                        ? Semantics(
                            label: tr(context, 'Availability'),
                            child: const Icon(
                              Icons.inventory_2_outlined,
                              size: 22,
                            ),
                          )
                        : Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Icon(Icons.inventory_2_outlined, size: 18),
                              const SizedBox(width: 8),
                              Text(tr(context, 'Availability')),
                            ],
                          ),
                    onPressed: () =>
                        setState(() => availabilityMode = !availabilityMode),
                  ),
                ),
              ),
            ],
          ),
        ),
        if (appearance.showCategoryFilter)
          SizedBox(
            height: 55,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: EdgeInsets.symmetric(horizontal: menuPadding),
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
                      backgroundColor: appearance.categoryColors
                          ? productColor(item.$3)
                          : surfaceOf(context),
                      selectedColor: appearance.categoryColors
                          ? productColor(item.$3)
                          : Theme.of(context).colorScheme.primaryContainer,
                      labelStyle: TextStyle(
                        color: appearance.categoryColors ? ink : inkOf(context),
                      ),
                      side: BorderSide(
                        color: category == item.$1
                            ? inkOf(context)
                            : Colors.transparent,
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
            child: Wrap(
              spacing: 16,
              runSpacing: 12,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Text(
                  tr(context, 'Tap a product to change availability.'),
                  style: TextStyle(color: mutedOf(context), fontSize: 14),
                ),
                OutlinedButton.icon(
                  onPressed: () => showDialog(
                    context: context,
                    builder: (_) => const CategoryAvailabilityDialog(),
                  ),
                  icon: const Icon(Icons.category_outlined),
                  label: Text(tr(context, 'Categories')),
                ),
              ],
            ),
          ),
        Expanded(
          child: LayoutBuilder(
            builder: (context, constraints) => GridView.builder(
              padding: EdgeInsets.all(
                phone
                    ? 14
                    : appearance.density == 'compact'
                    ? 16
                    : 26,
              ),
              gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: math.min(
                  appearance.columns,
                  math.max(1, (constraints.maxWidth / 170).floor()),
                ),
                mainAxisExtent:
                    (appearance.showImages
                        ? (appearance.density == 'compact' ? 174 : 214)
                        : 142) +
                    ((catalog.promotions ?? []).any(
                          (offer) =>
                              offer.valid &&
                              (offer.productIds.isNotEmpty ||
                                  (offer.categoryIds?.isNotEmpty ?? false)),
                        )
                        ? 24
                        : 0),
                crossAxisSpacing: 12,
                mainAxisSpacing: 12,
              ),
              itemCount: products.length,
              itemBuilder: (context, index) {
                final product = products[index];
                final menuMethods = ['dine-in', 'takeaway']
                    .where(
                      (mode) =>
                          methodAllowed(product.serviceModes, mode) &&
                          product.groups.every(
                            (g) =>
                                g.options
                                    .where(
                                      (o) =>
                                          o.available != false &&
                                          optionMethodAllowed(product, o, mode),
                                    )
                                    .length >=
                                g.min,
                          ),
                    )
                    .toList();
                final methodMismatch =
                    menuMethod != null &&
                    menuMethods.isNotEmpty &&
                    !menuMethods.contains(menuMethod);
                final warningTone = !product.isAvailable
                    ? const Color(0xffffe2de)
                    : !product.isOrderable
                    ? const Color(0xfffff1cf)
                    : const Color(0xffeee6fb);
                final warningBorder = !product.isAvailable
                    ? const Color(0xffcc817a)
                    : !product.isOrderable
                    ? const Color(0xffc19b44)
                    : const Color(0xffa58aba);
                final VoidCallback? chooseProduct = saving.contains(product.id)
                    ? null
                    : availabilityMode
                    ? () => toggleAvailability(product)
                    : !product.isAvailable ||
                          context.read<CartBloc>().state.locked
                    ? null
                    : () => showDialog<void>(
                        context: context,
                        builder: (dialogContext) => BlocProvider.value(
                          value: context.read<CartBloc>(),
                          child: ProductDialog(
                            product: product,
                            serviceMode: catalog.settings.orderMethodsEnabled
                                ? context.read<CartBloc>().state.serviceMode
                                : null,
                            catalog: catalog,
                          ),
                        ),
                      );
                return Semantics(
                  onTap: chooseProduct,
                  enabled: chooseProduct != null,
                  button: true,
                  excludeSemantics: !availabilityMode,
                  label: product.name,
                  child: Material(
                    color: product.isOrderable && !methodMismatch
                        ? surfaceOf(context)
                        : softTint(context, warningTone),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(8),
                      side: BorderSide(
                        color: product.isOrderable && !methodMismatch
                            ? lineOf(context)
                            : warningBorder,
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
                            if (appearance.showImages)
                              Expanded(
                                child: product.image.isEmpty
                                    ? ProductPlaceholder(
                                        color: productColor(
                                          catalog.categories
                                                  .where(
                                                    (category) =>
                                                        category.id ==
                                                        product.categoryId,
                                                  )
                                                  .firstOrNull
                                                  ?.color ??
                                              product.color,
                                        ),
                                        accent: productColor(
                                          catalog.settings.accentColor,
                                        ),
                                        logo: catalog.settings.smallLogo,
                                      )
                                    : Image.network(
                                        backendOrigin
                                            .resolve(product.image)
                                            .toString(),
                                        width: double.infinity,
                                        fit: BoxFit.cover,
                                        errorBuilder: (_, error, stack) =>
                                            ProductPlaceholder(
                                              color: productColor(
                                                product.color,
                                              ),
                                              accent: productColor(
                                                catalog.settings.accentColor,
                                              ),
                                              logo: catalog.settings.smallLogo,
                                            ),
                                      ),
                              ),
                            Padding(
                              padding: const EdgeInsets.all(14),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Expanded(
                                        child: Text(
                                          product.name,
                                          style: const TextStyle(
                                            fontWeight: FontWeight.w600,
                                            fontSize: 16,
                                          ),
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                        ),
                                      ),
                                      if (availabilityMode &&
                                          product.groups.isNotEmpty)
                                        IconButton(
                                          tooltip: tr(
                                            context,
                                            'Option availability',
                                          ),
                                          icon: const Icon(
                                            Icons.tune,
                                            size: 20,
                                          ),
                                          onPressed: () => showDialog<void>(
                                            context: context,
                                            builder: (_) => BlocProvider.value(
                                              value: context
                                                  .read<SessionCubit>(),
                                              child: OptionAvailabilityDialog(
                                                productId: product.id,
                                              ),
                                            ),
                                          ),
                                        ),
                                    ],
                                  ),
                                  if (catalog.settings.pricesEnabled &&
                                      catalog.settings.promoCodesEnabled ==
                                          true &&
                                      (catalog.promotions ?? []).any(
                                        (offer) =>
                                            offer.valid &&
                                            promoMatchesProduct(offer, product),
                                      ))
                                    Padding(
                                      padding: const EdgeInsets.only(top: 6),
                                      child: Tooltip(
                                        message: (catalog.promotions ?? [])
                                            .where(
                                              (offer) =>
                                                  offer.valid &&
                                                  promoMatchesProduct(
                                                    offer,
                                                    product,
                                                  ),
                                            )
                                            .map((offer) => offer.code)
                                            .join(', '),
                                        child: Row(
                                          mainAxisSize: MainAxisSize.min,
                                          children: [
                                            Icon(
                                              Icons.percent,
                                              size: 14,
                                              color: Theme.of(context)
                                                  .colorScheme
                                                  .primary,
                                            ),
                                            const SizedBox(width: 5),
                                            Text(
                                              tr(context, 'Promo'),
                                              style: TextStyle(
                                                fontSize: 13,
                                                color: Theme.of(context)
                                                    .colorScheme
                                                    .primary,
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ),
                                  const SizedBox(height: 6),
                                  if (methodMismatch)
                                    MethodBadge(modes: menuMethods),
                                  if (!product.isOrderable ||
                                      (appearance.showPrices &&
                                          catalog.settings.pricesEnabled) ||
                                      appearance.showDescriptions)
                                    Text(
                                      product.isOrderable
                                          ? (catalog.settings.pricesEnabled &&
                                                    appearance.showPrices
                                                ? formatProductPrice(
                                                    context,
                                                    product.price,
                                                    catalog.settings.currency,
                                                  )
                                                : appearance.showDescriptions
                                                ? product.description
                                                : '')
                                          : tr(
                                              context,
                                              product.isAvailable
                                                  ? 'Outside ordering periods'
                                                  : 'Not available',
                                            ),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        color: product.isOrderable
                                            ? mutedOf(context)
                                            : tintText(
                                                context,
                                                product.isAvailable
                                                    ? const Color(0xff88651c)
                                                    : const Color(0xff963c31),
                                              ),
                                        fontWeight: product.isOrderable
                                            ? FontWeight.normal
                                            : FontWeight.w600,
                                        fontSize: 16,
                                      ),
                                    ),
                                  if (appearance.showDescriptions &&
                                      appearance.showPrices &&
                                      catalog.settings.pricesEnabled &&
                                      product.isOrderable &&
                                      product.description.isNotEmpty)
                                    Text(
                                      product.description,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        fontSize: 12,
                                        color: mutedOf(context),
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
        ),
      ],
    );
    return MediaQuery(
      data: MediaQuery.of(context).copyWith(
        textScaler: TextScaler.linear(
          MediaQuery.textScalerOf(context).scale(1) *
              appearance.textScale /
              100,
        ),
      ),
      child: LayoutBuilder(
        builder: (context, constraints) {
          if (constraints.maxWidth < 900) {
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
      ),
    );
  }
}

class ProductDialog extends StatefulWidget {
  final Product product;
  final Catalog catalog;
  final String? serviceMode;
  const ProductDialog({
    super.key,
    required this.product,
    required this.catalog,
    this.serviceMode,
  });
  @override
  State<ProductDialog> createState() => _ProductDialogState();
}

class _ProductDialogState extends State<ProductDialog> {
  final selected = <String>{};
  final disabledAutoPromos = <String>{};
  final note = TextEditingController();
  final detailsScroll = ScrollController();
  int quantity = 1;
  String? serviceMode;
  @override
  void initState() {
    super.initState();
    serviceMode = widget.serviceMode;
    selected.addAll(
      widget.product.groups
          .expand((g) => g.options)
          .where((o) => o.defaultActive == true && o.available != false)
          .map((o) => o.id),
    );
  }

  @override
  void dispose() {
    detailsScroll.dispose();
    note.dispose();
    super.dispose();
  }

  Future<bool> ensureMethod(List<String> allowed, String name) async {
    if (serviceMode == null || allowed.contains(serviceMode)) return true;
    final next = allowed.firstOrNull;
    final bloc = context.read<CartBloc>();
    final approved = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(tr(context, 'Order method conflict')),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(name),
            const SizedBox(height: 12),
            if (next != null) MethodBadge(modes: [next]),
            Text(
              tr(
                context,
                next == null
                    ? 'These options cannot share an order method. Change your selection.'
                    : 'This selection does not match the current order method. Change the method for this order?',
              ),
            ),
            if (next != null &&
                widget.product.groups
                    .expand((g) => g.options)
                    .where((o) => selected.contains(o.id))
                    .any(
                      (o) => !optionMethodAllowed(widget.product, o, next),
                    )) ...[
              const SizedBox(height: 12),
              Text(
                tr(
                  context,
                  'Incompatible options in this product will be deselected.',
                ),
              ),
            ],
            if (bloc.state.lines.isNotEmpty) ...[
              const SizedBox(height: 12),
              Text(
                tr(
                  context,
                  'Existing basket items will be checked against the new method.',
                ),
              ),
            ],
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: Text(tr(context, 'Cancel')),
          ),
          if (next != null)
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: Text(tr(context, 'Change order method')),
            ),
        ],
      ),
    );
    if (approved != true || !mounted || next == null) return false;
    setState(() => serviceMode = next);
    bloc.add(SetServiceMode(next));
    return true;
  }

  @override
  Widget build(BuildContext context) {
    final product = widget.product, settings = widget.catalog.settings;
    final cart = context.watch<CartBloc>().state;
    final alreadyOrdered = cart.lines
        .where((line) => line.product.id == product.id)
        .fold<int>(0, (n, line) => n + line.quantity);
    final limit = product.quantityLimit(
      methodsEnabled: settings.orderMethodsEnabled,
      mode: serviceMode,
    );
    final remaining = limit == null
        ? 20
        : (limit - alreadyOrdered).clamp(0, 20);
    final valid =
        selected.every(
          (id) => product.groups.any(
            (group) => group.options.any(
              (option) => option.id == id && option.available != false,
            ),
          ),
        ) &&
        product.groups.every((g) {
          final n = g.options.where((o) => selected.contains(o.id)).length;
          return n >= g.min && n <= g.max;
        });
    final price =
        (product.price +
                product.groups
                    .expand((g) => g.options)
                    .where((o) => selected.contains(o.id))
                    .fold<int>(0, (sum, o) => sum + o.price))
            .clamp(0, 100000000)
            .toInt() *
        quantity;
    final productOffers =
        (settings.pricesEnabled && settings.promoCodesEnabled == true
                ? widget.catalog.promotions ?? []
                : <CatalogDtoPromotionsItem>[])
            .where(
              (offer) => offer.valid && promoMatchesProduct(offer, product),
            )
            .toList();
    final candidate = CartLine(
      id: 'preview',
      product: product,
      quantity: quantity,
      optionIds: selected.toList(),
      note: note.text,
    );
    final previewLines = [...cart.lines, candidate];
    final autoPromos = <Map<String, dynamic>>[];
    for (final offer in productOffers) {
      if ((disabledAutoPromos.contains(offer.code) &&
              offer.automatic != true) ||
          cart.selectedPromos.any((p) => p['code'] == offer.code)) {
        continue;
      }
      if (promoReason(
            widget.catalog,
            cart,
            offer.toJson(),
            lines: previewLines,
            selected: [...cart.selectedPromos, ...autoPromos],
            mode: serviceMode,
          ) ==
          null) {
        autoPromos.add(offer.toJson());
      }
    }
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
              child: Scrollbar(
                controller: detailsScroll,
                thumbVisibility: true,
                child: SingleChildScrollView(
                  controller: detailsScroll,
                  primary: false,
                  physics: const ClampingScrollPhysics(),
                  keyboardDismissBehavior:
                      ScrollViewKeyboardDismissBehavior.onDrag,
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
                                  color: productColor(
                                    widget.catalog.categories
                                            .where(
                                              (category) =>
                                                  category.id ==
                                                  product.categoryId,
                                            )
                                            .firstOrNull
                                            ?.color ??
                                        product.color,
                                  ),
                                  accent: productColor(settings.accentColor),
                                  logo: settings.smallLogo,
                                )
                              : Image.network(
                                  backendOrigin
                                      .resolve(product.image)
                                      .toString(),
                                  fit: BoxFit.cover,
                                  errorBuilder: (_, error, stack) =>
                                      ProductPlaceholder(
                                        color: productColor(
                                          widget.catalog.categories
                                                  .where(
                                                    (category) =>
                                                        category.id ==
                                                        product.categoryId,
                                                  )
                                                  .firstOrNull
                                                  ?.color ??
                                              product.color,
                                        ),
                                        accent: productColor(
                                          settings.accentColor,
                                        ),
                                        logo: settings.smallLogo,
                                      ),
                                ),
                        ),
                      ),
                      if (product.description.isNotEmpty)
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 16),
                          child: Text(
                            product.description,
                            style: TextStyle(
                              color: mutedOf(context),
                              height: 1.5,
                            ),
                          ),
                        ),
                      if (settings.orderMethodsEnabled &&
                          product.serviceModes?.length == 1)
                        MethodBadge(modes: product.serviceModes),
                      if (serviceMode != null &&
                          !configurationMethods(
                            product,
                            selected,
                          ).contains(serviceMode))
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 12),
                          child: Text(
                            tr(
                              context,
                              'This configuration needs a different order method. You can change it when adding the product.',
                            ),
                            style: TextStyle(
                              color: tintText(context, const Color(0xff65507f)),
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                      FoodInformation(
                        tags: {
                          ...?product.tags,
                          ...product.groups
                              .expand((g) => g.options)
                              .where((o) => selected.contains(o.id))
                              .expand((o) => o.tags ?? <String>[]),
                        }.toList(),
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
                              style: TextStyle(
                                fontSize: 13,
                                color: mutedOf(context),
                              ),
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
                              final enabled =
                                  option.available != false &&
                                  (checked || !limit || group.max == 1);
                              return Padding(
                                padding: const EdgeInsets.only(bottom: 8),
                                child: Semantics(
                                  checked: checked,
                                  inMutuallyExclusiveGroup: group.max == 1,
                                  enabled: enabled,
                                  child: Material(
                                    color: option.available == false
                                        ? const Color(0xffffefec)
                                        : checked
                                        ? Theme.of(context).colorScheme.primary
                                              .withValues(alpha: .06)
                                        : surfaceOf(context),
                                    shape: RoundedRectangleBorder(
                                      borderRadius: BorderRadius.circular(8),
                                      side: BorderSide(
                                        color: checked
                                            ? Theme.of(context)
                                                  .colorScheme
                                                  .primary
                                            : line,
                                      ),
                                    ),
                                    child: InkWell(
                                      borderRadius: BorderRadius.circular(8),
                                      onTap: !enabled
                                          ? null
                                          : () async {
                                              if (checked) {
                                                setState(
                                                  () => selected.remove(
                                                    option.id,
                                                  ),
                                                );
                                                return;
                                              }
                                              final candidate = selected
                                                  .toSet();
                                              if (group.max == 1) {
                                                candidate.removeAll(
                                                  group.options.map(
                                                    (o) => o.id,
                                                  ),
                                                );
                                              }
                                              candidate.add(option.id);
                                              if (serviceMode != null &&
                                                  !optionMethodAllowed(
                                                    product,
                                                    option,
                                                    serviceMode,
                                                  )) {
                                                if (!await ensureMethod(
                                                  configurationMethods(
                                                    product,
                                                    [option.id],
                                                  ),
                                                  option.name,
                                                )) {
                                                  return;
                                                }
                                                candidate.removeWhere(
                                                  (id) => product.groups
                                                      .expand((g) => g.options)
                                                      .any(
                                                        (o) =>
                                                            o.id == id &&
                                                            !optionMethodAllowed(
                                                              product,
                                                              o,
                                                              serviceMode,
                                                            ),
                                                      ),
                                                );
                                              }
                                              if (mounted) {
                                                setState(
                                                  () => selected
                                                    ..clear()
                                                    ..addAll(candidate),
                                                );
                                              }
                                            },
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
                                                    ? Theme.of(context)
                                                          .colorScheme
                                                          .primary
                                                    : mutedOf(context),
                                                size: 23,
                                              ),
                                            ),
                                            const SizedBox(width: 12),
                                            Expanded(
                                              child: Column(
                                                crossAxisAlignment:
                                                    CrossAxisAlignment.start,
                                                children: [
                                                  Text(
                                                    option.available == false
                                                        ? '${option.name} · ${tr(context, 'Not available')}'
                                                        : option.name,
                                                    style: TextStyle(
                                                      color: enabled
                                                          ? inkOf(context)
                                                          : mutedOf(context),
                                                    ),
                                                  ),
                                                  if (settings
                                                          .orderMethodsEnabled &&
                                                      product
                                                              .serviceModes
                                                              ?.length !=
                                                          1 &&
                                                      option
                                                              .serviceModes
                                                              ?.length ==
                                                          1)
                                                    MethodBadge(
                                                      modes:
                                                          option.serviceModes,
                                                    ),
                                                  FoodInformation(
                                                    tags:
                                                        option.tags ?? const [],
                                                  ),
                                                ],
                                              ),
                                            ),
                                            if (settings.pricesEnabled &&
                                                option.price != 0)
                                              Text(
                                                '${option.price > 0 ? '+ ' : ''}${formatMoney(context, option.price, settings.currency)}',
                                                style: TextStyle(
                                                  color: mutedOf(context),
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
                      if (product.orderable == false) ...[
                        const SizedBox(height: 16),
                        Text(
                          tr(
                            context,
                            'This product is outside its ordering periods. Confirm the exception when submitting the order.',
                          ),
                        ),
                        TextButton(
                          onPressed: () => showDialog<void>(
                            context: context,
                            builder: (_) => ProductScheduleDialog(
                              product: product,
                              catalog: widget.catalog,
                            ),
                          ),
                          child: Text(tr(context, 'Ordering periods')),
                        ),
                      ],
                      if (productOffers.isNotEmpty) ...[
                        const SizedBox(height: 20),
                        Text(
                          tr(context, 'Product promo codes'),
                          style: const TextStyle(
                            fontSize: 17,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        for (final offer in productOffers)
                          Builder(
                            builder: (context) {
                              final alreadyApplied = cart.selectedPromos.any(
                                (p) => p['code'] == offer.code,
                              );
                              final reason = promoReason(
                                widget.catalog,
                                cart,
                                offer.toJson(),
                                lines: previewLines,
                                selected: [
                                  ...cart.selectedPromos,
                                  ...autoPromos.where(
                                    (p) => p['code'] != offer.code,
                                  ),
                                ],
                                mode: serviceMode,
                              );
                              return SwitchListTile.adaptive(
                                contentPadding: EdgeInsets.zero,
                                title: Text(offer.code),
                                subtitle: Text(
                                  tr(
                                    context,
                                    alreadyApplied
                                        ? 'Already applied to this order.'
                                        : reason ?? 'Apply this code when adding the product.',
                                  ),
                                ),
                                value:
                                    alreadyApplied ||
                                    autoPromos.any(
                                      (p) => p['code'] == offer.code,
                                    ),
                                onChanged:
                                    offer.automatic == true ||
                                        alreadyApplied ||
                                        reason != null
                                    ? null
                                    : (enabled) => setState(() {
                                        if (enabled) {
                                          disabledAutoPromos.remove(offer.code);
                                        } else {
                                          disabledAutoPromos.add(offer.code);
                                        }
                                      }),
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
            ),
            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                color: surfaceOf(context),
                border: Border(top: BorderSide(color: lineOf(context))),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (limit != null)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: Text(
                        '${tr(context, 'Maximum per order')}: $limit · ${tr(context, 'All configurations combined')}\n${tr(context, 'Already ordered')}: $alreadyOrdered',
                        style: TextStyle(
                          fontSize: 15,
                          color: quantity > remaining
                              ? Colors.red.shade700
                              : mutedOf(context),
                        ),
                      ),
                    ),
                  if (settings.pricesEnabled)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text(tr(context, 'Total')),
                          Text(
                            formatProductPrice(
                              context,
                              price,
                              settings.currency,
                            ),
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
                        onPressed: quantity < remaining
                            ? () => setState(() => quantity++)
                            : null,
                        tooltip: tr(context, 'Increase quantity'),
                        icon: const Icon(Icons.add),
                      ),
                      const SizedBox(width: 16),
                      Expanded(
                        child: FilledButton(
                          onPressed: !valid || quantity > remaining
                              ? null
                              : () async {
                                  if (!await ensureMethod(
                                        configurationMethods(product, selected),
                                        product.name,
                                      ) ||
                                      !context.mounted) {
                                    return;
                                  }
                                  final currentLines = context
                                      .read<CartBloc>()
                                      .state
                                      .lines;
                                  final nextLimit = product.quantityLimit(
                                    methodsEnabled:
                                        settings.orderMethodsEnabled,
                                    mode: serviceMode,
                                  );
                                  final totalQuantity = currentLines
                                      .where((l) => l.product.id == product.id)
                                      .fold<int>(
                                        quantity,
                                        (n, l) => n + l.quantity,
                                      );
                                  if (nextLimit != null &&
                                      totalQuantity > nextLimit) {
                                    ScaffoldMessenger.of(context).showSnackBar(
                                      SnackBar(
                                        content: Text(
                                          '${tr(context, 'Maximum per order')}: $nextLimit × ${product.name}',
                                        ),
                                      ),
                                    );
                                    return;
                                  }
                                  context.read<CartBloc>().add(
                                    AddLine(
                                      CartLine(
                                        id: const Uuid().v4(),
                                        product: product,
                                        quantity: quantity,
                                        optionIds: List.unmodifiable(selected),
                                        note: note.text,
                                      ),
                                      catalog: widget.catalog,
                                      promos: autoPromos,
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
                        style: TextStyle(color: mutedOf(context), fontSize: 13),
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
  final VoidCallback? close;
  const CartSummary({
    super.key,
    required this.catalog,
    this.compact = false,
    this.close,
  });
  @override
  Widget build(BuildContext context) => BlocBuilder<CartBloc, CartState>(
    builder: (context, state) {
      if (compact) {
        return Container(
          color: Theme.of(context).colorScheme.primary,
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: Row(
            children: [
              Expanded(
                child: Text(
                  '${tr(context, 'Order')} · ${state.count}',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: Theme.of(context).colorScheme.onPrimary,
                    fontSize: 17,
                  ),
                ),
              ),
              FilledButton.tonalIcon(
                onPressed: () => showDialog<void>(
                  context: context,
                  builder: (ctx) => BlocProvider.value(
                    value: context.read<CartBloc>(),
                    child: MediaQuery.sizeOf(ctx).width < 600
                        ? Dialog.fullscreen(
                            child: SafeArea(
                              child: CartSummary(
                                catalog: catalog,
                                close: () => Navigator.pop(ctx),
                              ),
                            ),
                          )
                        : Dialog(
                            child: SizedBox(
                              width: 560,
                              height: MediaQuery.sizeOf(ctx).height * .9,
                              child: CartSummary(
                                catalog: catalog,
                                close: () => Navigator.pop(ctx),
                              ),
                            ),
                          ),
                  ),
                ),
                icon: const Icon(Icons.arrow_forward),
                label: Text(tr(context, 'View order')),
              ),
            ],
          ),
        );
      }
      final bloc = context.read<CartBloc>();
      final manualDiscounts =
          catalog.settings.pricesEnabled && catalog.settings.discountsEnabled;
      final takeawayPercent =
          catalog.settings.pricesEnabled &&
              catalog.settings.orderMethodsEnabled &&
              catalog.settings.takeawayDiscountEnabled &&
              state.serviceMode ==
                  (catalog.settings.methodDiscountMode ?? 'takeaway')
          ? catalog.settings.takeawayDiscountPercent
          : 0;
      final promosEnabled =
          catalog.settings.pricesEnabled &&
          catalog.settings.promoCodesEnabled == true;
      final pricing = state.pricing(
        takeawayPercent: takeawayPercent,
        manual: manualDiscounts,
        promos: promosEnabled,
        methodsEnabled: catalog.settings.orderMethodsEnabled,
      );
      final takeawayAmount = pricing.takeawayAmount;
      final orderDiscountAmount = pricing.orderDiscount;
      List<String> lineMethods(CartLine line) => configurationMethods(
        catalog.products.where((p) => p.id == line.product.id).firstOrNull ??
            line.product,
        line.optionIds,
      );
      final methodConflicts = catalog.settings.orderMethodsEnabled
          ? state.lines
                .where((line) => !lineMethods(line).contains(state.serviceMode))
                .toList()
          : <CartLine>[];
      final quantityViolations = cartQuantityViolations(
        state.lines,
        methodsEnabled: catalog.settings.orderMethodsEnabled,
        mode: state.serviceMode,
        products: catalog.products,
      );
      final catalogChanged =
          state.pending == null &&
          state.lines.any((line) {
            final product = catalog.products
                .where((p) => p.id == line.product.id)
                .firstOrNull;
            return product == null ||
                product.version != line.product.version ||
                !product.isAvailable ||
                product.archived;
          });
      final invalid =
          !pricing.promoValid ||
          quantityViolations.isNotEmpty ||
          state.lines.any((l) {
            final products = catalog.products.where(
              (p) => p.id == l.product.id,
            );
            if (products.isEmpty ||
                !products.first.isAvailable ||
                products.first.archived ||
                (catalog.settings.orderMethodsEnabled &&
                    !methodAllowed(
                      products.first.serviceModes,
                      state.serviceMode,
                    ))) {
              return true;
            }
            return products.first.groups.any((g) {
              if (g.options.any(
                (o) =>
                    l.optionIds.contains(o.id) &&
                    (o.available == false ||
                        (catalog.settings.orderMethodsEnabled &&
                            !optionMethodAllowed(
                              products.first,
                              o,
                              state.serviceMode,
                            ))),
              )) {
                return true;
              }
              final n = g.options
                  .where((o) => l.optionIds.contains(o.id))
                  .length;
              return n < g.min || n > g.max;
            });
          });
      return Container(
        decoration: BoxDecoration(
          color: surfaceOf(context),
          border: Border(left: BorderSide(color: lineOf(context))),
        ),
        padding: const EdgeInsets.all(23),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (catalog.settings.orderMethodsEnabled) ...[
              SizedBox(
                width: double.infinity,
                child: SingleChoiceSegments<String>(
                  style: ButtonStyle(
                    shape: WidgetStatePropertyAll(
                      RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(8),
                      ),
                    ),
                  ),
                  segments: [
                    ButtonSegment(
                      value: 'dine-in',
                      label: Text(
                        tr(context, 'For here'),
                        maxLines: 1,
                        softWrap: false,
                      ),
                      icon: const Icon(Icons.coffee_outlined),
                    ),
                    ButtonSegment(
                      value: 'takeaway',
                      label: const Text('To Go', maxLines: 1, softWrap: false),
                      icon: const Icon(Icons.shopping_bag_outlined),
                    ),
                  ],
                  selected: {state.serviceMode},
                  onSelectionChanged: state.locked
                      ? null
                      : (values) => bloc.add(SetServiceMode(values.first)),
                ),
              ),
              const SizedBox(height: 18),
            ],
            Row(
              children: [
                Expanded(
                  child: Semantics(
                    container: true,
                    header: true,
                    child: Text(
                      tr(context, 'Order'),
                      style: Theme.of(context).textTheme.headlineSmall,
                    ),
                  ),
                ),
                Badge(
                  label: Text('${state.count}'),
                  child: const Icon(Icons.shopping_bag_outlined),
                ),
                if (close != null) ...[
                  const SizedBox(width: 8),
                  IconButton(
                    tooltip: tr(context, 'Close'),
                    onPressed: close,
                    icon: const Icon(Icons.close),
                  ),
                ],
              ],
            ),
            const SizedBox(height: 22),
            if (state.receiptId != null)
              Container(
                padding: const EdgeInsets.all(15),
                decoration: BoxDecoration(
                  color: softTint(context, const Color(0xffe1ead9)),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${tr(context, 'Order sent')} ${state.pickupCode ?? '#${state.orderNumber}'}',
                      style: const TextStyle(fontWeight: FontWeight.bold),
                    ),
                    TextButton(
                      onPressed: () => openOrderLink(
                        context,
                        state.receiptId!,
                        receipt: true,
                      ),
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
                          Icon(
                            Icons.coffee_outlined,
                            size: 45,
                            color: mutedOf(context),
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
                            style: TextStyle(
                              fontSize: 14,
                              color: mutedOf(context),
                            ),
                          ),
                        ],
                      ),
                    )
                  : ListView(
                      children: [
                        for (final item in state.lines)
                          Container(
                            padding: const EdgeInsets.symmetric(vertical: 14),
                            decoration: BoxDecoration(
                              color:
                                  methodConflicts.any(
                                        (line) => line.id == item.id,
                                      ) ||
                                      quantityViolations.any(
                                        (v) => v.product.id == item.product.id,
                                      )
                                  ? softTint(context, const Color(0xffeee6fb))
                                  : null,
                              border: Border(
                                bottom: BorderSide(color: lineOf(context)),
                              ),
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
                                  style: TextStyle(
                                    fontSize: 13,
                                    color: mutedOf(context),
                                  ),
                                ),
                                if (manualDiscounts && item.discount != null)
                                  Text(
                                    '${item.discount!['description'] == '' ? tr(context, 'Discount') : item.discount!['description']}: − ${formatMoney(context, cartDiscountAmount(item.unitPrice * item.quantity, item.discount), catalog.settings.currency)}',
                                    style: TextStyle(
                                      color: Theme.of(context)
                                          .colorScheme
                                          .primary,
                                      fontSize: 13,
                                    ),
                                  ),
                                if (catalog.settings.orderMethodsEnabled &&
                                    lineMethods(item).length == 1)
                                  MethodBadge(modes: lineMethods(item)),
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
                                          state.locked ||
                                              item.quantity >= 20 ||
                                              cartQuantityViolations(
                                                state.lines.map(
                                                  (l) => l.id == item.id
                                                      ? l.withQuantity(
                                                          l.quantity + 1,
                                                        )
                                                      : l,
                                                ),
                                                methodsEnabled: catalog
                                                    .settings
                                                    .orderMethodsEnabled,
                                                mode: state.serviceMode,
                                                products: catalog.products,
                                              ).any(
                                                (v) =>
                                                    v.product.id ==
                                                    item.product.id,
                                              )
                                          ? null
                                          : () => bloc.add(
                                              SetQuantity(
                                                item.id,
                                                item.quantity + 1,
                                                catalog: catalog,
                                              ),
                                            ),
                                      icon: const Icon(Icons.add, size: 17),
                                    ),
                                    const Spacer(),
                                    if (catalog.settings.pricesEnabled)
                                      Text(
                                        formatProductPrice(
                                          context,
                                          item.unitPrice * item.quantity -
                                              pricing.lineDiscounts[state.lines
                                                  .indexOf(item)],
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
              Row(
                mainAxisAlignment: MainAxisAlignment.end,
                children: [
                  if (manualDiscounts)
                    IconButton(
                      tooltip: tr(context, 'Discounts'),
                      icon: const Icon(Icons.percent),
                      onPressed: state.locked
                          ? null
                          : () => showCartDiscounts(
                              context,
                              bloc,
                              catalog.settings.currency,
                            ),
                    ),
                  if (promosEnabled || state.selectedPromos.isNotEmpty)
                    IconButton(
                      tooltip: tr(context, 'Promo codes'),
                      icon: Badge(
                        isLabelVisible: state.selectedPromos.isNotEmpty,
                        label: Text('${state.selectedPromos.length}'),
                        child: const Icon(Icons.local_offer_outlined),
                      ),
                      onPressed: state.locked
                          ? null
                          : () => showPromoCode(context, bloc, catalog),
                    ),
                ],
              ),
              for (final offer in state.selectedPromos)
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Row(
                    children: [
                      Expanded(child: Text(offer['code'] as String)),
                      Text(
                        '− ${formatMoney(context, pricing.promoAmounts[offer['code']] ?? 0, catalog.settings.currency)}',
                      ),
                    ],
                  ),
                ),
              for (final problem in pricing.problems)
                Builder(
                  builder: (context) {
                    final offer = state.selectedPromos
                        .where((p) => p['code'] == problem.code)
                        .firstOrNull;
                    final minimum = (offer?['minimum'] as num?)?.toInt() ?? 0;
                    final missing = (minimum - state.subtotal).clamp(
                      0,
                      minimum,
                    );
                    final isMinimum = problem.reason.contains(
                      'minimum order value',
                    );
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Text(
                            isMinimum
                                ? '${problem.code}: ${tr(context, 'Minimum order value')} ${formatMoney(context, minimum, catalog.settings.currency)} · ${tr(context, 'Remaining')}: ${formatMoney(context, missing, catalog.settings.currency)}'
                                : '${problem.code}: ${tr(context, problem.reason)}',
                            style: TextStyle(
                              color: pricing.promoValid
                                  ? mutedOf(context)
                                  : Theme.of(context).colorScheme.error,
                            ),
                          ),
                          if (isMinimum)
                            Padding(
                              padding: const EdgeInsets.only(top: 10),
                              child: LinearProgressIndicator(
                                value: minimum > 0
                                    ? (state.subtotal / minimum).clamp(0.0, 1.0)
                                    : 0,
                              ),
                            ),
                        ],
                      ),
                    );
                  },
                ),
              if (takeawayAmount > 0)
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        tr(
                          context,
                          state.serviceMode == 'dine-in'
                              ? 'Dine-in discount'
                              : 'Takeaway discount',
                        ),
                      ),
                      Text(
                        '− ${formatMoney(context, takeawayAmount, catalog.settings.currency)}',
                      ),
                    ],
                  ),
                ),
              if (orderDiscountAmount > 0)
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Expanded(
                        child: Text(
                          state.discount?['description'] == ''
                              ? tr(context, 'Order discount')
                              : state.discount?['description'] ??
                                    tr(context, 'Order discount'),
                        ),
                      ),
                      Text(
                        '− ${formatMoney(context, orderDiscountAmount, catalog.settings.currency)}',
                      ),
                    ],
                  ),
                ),
              TextFormField(
                key: ValueKey('note-${state.receiptId}'),
                initialValue: state.note,
                enabled: !state.locked,
                maxLength: 500,
                minLines: 1,
                maxLines: 3,
                decoration: InputDecoration(
                  labelText: tr(context, 'Order note'),
                  counterText: '',
                  isDense: true,
                  contentPadding: const EdgeInsets.symmetric(
                    horizontal: 14,
                    vertical: 12,
                  ),
                ),
                onChanged: (value) => bloc.add(SetNote(value)),
              ),
              if (catalog.settings.pricesEnabled)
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
                            state.totalWith(
                              takeawayPercent: takeawayPercent,
                              manual: manualDiscounts,
                              promos: promosEnabled,
                              methodsEnabled:
                                  catalog.settings.orderMethodsEnabled,
                            ),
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
              if (state.error != null || catalogChanged)
                Container(
                  padding: const EdgeInsets.all(12),
                  margin: const EdgeInsets.only(bottom: 12),
                  color: softTint(context, const Color(0xffffebe0)),
                  child: Column(
                    children: [
                      Text(
                        state.pending != null
                            ? tr(
                                context,
                                'Your order may have arrived. Retry to check it safely.',
                              )
                            : catalogChanged
                            ? tr(
                                context,
                                'The menu changed. Update and review your cart before ordering.',
                              )
                            : state.error!,
                        style: TextStyle(
                          fontSize: 14,
                          color: tintText(context, const Color(0xff954d33)),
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
              if (quantityViolations.isNotEmpty)
                Container(
                  width: double.infinity,
                  margin: const EdgeInsets.only(top: 14),
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: softTint(context, const Color(0xfffff1cf)),
                    border: Border.all(color: const Color(0xffc19b44)),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        tr(context, 'Quantity limit exceeded'),
                        style: const TextStyle(fontWeight: FontWeight.w600),
                      ),
                      const SizedBox(height: 8),
                      for (final v in quantityViolations)
                        Text(
                          '${v.product.name}: ${tr(context, 'Maximum per order')} ${v.limit} (${v.quantity})',
                        ),
                      const SizedBox(height: 8),
                      Text(
                        tr(
                          context,
                          'Reduce quantities or change the order method to continue.',
                        ),
                      ),
                    ],
                  ),
                ),
              if (methodConflicts.isNotEmpty)
                Container(
                  width: double.infinity,
                  margin: const EdgeInsets.only(top: 14),
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: softTint(context, const Color(0xffeee6fb)),
                    border: Border.all(color: const Color(0xffb5a0cf)),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        tr(
                          context,
                          'These items do not match the selected order method.',
                        ),
                        style: const TextStyle(fontWeight: FontWeight.w600),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        methodConflicts
                            .map((line) => line.product.name)
                            .join(', '),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        tr(
                          context,
                          'Change the order method or remove the marked items before submitting.',
                        ),
                      ),
                    ],
                  ),
                ),
              const SizedBox(height: 18),
              SizedBox(
                width: double.infinity,
                child: FilledButton(
                  style: FilledButton.styleFrom(
                    minimumSize: const Size.fromHeight(60),
                    visualDensity: VisualDensity.standard,
                    tapTargetSize: MaterialTapTargetSize.padded,
                    textStyle: const TextStyle(
                      fontSize: 17,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  onPressed:
                      state.busy ||
                          (state.pending == null && (invalid || catalogChanged))
                      ? null
                      : () async {
                          final current = context.read<SessionCubit>().state;
                          final isOpen =
                              current.ordering?.isOpen ??
                              current.catalog?.ordering?.isOpen ??
                              catalog.settings.isOpen;
                          final timedProducts = state.lines
                              .map(
                                (line) => catalog.products
                                    .where((p) => p.id == line.product.id)
                                    .firstOrNull,
                              )
                              .whereType<Product>()
                              .where(
                                (p) =>
                                    !p.isOrderable &&
                                    p.available &&
                                    !p.archived,
                              )
                              .toList();
                          final requiresHoursConfirmation =
                              state.pending == null &&
                              (timedProducts.isNotEmpty ||
                                  state.errorCode ==
                                      'PRODUCT_HOURS_CONFIRMATION_REQUIRED');
                          final requiresConfirmation =
                              state.pending == null &&
                              (!isOpen ||
                                  state.errorCode ==
                                      'CLOSED_CONFIRMATION_REQUIRED');
                          final cartKey = bloc.state.key;
                          var confirmed = false;
                          if (requiresConfirmation ||
                              requiresHoursConfirmation) {
                            confirmed =
                                await showDialog<bool>(
                                  context: context,
                                  builder: (dialogContext) => AlertDialog(
                                    title: Text(
                                      tr(
                                        context,
                                        requiresHoursConfirmation
                                            ? 'Submit order outside product ordering periods?'
                                            : 'Send order while guest ordering is paused?',
                                      ),
                                    ),
                                    content: Column(
                                      mainAxisSize: MainAxisSize.min,
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        if (requiresConfirmation)
                                          Text(
                                            tr(
                                              context,
                                              'The café is not accepting guest orders right now. This POS order will still be sent to preparation.',
                                            ),
                                          ),
                                        if (requiresHoursConfirmation) ...[
                                          Text(
                                            tr(
                                              context,
                                              'These products are outside their ordering periods. Confirm that they should still be prepared.',
                                            ),
                                          ),
                                          const SizedBox(height: 12),
                                          Text(
                                            timedProducts
                                                .map((p) => p.name)
                                                .toSet()
                                                .join(', '),
                                          ),
                                        ],
                                      ],
                                    ),
                                    actions: [
                                      TextButton(
                                        onPressed: () =>
                                            Navigator.pop(dialogContext, false),
                                        child: Text(tr(context, 'Cancel')),
                                      ),
                                      FilledButton(
                                        onPressed: () =>
                                            Navigator.pop(dialogContext, true),
                                        child: Text(tr(context, 'Send anyway')),
                                      ),
                                    ],
                                  ),
                                ) ??
                                false;
                            if (!confirmed) return;
                          }
                          if (!context.mounted ||
                              bloc.state.key != cartKey ||
                              bloc.state.busy) {
                            return;
                          }
                          bloc.add(
                            SubmitCart(
                              includePromos: promosEnabled,
                              includeDiscounts:
                                  (current.settings?.pricesEnabled ??
                                      catalog.settings.pricesEnabled) &&
                                  (current.settings?.discountsEnabled ??
                                      catalog.settings.discountsEnabled),
                              includeServiceMode:
                                  current.settings?.orderMethodsEnabled ??
                                  catalog.settings.orderMethodsEnabled,
                              closedOrderingConfirmed:
                                  confirmed && requiresConfirmation,
                              productHoursConfirmed:
                                  confirmed && requiresHoursConfirmation,
                            ),
                          );
                        },
                  child: state.busy
                      ? SizedBox(
                          height: 20,
                          width: 20,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: Theme.of(context).colorScheme.onPrimary,
                          ),
                        )
                      : Text(
                          tr(
                            context,
                            state.pending != null
                                ? 'Check order again'
                                : 'Submit order',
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

class OptionAvailabilityDialog extends StatefulWidget {
  final String productId;
  const OptionAvailabilityDialog({super.key, required this.productId});
  @override
  State<OptionAvailabilityDialog> createState() =>
      _OptionAvailabilityDialogState();
}

class _OptionAvailabilityDialogState extends State<OptionAvailabilityDialog> {
  bool busy = false;
  String? error;
  @override
  Widget build(BuildContext context) {
    final products =
        (context.watch<SessionCubit>().state.catalog?.products ?? <Product>[])
            .where((p) => p.id == widget.productId)
            .toList();
    if (products.isEmpty) {
      return AlertDialog(
        title: Text(tr(context, 'Product not found.')),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: Text(tr(context, 'Close')),
          ),
        ],
      );
    }
    final product = products.first;
    return AlertDialog(
      title: Text('${product.name} · ${tr(context, 'Option availability')}'),
      content: SizedBox(
        width: 460,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (error != null)
                Text(error!, style: const TextStyle(color: Colors.red)),
              for (final group in product.groups) ...[
                Padding(
                  padding: const EdgeInsets.only(top: 12, bottom: 4),
                  child: Text(
                    group.name,
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                ),
                for (final option in group.options)
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(option.name),
                    subtitle: Text(
                      tr(
                        context,
                        option.available == false
                            ? 'Not available'
                            : 'Available',
                      ),
                    ),
                    value: option.available != false,
                    onChanged: busy
                        ? null
                        : (available) async {
                            setState(() {
                              busy = true;
                              error = null;
                            });
                            try {
                              await context
                                  .read<SessionCubit>()
                                  .optionAvailability(
                                    product,
                                    option.id,
                                    available,
                                  );
                            } catch (e) {
                              if (mounted) setState(() => error = e.toString());
                            } finally {
                              if (mounted) setState(() => busy = false);
                            }
                          },
                  ),
              ],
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
}
