import type { OrderItem } from '@duckling/contracts';
import type { Store } from './db.js';

/** A transparent heuristic, not a promised completion time. Repeated items share work. */
export function estimatePreparation(
  store: Store,
  items: OrderItem[],
  note: string,
  excludeId?: string,
  target = store.settings.serviceTargetSeconds,
) {
  const units = items.reduce((sum, item) => sum + item.quantity, 0);
  const variety = new Set(items.map((item) => item.productId)).size;
  const options = items.reduce(
    (sum, item) => sum + item.options.length * Math.sqrt(item.quantity),
    0,
  );
  const notes = [note, ...items.map((item) => item.note)].filter((text) => text.trim());
  const volume = 1 + 0.32 * (Math.sqrt(Math.max(1, units)) - 1);
  const complexity =
    1 +
    0.18 * Math.max(0, variety - 1) +
    0.05 * options +
    0.12 * notes.length +
    0.025 * Math.min(10, notes.join('').length / 40);
  const active = (
    store.sqlite
      .prepare(
        "SELECT count(*) AS n FROM orders WHERE json_extract(data,'$.status') IN ('pending','accepted','preparing') AND id<>?",
      )
      .get(excludeId ?? '') as { n: number }
  ).n;
  const load = 1 + Math.min(2, active * 0.18);
  return Math.max(5, Math.ceil((target * volume * complexity * load) / 5) * 5);
}
