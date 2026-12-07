import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../core/order_links.dart';
import '../../core/l10n.dart';
import '../../core/models.dart';
import '../../core/order_deadline.dart';
import '../../core/theme.dart';
import '../../core/session_cubit.dart';
import '../../core/ticket_surface.dart';
import 'kitchen_bloc.dart';
import 'order_reason_dialog.dart';

class KitchenScreen extends StatefulWidget {
  final bool allOrders;
  const KitchenScreen({super.key, this.allOrders = false});
  @override
  State<KitchenScreen> createState() => _KitchenScreenState();
}

class _KitchenScreenState extends State<KitchenScreen> {
  Map<String, String> seen = {};
  Set<String> attention = {};
  String? notice;
  Timer? attentionTimer;
  late final Timer ticker;
  @override
  void initState() {
    super.initState();
    seen = {
      for (final order in context.read<KitchenBloc>().state.orders)
        order.id: '${order.status}:${order.updatedAt}',
    };
    ticker = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() {});
    });
  }

  @override
  void dispose() {
    ticker.cancel();
    attentionTimer?.cancel();
    super.dispose();
  }

  Widget lane(
    BuildContext context,
    KitchenState state,
    String status,
    String title,
    Color color,
  ) {
    final detailed =
        context.watch<SessionCubit>().state.settings?.detailedPreparation ??
        false;
    final orders = state.orders
        .where(
          (o) =>
              (status == 'active' && o.status != 'pending') ||
              (o.status == status &&
                  !(status == 'accepted' && o.preparationStartedAt != null)) ||
              (status == 'preparing' &&
                  o.status == 'accepted' &&
                  (!detailed || o.preparationStartedAt != null)),
        )
        .toList();
    if (!widget.allOrders) {
      final now = DateTime.now();
      orders.sort((a, b) => comparePreparationUrgency(a, b, at: now));
    }
    return Expanded(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(10, 8, 10, 0),
        child: Column(
          children: [
            Container(
              padding: const EdgeInsets.all(17),
              decoration: BoxDecoration(
                border: Border(top: BorderSide(color: color, width: 3)),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      tr(context, title),
                      style: const TextStyle(
                        fontWeight: FontWeight.w600,
                        fontSize: 16,
                      ),
                    ),
                  ),
                  Text(
                    '${orders.length}',
                    style: TextStyle(color: mutedOf(context)),
                  ),
                ],
              ),
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.only(bottom: 20),
                children: [
                  if (orders.isEmpty)
                    Padding(
                      padding: const EdgeInsets.only(top: 45),
                      child: Column(
                        children: [
                          Icon(
                            Icons.coffee_outlined,
                            color: mutedOf(context),
                            size: 30,
                          ),
                          const SizedBox(height: 12),
                          Text(
                            tr(context, 'Nothing here yet.'),
                            style: TextStyle(
                              color: mutedOf(context),
                              fontSize: 14,
                            ),
                          ),
                        ],
                      ),
                    ),
                  for (final order in orders)
                    OrderCard(
                      key: ValueKey(order.id),
                      order: order,
                      busy: state.busy,
                      allOrders: widget.allOrders,
                      attention: attention.contains(order.id),
                      detailed: detailed,
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => BlocConsumer<KitchenBloc, KitchenState>(
    listener: (context, state) {
      final incoming = state.orders
          .where(
            (o) =>
                !seen.containsKey(o.id) &&
                    ['pending', 'accepted', 'preparing'].contains(o.status) ||
                (o.status == 'accepted' &&
                    (seen[o.id]?.startsWith('pending:') ?? false)) ||
                (o.status == 'pending' &&
                    seen.containsKey(o.id) &&
                    seen[o.id] != '${o.status}:${o.updatedAt}') ||
                (o.pendingAddition != null &&
                    seen[o.id] != '${o.status}:${o.updatedAt}'),
          )
          .toList();
      if (incoming.isNotEmpty) {
        attentionTimer?.cancel();
        setState(() {
          attention = incoming.map((o) => o.id).toSet();
          notice = incoming.map((o) => o.pickupLabel).join(' · ');
        });
        attentionTimer = Timer(const Duration(seconds: 12), () {
          if (mounted) {
            setState(() {
              attention = {};
              notice = null;
            });
          }
        });
      }
      seen = {
        for (final order in state.orders)
          order.id: '${order.status}:${order.updatedAt}',
      };
    },
    builder: (context, state) {
      final detailed =
          context.watch<SessionCubit>().state.settings?.detailedPreparation ??
          false;
      final count = widget.allOrders ? 2 : (detailed ? 3 : 2);
      return Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(25, 20, 25, 12),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    tr(
                      context,
                      widget.allOrders ? 'Orders' : 'Preparation board',
                    ),
                    style: Theme.of(context).textTheme.headlineSmall,
                  ),
                ),
              ],
            ),
          ),
          if (notice != null)
            Semantics(
              liveRegion: true,
              child: Container(
                width: double.infinity,
                margin: const EdgeInsets.symmetric(horizontal: 25, vertical: 8),
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: softTint(context, const Color(0xffffedc2)),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Row(
                  children: [
                    Icon(
                      Icons.notifications_active_outlined,
                      color: tintText(context, const Color(0xff785416)),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Text(
                        '${tr(context, 'New or updated order')}: $notice',
                        style: const TextStyle(fontWeight: FontWeight.w600),
                      ),
                    ),
                    IconButton(
                      constraints: const BoxConstraints(
                        minWidth: 48,
                        minHeight: 48,
                      ),
                      onPressed: () => setState(() => notice = null),
                      icon: const Icon(Icons.close),
                    ),
                  ],
                ),
              ),
            ),
          if (state.error != null)
            MaterialBanner(
              content: Text(state.error!),
              actions: [
                TextButton(
                  onPressed: () =>
                      context.read<KitchenBloc>().repository.refresh(),
                  child: Text(tr(context, 'Retry')),
                ),
              ],
            ),
          Expanded(
            child: LayoutBuilder(
              builder: (context, constraints) => SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: SizedBox(
                  width: (count * 285.0).clamp(
                    constraints.maxWidth,
                    double.infinity,
                  ),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (widget.allOrders)
                        lane(
                          context,
                          state,
                          'pending',
                          'Waiting',
                          const Color(0xffd9b964),
                        ),
                      if (widget.allOrders)
                        lane(
                          context,
                          state,
                          'active',
                          'In progress',
                          const Color(0xffa7b98d),
                        )
                      else ...[
                        if (detailed)
                          lane(
                            context,
                            state,
                            'accepted',
                            'In the queue',
                            const Color(0xffa7b98d),
                          ),
                        lane(
                          context,
                          state,
                          'preparing',
                          'In preparation',
                          const Color(0xff99b6c0),
                        ),
                        lane(
                          context,
                          state,
                          'ready',
                          'Ready for pickup',
                          const Color(0xff7eab83),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      );
    },
  );
}

class OrderCard extends StatelessWidget {
  final Order order;
  final bool busy, allOrders, attention, detailed;
  const OrderCard({
    super.key,
    required this.order,
    required this.busy,
    required this.allOrders,
    this.attention = false,
    this.detailed = false,
  });
  @override
  Widget build(BuildContext context) {
    final now = DateTime.now();
    final settings = context.watch<SessionCubit>().state.settings;
    final age = now
        .difference(DateTime.parse(order.createdAt))
        .inSeconds
        .clamp(0, 100000000);
    final deadline = OrderDeadline.forOrder(
      order,
      now: now,
      autoRejectAfterMinutes: settings?.autoRejectAfterMinutes ?? 0,
    );
    final timed = deadline != null;
    final acceptance = deadline?.acceptance == true;
    final remaining = deadline?.remaining ?? age;
    final seconds = acceptance
        ? remaining.clamp(0, 100000000)
        : remaining.abs();
    final elapsed =
        '${timed && !acceptance && remaining < 0 ? '-' : ''}${(seconds ~/ 60).toString().padLeft(2, '0')}:${(seconds % 60).toString().padLeft(2, '0')}';
    final urgency = deadline?.urgency ?? 0;
    final next = {
      'pending': ('accepted', 'Accept'),
      'accepted': detailed && order.preparationStartedAt == null
          ? ('preparing', 'Start preparing')
          : ('ready', 'Mark ready'),
      'preparing': ('ready', 'Mark ready'),
      'ready': ('completed', 'Collected'),
    }[order.status];
    final action = allOrders && order.status != 'pending' ? null : next;
    Future<void> change(String status) async {
      final bloc = context.read<KitchenBloc>();
      if (['cancelled', 'rejected'].contains(status)) {
        final reason = await askOrderReason(context, order, status);
        if (reason != null && !bloc.isClosed) {
          bloc.add(
            TransitionOrder(
              order,
              status,
              reason: reason.text,
              reasonCode: reason.code,
            ),
          );
        }
      } else {
        bloc.add(TransitionOrder(order, status));
      }
    }

    final editing =
        order.editingUntil != null &&
        DateTime.parse(order.editingUntil!).isAfter(DateTime.now());
    final addition = order.pendingAddition;
    final canReview =
        context.watch<SessionCubit>().state.session?.role != 'kitchen';
    return TicketSurface(
      urgency: urgency,
      attention: attention,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  order.pickupLabel,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 27,
                    fontWeight: FontWeight.w600,
                    letterSpacing: -1,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Icon(
                timed ? Icons.hourglass_bottom : Icons.schedule,
                size: 15,
                color: urgency == 2
                    ? tintText(context, const Color(0xffa62f2f))
                    : mutedOf(context),
              ),
              const SizedBox(width: 4),
              Tooltip(
                message: tr(
                  context,
                  acceptance
                      ? 'Time to accept'
                      : timed
                      ? 'Estimated remaining'
                      : 'Elapsed time',
                ),
                child: Text(
                  elapsed,
                  style: TextStyle(
                    fontSize: 15,
                    fontWeight: timed ? FontWeight.w600 : FontWeight.normal,
                    color: urgency == 2
                        ? tintText(context, const Color(0xffa62f2f))
                        : mutedOf(context),
                  ),
                ),
              ),
            ],
          ),
          if (acceptance)
            Padding(
              padding: const EdgeInsets.only(top: 10, bottom: 4),
              child: Row(
                children: [
                  Icon(
                    Icons.timer_outlined,
                    size: 16,
                    color: urgency > 0
                        ? tintText(context, const Color(0xff946714))
                        : mutedOf(context),
                  ),
                  const SizedBox(width: 7),
                  Expanded(
                    child: Text(
                      tr(
                        context,
                        editing && remaining <= 0
                            ? 'Auto-decline waits for the guest edit.'
                            : remaining <= 0
                            ? 'Acceptance deadline reached'
                            : 'Auto-decline in',
                      ),
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        color: mutedOf(context),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          if (order.serviceMode != null)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Chip(
                avatar: Icon(
                  order.serviceMode == 'dine-in'
                      ? Icons.coffee_outlined
                      : Icons.shopping_bag_outlined,
                  size: 16,
                ),
                label: Text(
                  tr(
                    context,
                    order.serviceMode == 'dine-in' ? 'For here' : 'To Go',
                  ),
                ),
              ),
            ),
          if (order.orderNumber != null)
            Padding(
              padding: const EdgeInsets.only(top: 4),
              child: Text(
                order.orderNumber!,
                style: TextStyle(fontSize: 11, color: mutedOf(context)),
              ),
            ),
          const SizedBox(height: 5),
          Text(
            tr(context, order.source == 'guest' ? 'Guest' : 'POS'),
            style: TextStyle(fontSize: 12, color: mutedOf(context)),
          ),
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 10),
            child: Divider(),
          ),
          for (final item in order.items)
            Padding(
              padding: const EdgeInsets.only(bottom: 15),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    '${item.quantity} × ${item.name}',
                    style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  if (item.options.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.only(top: 6),
                      child: Text(
                        item.options.map((o) => o.name).join(' · '),
                        style: TextStyle(fontSize: 14, color: mutedOf(context)),
                      ),
                    ),
                  if (item.note.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.only(top: 5),
                      child: Text(
                        item.note,
                        style: const TextStyle(
                          fontSize: 15,
                          color: Color(0xff9c753c),
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                ],
              ),
            ),
          if (order.note.isNotEmpty)
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(11),
              margin: const EdgeInsets.only(bottom: 16),
              decoration: BoxDecoration(
                color: softTint(context, const Color(0xfffaf3df)),
                borderRadius: BorderRadius.circular(7),
              ),
              child: Text(order.note, style: const TextStyle(fontSize: 14)),
            ),
          if (editing)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Row(
                children: [
                  const Icon(Icons.edit_note, size: 20),
                  const SizedBox(width: 7),
                  Expanded(
                    child: Text(
                      tr(context, 'Guest is editing…'),
                      style: const TextStyle(fontWeight: FontWeight.w600),
                    ),
                  ),
                ],
              ),
            ),
          if (addition != null)
            Container(
              padding: const EdgeInsets.all(14),
              margin: const EdgeInsets.only(bottom: 14),
              decoration: BoxDecoration(
                color: softTint(context, const Color(0xfffff4d8)),
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: const Color(0xffd8bd78)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    tr(context, 'Additions awaiting approval'),
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                  const SizedBox(height: 10),
                  for (final item in addition.items)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: Text(
                        '${item.quantity} × ${item.name}${item.options.isEmpty ? '' : '\n${item.options.map((option) => option.name).join(' · ')}'}${item.note.isEmpty ? '' : '\n${item.note}'}',
                      ),
                    ),
                  if (addition.note.isNotEmpty) Text(addition.note),
                  if (canReview)
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        FilledButton(
                          style: FilledButton.styleFrom(
                            minimumSize: const Size(48, 52),
                            visualDensity: VisualDensity.standard,
                          ),
                          onPressed: busy || editing
                              ? null
                              : () => context.read<KitchenBloc>().add(
                                  ReviewAddition(order, addition.id, true),
                                ),
                          child: Text(tr(context, 'Accept additions')),
                        ),
                        OutlinedButton(
                          style: OutlinedButton.styleFrom(
                            minimumSize: const Size(48, 52),
                            visualDensity: VisualDensity.standard,
                          ),
                          onPressed: busy || editing
                              ? null
                              : () => context.read<KitchenBloc>().add(
                                  ReviewAddition(order, addition.id, false),
                                ),
                          child: Text(tr(context, 'Decline additions')),
                        ),
                      ],
                    )
                  else
                    Text(tr(context, 'A barista must review these additions.')),
                ],
              ),
            ),
          if (allOrders && order.status != 'pending')
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Text(
                tr(
                  context,
                  order.status == 'accepted' &&
                          (!detailed || order.preparationStartedAt != null)
                      ? 'In preparation'
                      : statusLabel(order.status),
                ),
                style: TextStyle(
                  fontWeight: FontWeight.w600,
                  color: mutedOf(context),
                ),
              ),
            ),
          if (action != null)
            SizedBox(
              width: double.infinity,
              child: FilledButton(
                style: FilledButton.styleFrom(
                  minimumSize: const Size.fromHeight(52),
                  visualDensity: VisualDensity.standard,
                ),
                onPressed:
                    busy ||
                        editing ||
                        (action.$1 == 'ready' && addition != null)
                    ? null
                    : () => change(action.$1),
                child: Text(tr(context, action.$2)),
              ),
            ),
          if (allOrders && order.status == 'pending')
            const SizedBox(height: 10),
          if (allOrders && order.status == 'pending')
            SizedBox(
              width: double.infinity,
              child: OutlinedButton(
                style: OutlinedButton.styleFrom(
                  minimumSize: const Size.fromHeight(52),
                  visualDensity: VisualDensity.standard,
                  foregroundColor: const Color(0xffa65f44),
                  side: const BorderSide(color: Color(0xffb8755d)),
                ),
                onPressed: busy || editing ? null : () => change('rejected'),
                child: Text(
                  tr(context, 'Decline'),
                  style: const TextStyle(color: Color(0xffa65f44)),
                ),
              ),
            ),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              IconButton(
                constraints: const BoxConstraints(minWidth: 48, minHeight: 48),
                onPressed: () =>
                    openOrderLink(context, order.id, receipt: true),
                tooltip: tr(context, 'Open receipt'),
                icon: const Icon(Icons.receipt_long_outlined, size: 20),
              ),
              IconButton(
                constraints: const BoxConstraints(minWidth: 48, minHeight: 48),
                onPressed: () => openOrderLink(context, order.id),
                tooltip: tr(context, 'Open tracking'),
                icon: const Icon(Icons.location_searching_outlined, size: 20),
              ),
              Expanded(
                child: TextButton(
                  style: TextButton.styleFrom(
                    minimumSize: const Size(48, 48),
                    visualDensity: VisualDensity.standard,
                  ),
                  onPressed: busy || editing ? null : () => change('cancelled'),
                  child: Text(
                    tr(context, 'Cancel order'),
                    style: const TextStyle(
                      color: Color(0xffa65f44),
                      fontSize: 13,
                    ),
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
