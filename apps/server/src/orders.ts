import { createHmac, randomUUID } from 'node:crypto';
import {
  nextStatuses,
  type Checkout,
  type Order,
  type OrderStatus,
  type OrderItem,
} from '@duckling/contracts';
import { digest, secret, type Principal } from './auth.js';
import type { Store } from './db.js';
import { requireThat } from './errors.js';
import { acceptance } from './acceptance.js';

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
export function orderItems(store: Store, input: Checkout): OrderItem[] {
  const settings = store.settings;
  const products = store.products();
  return input.items.map((line) => {
    const product = products.find((p) => p.id === line.productId);
    requireThat(
      product && product.available && !product.archived,
      409,
      'PRODUCT_UNAVAILABLE',
      'An item is no longer available. Please review your cart.',
    );
    requireThat(
      product.version === line.version,
      409,
      'CATALOG_CHANGED',
      'The menu has changed. Please review your cart.',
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
    return {
      productId: product.id,
      name: product.name,
      quantity: line.quantity,
      preparationSeconds: product.preparationSeconds ?? 0,
      unitPrice: settings.pricesEnabled
        ? product.price + options.reduce((n, o) => n + o.price, 0)
        : 0,
      options: options.map((o) => ({
        id: o.id,
        name: o.name,
        price: settings.pricesEnabled ? o.price : 0,
      })),
      note: line.note,
    };
  });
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
  const scope = principal.userId ?? principal.invitationId!;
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
    requireThat(
      principal.kind === 'staff' || acceptance(settings).isOpen,
      409,
      'SHOP_CLOSED',
      'The café is not accepting orders.',
    );
    const items = orderItems(store, input);
    const at = new Date().toISOString();
    const number = (
      store.sqlite
        .prepare("UPDATE counters SET value=value+1 WHERE name='orders' RETURNING value")
        .get() as { value: number }
    ).value;
    const status =
      principal.kind === 'staff' || acceptance(settings).autoAccept ? 'accepted' : 'pending';
    const order: Order = {
      id: randomUUID(),
      number,
      status,
      version: 1,
      source: principal.kind === 'staff' ? 'pos' : 'guest',
      items,
      note: input.note,
      total: items.reduce((n, i) => n + i.quantity * i.unitPrice, 0),
      pricesEnabled: settings.pricesEnabled,
      currency: settings.currency,
      preparationSeconds: items.reduce(
        (sum, item) => sum + item.quantity * (item.preparationSeconds ?? 0),
        0,
      ),
      ...(status === 'accepted' && !settings.detailedPreparation
        ? { preparationStartedAt: at }
        : {}),
      createdAt: at,
      updatedAt: at,
      history: [{ status, at, actor: principal.username ?? 'guest' }],
    };
    const token = trackingToken(store, order.id);
    store.sqlite
      .prepare('INSERT INTO orders VALUES (?,?,?,?)')
      .run(order.id, number, JSON.stringify(order), digest(token));
    store.sqlite
      .prepare('INSERT INTO idempotency VALUES (?,?,?,?)')
      .run(scope, key, requestHash, order.id);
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
    requireThat(
      !order.editingUntil,
      409,
      'ORDER_EDITING',
      'The guest is editing this order. Please wait.',
    );
    order.status = status;
    order.version++;
    order.updatedAt = new Date().toISOString();
    if (status === 'preparing' || (status === 'accepted' && !store.settings.detailedPreparation))
      order.preparationStartedAt ??= order.updatedAt;
    order.history.push({ status, at: order.updatedAt, actor });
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
