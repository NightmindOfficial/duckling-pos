import { createHmac, randomUUID } from 'node:crypto';
import {
  nextStatuses,
  type Checkout,
  type Order,
  type OrderStatus,
  type OrderItem,
  productOrderable,
  combinedFoodInformation,
  permitsServiceMode,
  permitsOptionServiceMode,
  orderReasonDefinitions,
  quantityLimitViolations,
} from '@duckling/contracts';
import { digest, secret, type Principal } from './auth.js';
import type { Store } from './db.js';
import { requireThat } from './errors.js';
import { acceptance } from './acceptance.js';
import { allocatePickup } from './pickup.js';
import { estimatePreparation } from './estimates.js';
import { appliedDiscount, repriceOrder } from './pricing.js';
import { resolvePromos, syncPromoRedemptions } from './promotions.js';

export function trackingToken(store: Store, id: string): string {
  let key = store.sqlite.prepare('SELECT value FROM settings WHERE key=?').get('tracking-key') as
    { value: string } | undefined;
  if (!key) {
    store.sqlite.prepare('INSERT INTO settings VALUES (?,?)').run('tracking-key', secret());
    key = store.sqlite.prepare('SELECT value FROM settings WHERE key=?').get('tracking-key') as {
      value: string;
    };
  }
  return createHmac('sha256', key.value).update(id).digest('base64url');
}
export function orderItems(
  store: Store,
  input: Checkout,
  pricesEnabled = store.settings.pricesEnabled,
  hours: { pos?: boolean; confirmed?: boolean; existingItems?: readonly OrderItem[] } = {},
): OrderItem[] {
  const settings = store.settings;
  const products = store.products();
  const categories = store.categories();
  const now = new Date();
  const items = input.items.map((line) => {
    const product = products.find((p) => p.id === line.productId);
    requireThat(
      product &&
        product.available &&
        !product.archived &&
        categories.find((c) => c.id === product.categoryId)?.available !== false,
      409,
      'PRODUCT_UNAVAILABLE',
      'An item is no longer available. Please review your cart.',
    );
    requireThat(
      productOrderable(product, categories, settings.timezone, now) ||
        (hours.pos && hours.confirmed),
      409,
      hours.pos ? 'PRODUCT_HOURS_CONFIRMATION_REQUIRED' : 'PRODUCT_UNAVAILABLE',
      hours.pos
        ? 'Confirm ordering these products outside their ordering periods.'
        : 'An item is outside its ordering periods. Please review your cart.',
    );
    requireThat(
      product.version === line.version,
      409,
      'CATALOG_CHANGED',
      'The menu has changed. Please review your cart.',
    );
    requireThat(
      !settings.orderMethodsEnabled || permitsServiceMode(product, input.serviceMode),
      409,
      'SERVICE_MODE_UNAVAILABLE',
      'An item is not available for this order method.',
    );
    const allOptions = product.groups.flatMap((g) => g.options);
    requireThat(
      line.optionIds.every((id) => allOptions.some((o) => o.id === id)),
      400,
      'INVALID_OPTION',
      'An option is invalid.',
    );
    for (const group of product.groups) {
      const count = group.options.filter((o) => line.optionIds.includes(o.id)).length;
      requireThat(
        count >= group.min && count <= group.max,
        400,
        'OPTION_REQUIRED',
        `Choose ${group.min}–${group.max} options for ${group.name}.`,
      );
    }
    const options = allOptions.filter((o) => line.optionIds.includes(o.id));
    requireThat(
      options.every((option) => option.available !== false),
      409,
      'OPTION_UNAVAILABLE',
      'An option is no longer available. Please review your cart.',
    );
    requireThat(
      !settings.orderMethodsEnabled ||
        options.every((option) => permitsOptionServiceMode(product, option, input.serviceMode)),
      409,
      'SERVICE_MODE_UNAVAILABLE',
      'An option is not available for this order method.',
    );
    const item: OrderItem = {
      productId: product.id,
      name: product.name,
      quantity: line.quantity,
      unitPrice: pricesEnabled
        ? Math.max(0, product.price + options.reduce((n, o) => n + o.price, 0))
        : 0,
      options: options.map((o) => ({
        id: o.id,
        name: o.name,
        price: pricesEnabled ? o.price : 0,
      })),
      note: line.note,
      ...combinedFoodInformation(product, line.optionIds),
    };
    if (line.discount)
      item.discount = appliedDiscount(item.unitPrice * item.quantity, line.discount);
    return item;
  });
  const violation = quantityLimitViolations(
    products.filter((p) => input.items.some((line) => line.productId === p.id)),
    [...(hours.existingItems ?? []), ...input.items],
    settings.orderMethodsEnabled,
    input.serviceMode,
  )[0];
  requireThat(
    !violation,
    409,
    'PRODUCT_QUANTITY_LIMIT',
    violation
      ? `Maximum ${violation.limit} × ${violation.name} per order, including all configurations and additions.`
      : 'Product quantity limit exceeded.',
  );
  return items;
}

export function createOrder(store: Store, input: Checkout, key: string, principal: Principal) {
  requireThat(
    principal.kind === 'guest' ||
      (principal.kind === 'staff' && ['admin', 'barista'].includes(principal.role!)),
    403,
    'FORBIDDEN',
    'You cannot create orders.',
  );
  requireThat(
    key && /^[a-zA-Z0-9_-]{16,100}$/.test(key),
    400,
    'IDEMPOTENCY_KEY_REQUIRED',
    'A valid Idempotency-Key is required.',
  );
  const scope = principal.userId ?? principal.invitationId ?? principal.sessionHash;
  const requestHash = digest(JSON.stringify(input));
  return store.sqlite.transaction(() => {
    const existing = store.sqlite
      .prepare('SELECT * FROM idempotency WHERE scope=? AND key=?')
      .get(scope, key) as any;
    if (existing) {
      requireThat(
        existing.request_hash === requestHash,
        409,
        'KEY_REUSED',
        'This checkout key belongs to a different cart.',
      );
      const order = store.order(existing.order_id)!;
      return { order, trackingToken: trackingToken(store, order.id) };
    }
    const settings = store.settings;
    const pos = principal.kind === 'staff' && input.channel !== 'guest';
    requireThat(
      input.channel !== 'pos' || pos,
      403,
      'FORBIDDEN',
      'Only staff can place POS orders.',
    );
    requireThat(
      !(input.discount || input.items.some((i) => i.discount)) ||
        (pos && settings.pricesEnabled && settings.discountsEnabled),
      403,
      'DISCOUNTS_DISABLED',
      'Discounts can only be granted by staff when enabled.',
    );
    requireThat(
      !settings.orderMethodsEnabled || input.serviceMode !== undefined,
      409,
      'ORDER_METHOD_REQUIRED',
      'Choose whether this order is for here or to take away.',
    );
    requireThat(
      pos || acceptance(settings, new Date(), !!principal.invitationId).isOpen,
      409,
      'SHOP_CLOSED',
      'The café is not accepting orders.',
    );
    requireThat(
      !pos ||
        (settings.publicAccessEnabled === true && acceptance(settings).isOpen) ||
        acceptance(settings, new Date(), true).isOpen ||
        input.closedOrderingConfirmed === true,
      409,
      'CLOSED_CONFIRMATION_REQUIRED',
      'Guest ordering is closed. Confirm this POS order before sending it.',
    );
    const items = orderItems(store, input, settings.pricesEnabled, {
      pos,
      confirmed: input.productHoursConfirmed === true,
    });
    const at = new Date().toISOString();
    const number = (
      store.sqlite
        .prepare("UPDATE counters SET value=value+1 WHERE name='orders' RETURNING value")
        .get() as { value: number }
    ).value;
    const status =
      pos || acceptance(settings, new Date(), !!principal.invitationId).autoAccept
        ? 'accepted'
        : 'pending';
    const promos = resolvePromos(store, input, principal, items);
    const order: Order = {
      id: randomUUID(),
      ...(promos.length ? { promos, promo: promos[0] } : {}),
      ...allocatePickup(store, pos ? principal : { ...principal, kind: 'guest' }, new Date(at)),
      number,
      status,
      version: 1,
      source: pos ? 'pos' : 'guest',
      ...(settings.orderMethodsEnabled ? { serviceMode: input.serviceMode! } : {}),
      items,
      note: input.note,
      total: items.reduce((n, i) => n + i.quantity * i.unitPrice, 0),
      pricesEnabled: settings.pricesEnabled,
      currency: settings.currency,
      ...(input.discount ? { discount: input.discount } : {}),
      ...(settings.pricesEnabled &&
      settings.orderMethodsEnabled &&
      settings.takeawayDiscountEnabled &&
      input.serviceMode === (settings.methodDiscountMode ?? 'takeaway')
        ? {
            takeawayDiscountPercent: settings.takeawayDiscountPercent,
            methodDiscountMode: settings.methodDiscountMode ?? 'takeaway',
          }
        : {}),
      serviceTargetSeconds: settings.serviceTargetSeconds,
      preparationSeconds: estimatePreparation(store, items, input.note),
      ...(status === 'accepted' && !settings.detailedPreparation
        ? { preparationStartedAt: at }
        : {}),
      createdAt: at,
      updatedAt: at,
      history: [{ status, at, actor: principal.username ?? 'guest' }],
    };
    const pricing = repriceOrder(order);
    const token = trackingToken(store, order.id);
    store.sqlite
      .prepare('INSERT INTO orders VALUES (?,?,?,?)')
      .run(order.id, number, JSON.stringify(order), digest(token));
    syncPromoRedemptions(store, order, pricing.promoAmounts);
    store.sqlite
      .prepare('INSERT INTO idempotency VALUES (?,?,?,?)')
      .run(scope, key, requestHash, order.id);
    if (principal.invitationId)
      store.sqlite
        .prepare('UPDATE invitations SET order_count=order_count+1 WHERE id=?')
        .run(principal.invitationId);
    store.audit(principal.username ?? 'guest', 'order.created', order.id);
    return { order, trackingToken: token };
  })();
}
export function changeStatus(
  store: Store,
  id: string,
  version: number,
  status: OrderStatus,
  actor: string,
  reason?: string,
  reasonCode?: string,
): Order {
  return store.sqlite.transaction(() => {
    const order = store.order(id);
    requireThat(order, 404, 'ORDER_NOT_FOUND', 'Order not found.');
    requireThat(
      order.version === version,
      409,
      'ORDER_CHANGED',
      'This order was updated on another device.',
    );
    requireThat(
      nextStatuses[order.status].includes(status),
      409,
      'INVALID_TRANSITION',
      'This status change is not possible.',
    );
    const preset = orderReasonDefinitions.find((r) => r.id === reasonCode);
    requireThat(
      !(reason?.trim() || reasonCode) || ['cancelled', 'rejected'].includes(status),
      400,
      'INVALID_REASON',
      'Reasons are only supported for cancellations and rejections.',
    );
    requireThat(
      !reasonCode ||
        (preset &&
          (preset.statuses as readonly string[]).includes(status) &&
          (!('readyOnly' in preset) || order.status === 'ready')),
      400,
      'INVALID_REASON',
      'This reason does not apply to the current order status.',
    );
    const explanation = [preset ? preset[store.settings.locale] : '', reason?.trim()]
      .filter(Boolean)
      .join(' · ');
    if (explanation) order.statusReason = explanation;
    requireThat(
      !order.editingUntil,
      409,
      'ORDER_EDITING',
      'The guest is editing this order. Please wait.',
    );
    requireThat(
      status !== 'ready' || !order.additions?.some((addition) => addition.status === 'pending'),
      409,
      'ADDITION_PENDING',
      'Review the requested additions before marking this order ready.',
    );
    if (['cancelled', 'rejected'].includes(status)) {
      for (const addition of order.additions ?? []) {
        if (addition.status === 'pending') {
          addition.status = 'rejected';
          addition.decidedAt = new Date().toISOString();
        }
      }
    }
    order.status = status;
    order.version++;
    order.updatedAt = new Date().toISOString();
    if (
      (status === 'preparing' || (status === 'accepted' && !store.settings.detailedPreparation)) &&
      !order.preparationStartedAt
    ) {
      order.preparationStartedAt = order.updatedAt;
      order.preparationSeconds = estimatePreparation(
        store,
        order.items,
        order.note,
        order.id,
        order.serviceTargetSeconds,
      );
    }
    order.history.push({
      status,
      at: order.updatedAt,
      actor,
      ...(explanation ? { reason: explanation } : {}),
    });
    store.saveOrder(order);
    store.audit(actor, `order.${status}`, id);
    return order;
  })();
}
export function trackedOrder(store: Store, token: string): Order {
  requireThat(token && token.length <= 100, 404, 'ORDER_NOT_FOUND', 'Order not found.');
  const row = store.sqlite
    .prepare('SELECT id FROM orders WHERE tracking_hash=?')
    .get(digest(token)) as { id: string } | undefined;
  requireThat(row, 404, 'ORDER_NOT_FOUND', 'Order not found.');
  return store.order(row.id)!;
}
export const activeOrders = (store: Store) => store.activeOrders();
