import { orderPromos } from '@duckling/contracts';
import { checkoutCodes, syncPromoRedemptions } from './promotions.js';
import type { Checkout, Order } from '@duckling/contracts';
import { digest, sameSecret, secret } from './auth.js';
import type { Store } from './db.js';
import { requireThat } from './errors.js';
import { orderItems } from './orders.js';
import { estimatePreparation } from './estimates.js';
import { randomUUID } from 'node:crypto';
import { repriceOrder } from './pricing.js';

const leaseSeconds = 60;
const editable = (store: Store, order: Order) =>
  order.status === 'pending' ||
  (order.status === 'accepted' &&
    !order.preparationStartedAt &&
    store.settings.detailedPreparation);
export const canAddToOrder = (store: Store, order: Order) =>
  order.status === 'preparing' ||
  (order.status === 'accepted' &&
    (!!order.preparationStartedAt || !store.settings.detailedPreparation));
export const pendingAddition = (order: Order) =>
  order.additions?.find((addition) => addition.status === 'pending');
export function beginEdit(store: Store, id: string, version: number, lease?: string) {
  return store.sqlite.transaction(() => {
    const order = store.order(id)!;
    requireThat(
      (editable(store, order) || canAddToOrder(store, order)) &&
        !pendingAddition(order) &&
        order.version === version,
      409,
      'ORDER_CHANGED',
      'This order can no longer be edited.',
    );
    const current = store.sqlite
      .prepare('SELECT * FROM order_edits WHERE order_id=? AND expires_at>?')
      .get(id, new Date().toISOString()) as { lease_hash: string; mode: string } | undefined;
    const mode = canAddToOrder(store, order) ? 'add' : 'edit';
    requireThat(
      !current || current.mode === mode,
      409,
      'ORDER_CHANGED',
      'This order was updated on another device.',
    );
    requireThat(
      !current || (lease && sameSecret(current.lease_hash, digest(lease))),
      409,
      'ORDER_EDITING',
      'This order is being edited in another tab.',
    );
    const token = current ? lease! : secret();
    const until = new Date(Date.now() + leaseSeconds * 1000).toISOString();
    store.sqlite
      .prepare(
        'INSERT INTO order_edits(order_id,lease_hash,expires_at,mode) VALUES (?,?,?,?) ON CONFLICT(order_id) DO UPDATE SET lease_hash=excluded.lease_hash,expires_at=excluded.expires_at',
      )
      .run(id, digest(token), until, mode);
    if (!current) {
      order.version++;
      store.saveOrder(order);
    }
    return { lease: token, order: store.order(id)!, mode };
  })();
}
function checkLease(store: Store, id: string, lease: string) {
  const row = store.sqlite
    .prepare('SELECT * FROM order_edits WHERE order_id=? AND expires_at>?')
    .get(id, new Date().toISOString()) as { lease_hash: string; mode: string } | undefined;
  requireThat(
    row && sameSecret(row.lease_hash, digest(lease)),
    409,
    'EDIT_EXPIRED',
    'Your editing time expired. Open the order again.',
  );
  return row;
}
export function finishEdit(
  store: Store,
  id: string,
  lease: string,
  input?: Checkout & { version: number },
): Order {
  return store.sqlite.transaction(() => {
    const lock = checkLease(store, id, lease);
    const order = store.order(id)!;
    requireThat(
      (editable(store, order) || canAddToOrder(store, order)) &&
        !pendingAddition(order) &&
        (!input || input.version === order.version),
      409,
      'ORDER_CHANGED',
      'This order can no longer be edited.',
    );
    if (input) {
      requireThat(
        !input.discount && !input.items.some((i) => i.discount),
        403,
        'FORBIDDEN',
        'Guests cannot grant discounts.',
      );
      const mayChangeMethod = order.status === 'pending' && store.settings.orderMethodsEnabled;
      const serviceMode = mayChangeMethod
        ? (input.serviceMode ?? order.serviceMode)
        : order.serviceMode;
      requireThat(
        !mayChangeMethod || serviceMode,
        400,
        'ORDER_METHOD_REQUIRED',
        'Choose an order method.',
      );
      const methodChanged = mayChangeMethod && serviceMode !== order.serviceMode;
      input = { ...input, serviceMode };
      requireThat(
        lock.mode === (canAddToOrder(store, order) ? 'add' : 'edit'),
        409,
        'ORDER_CHANGED',
        'This order was updated on another device.',
      );
      if (canAddToOrder(store, order)) {
        requireThat(
          store.settings.currency === order.currency,
          409,
          'CURRENCY_CHANGED',
          'The currency changed. Please place a separate order.',
        );
        requireThat(
          order.items.length + input.items.length <= 50,
          400,
          'ORDER_TOO_LARGE',
          'This order is full. Please place a separate order.',
        );
        const items = orderItems(store, input, order.pricesEnabled, { existingItems: order.items });
        order.additions = [
          ...(order.additions ?? []),
          {
            id: randomUUID(),
            status: 'pending',
            items,
            note: input.note,
            total: items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
            createdAt: new Date().toISOString(),
          },
        ];
        order.updatedAt = new Date().toISOString();
        store.audit('guest', 'order.addition_requested', id);
      } else {
        const savedPromos = orderPromos(order);
        const requestedCodes =
          input.promoCodes !== undefined || input.promoCode !== undefined
            ? checkoutCodes(input)
            : savedPromos.map((p) => p.code);
        requireThat(
          requestedCodes.every((code) => savedPromos.some((p) => p.code === code)),
          409,
          'PROMO_CHANGED',
          'An existing order can keep or remove its promo codes. Use a new order to redeem another code.',
        );
        const retained = savedPromos.filter((p) => p.automatic || requestedCodes.includes(p.code));
        order.promos = retained;
        if (retained[0]) order.promo = retained[0];
        else delete order.promo;
        for (const removed of savedPromos.filter((p) => !requestedCodes.includes(p.code)))
          store.sqlite
            .prepare('DELETE FROM promo_redemptions WHERE order_id=? AND promo_id=?')
            .run(id, removed.id);
        requireThat(
          !retained.length || order.currency === store.settings.currency,
          409,
          'CURRENCY_CHANGED',
          'The currency changed. Remove the promo codes or place a separate order.',
        );
        const originals = order.items;
        order.items = orderItems(store, input);
        order.items.forEach((item) => {
          const original = originals.find(
            (old) =>
              old.productId === item.productId &&
              old.quantity === item.quantity &&
              old.note === item.note &&
              old.options
                .map((o) => o.id)
                .sort()
                .join(',') ===
                item.options
                  .map((o) => o.id)
                  .sort()
                  .join(','),
          );
          if (original?.discount) item.discount = original.discount;
        });
        order.preparationSeconds = estimatePreparation(
          store,
          order.items,
          input.note,
          order.id,
          order.serviceTargetSeconds,
        );
        order.note = input.note;
        order.total = order.items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
        order.pricesEnabled = store.settings.pricesEnabled;
        order.currency = store.settings.currency;
        if (methodChanged) {
          order.serviceMode = serviceMode;
          if (
            order.pricesEnabled &&
            serviceMode === (store.settings.methodDiscountMode ?? 'takeaway') &&
            store.settings.takeawayDiscountEnabled
          ) {
            order.takeawayDiscountPercent = store.settings.takeawayDiscountPercent;
            order.methodDiscountMode = store.settings.methodDiscountMode ?? 'takeaway';
          } else {
            delete order.takeawayDiscountPercent;
            delete order.methodDiscountMode;
          }
        }
        const pricing = repriceOrder(order);
        syncPromoRedemptions(store, order, pricing.promoAmounts);
        order.updatedAt = new Date().toISOString();
        store.audit('guest', 'order.edited', id);
      }
    }
    store.sqlite.prepare('DELETE FROM order_edits WHERE order_id=?').run(id);
    order.version++;
    store.saveOrder(order);
    return store.order(id)!;
  })();
}

export function decideAddition(
  store: Store,
  id: string,
  additionId: string,
  version: number,
  decision: 'accepted' | 'rejected',
  actor: string,
) {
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
      canAddToOrder(store, order) && !order.editingUntil,
      409,
      'INVALID_TRANSITION',
      'This status change is not possible.',
    );
    const addition = pendingAddition(order);
    requireThat(
      addition?.id === additionId,
      409,
      'ADDITION_CHANGED',
      'This addition has already been reviewed.',
    );
    if (decision === 'accepted') {
      order.items.push(...addition.items);
      const pricing = repriceOrder(order);
      syncPromoRedemptions(store, order, pricing.promoAmounts);
      if (addition.note) order.note = [order.note, addition.note].filter(Boolean).join('\n');
      const elapsed = order.preparationStartedAt
        ? Math.max(0, (Date.now() - Date.parse(order.preparationStartedAt)) / 1000)
        : 0;
      order.preparationSeconds =
        Math.ceil(Math.max(elapsed, order.preparationSeconds ?? 0)) +
        estimatePreparation(
          store,
          addition.items,
          addition.note,
          order.id,
          order.serviceTargetSeconds,
        );
    }
    addition.status = decision;
    addition.decidedAt = new Date().toISOString();
    order.updatedAt = addition.decidedAt;
    order.version++;
    store.saveOrder(order);
    store.audit(actor, `order.addition_${decision}`, id);
    return store.order(id)!;
  })();
}
