import type { Checkout, Order } from '@duckling/contracts';
import { digest, sameSecret, secret } from './auth.js';
import type { Store } from './db.js';
import { requireThat } from './errors.js';
import { orderItems } from './orders.js';

const leaseSeconds = 60;
const editable = (store: Store, order: Order) =>
  order.status === 'pending' || (order.status === 'accepted' && store.settings.detailedPreparation);
export function beginEdit(store: Store, id: string, version: number, lease?: string) {
  return store.sqlite.transaction(() => {
    const order = store.order(id)!;
    requireThat(
      editable(store, order) && order.version === version,
      409,
      'ORDER_CHANGED',
      'This order can no longer be edited.',
    );
    const current = store.sqlite
      .prepare('SELECT * FROM order_edits WHERE order_id=? AND expires_at>?')
      .get(id, new Date().toISOString()) as { lease_hash: string } | undefined;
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
        'INSERT INTO order_edits VALUES (?,?,?) ON CONFLICT(order_id) DO UPDATE SET lease_hash=excluded.lease_hash,expires_at=excluded.expires_at',
      )
      .run(id, digest(token), until);
    if (!current) {
      order.version++;
      store.saveOrder(order);
    }
    return { lease: token, order: store.order(id)! };
  })();
}
function checkLease(store: Store, id: string, lease: string) {
  const row = store.sqlite
    .prepare('SELECT * FROM order_edits WHERE order_id=? AND expires_at>?')
    .get(id, new Date().toISOString()) as { lease_hash: string } | undefined;
  requireThat(
    row && sameSecret(row.lease_hash, digest(lease)),
    409,
    'EDIT_EXPIRED',
    'Your editing time expired. Open the order again.',
  );
}
export function finishEdit(
  store: Store,
  id: string,
  lease: string,
  input?: Checkout & { version: number },
): Order {
  return store.sqlite.transaction(() => {
    checkLease(store, id, lease);
    const order = store.order(id)!;
    requireThat(
      editable(store, order) && (!input || input.version === order.version),
      409,
      'ORDER_CHANGED',
      'This order can no longer be edited.',
    );
    if (input) {
      order.items = orderItems(store, input);
      order.preparationSeconds = order.items.reduce(
        (sum, item) => sum + item.quantity * (item.preparationSeconds ?? 0),
        0,
      );
      order.note = input.note;
      order.total = order.items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
      order.pricesEnabled = store.settings.pricesEnabled;
      order.currency = store.settings.currency;
      order.updatedAt = new Date().toISOString();
      store.audit('guest', 'order.edited', id);
    }
    store.sqlite.prepare('DELETE FROM order_edits WHERE order_id=?').run(id);
    order.version++;
    store.saveOrder(order);
    return store.order(id)!;
  })();
}
