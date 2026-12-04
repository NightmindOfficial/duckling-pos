import type { Store } from './db.js';
import { changeStatus } from './orders.js';

/** Only unanswered requests expire. An active guest edit keeps its existing lease. */
export function rejectExpiredOrders(store: Store, now = Date.now()) {
  const minutes = store.settings.autoRejectAfterMinutes;
  if (!minutes) return [];
  const deadline = now - minutes * 60000;
  const reason =
    store.settings.locale === 'de'
      ? `Die Bestellung wurde nicht innerhalb von ${minutes} Minuten angenommen.`
      : `The order was not accepted within ${minutes} minutes.`;
  return store
    .activeOrders()
    .filter(
      (order) =>
        order.status === 'pending' &&
        !order.editingUntil &&
        Date.parse(order.createdAt) <= deadline,
    )
    .map((order) => changeStatus(store, order.id, order.version, 'rejected', 'system', reason).id);
}
