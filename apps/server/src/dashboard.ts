import { venueDate, venueTime, type Dashboard } from '@duckling/contracts';
import type { Store } from './db.js';

export function dashboard(store: Store, now = new Date()): Dashboard {
  const { timezone, currency } = store.settings;
  const bounds = (offset: number) => [
    venueTime(venueDate(timezone, now, offset), '00:00', timezone)[0]!.toISOString(),
    venueTime(venueDate(timezone, now, offset + 1), '00:00', timezone)[0]!.toISOString(),
  ];
  const [start, end] = bounds(0);
  const range = "json_extract(data,'$.createdAt') >= ? AND json_extract(data,'$.createdAt') < ?";
  const today = store.sqlite
    .prepare(
      `SELECT count(*) AS orders,
    coalesce(sum(json_extract(data,'$.status')='completed'),0) AS completed,
    coalesce(sum(json_extract(data,'$.status')='cancelled'),0) AS cancelled,
    coalesce(sum(json_extract(data,'$.status')='rejected'),0) AS rejected,
    coalesce(sum(json_extract(data,'$.source')='guest'),0) AS guests,
    coalesce(sum(json_extract(data,'$.source')='pos'),0) AS pos,
    coalesce(sum(CASE WHEN json_extract(data,'$.pricesEnabled')=1 AND json_extract(data,'$.currency')=? AND json_extract(data,'$.status') NOT IN ('cancelled','rejected') THEN json_extract(data,'$.total') ELSE 0 END),0) AS orderValue
    FROM orders WHERE ${range}`,
    )
    .get(currency, start, end) as Omit<Dashboard['today'], 'averagePreparationSeconds'>;
  const preparation = store.sqlite
    .prepare(
      `SELECT avg((julianday((SELECT json_extract(h.value,'$.at') FROM json_each(orders.data,'$.history') h WHERE json_extract(h.value,'$.status')='ready' ORDER BY json_extract(h.value,'$.at') LIMIT 1))-julianday(json_extract(data,'$.preparationStartedAt')))*86400) AS seconds FROM orders WHERE ${range} AND json_extract(data,'$.status') IN ('ready','completed') AND json_extract(data,'$.preparationStartedAt') IS NOT NULL`,
    )
    .get(start, end) as { seconds: number | null };
  const counts = store.sqlite
    .prepare(
      "SELECT json_extract(data,'$.status') AS status,count(*) AS count FROM orders WHERE json_extract(data,'$.status') IN ('pending','accepted','preparing','ready') GROUP BY status",
    )
    .all() as { status: string; count: number }[];
  const count = (status: string) => counts.find((row) => row.status === status)?.count ?? 0;
  const overdue = store.sqlite
    .prepare(
      "SELECT count(*) AS count FROM orders WHERE json_extract(data,'$.status') IN ('accepted','preparing') AND json_extract(data,'$.preparationSeconds') > 0 AND (julianday(?) - julianday(json_extract(data,'$.preparationStartedAt')))*86400 > json_extract(data,'$.preparationSeconds')",
    )
    .get(now.toISOString()) as { count: number };
  const trend = Array.from({ length: 7 }, (_, i) => i - 6).map((offset) => ({
    date: venueDate(timezone, now, offset).toISOString().slice(0, 10),
    orders: (
      store.sqlite
        .prepare(`SELECT count(*) AS count FROM orders WHERE ${range}`)
        .get(...bounds(offset)) as { count: number }
    ).count,
  }));
  const popular = store.sqlite
    .prepare(
      `SELECT json_extract(item.value,'$.name') AS name,cast(sum(json_extract(item.value,'$.quantity')) AS INTEGER) AS quantity FROM orders, json_each(orders.data,'$.items') item WHERE ${range} AND json_extract(data,'$.status') NOT IN ('cancelled','rejected') GROUP BY json_extract(item.value,'$.productId'),name ORDER BY quantity DESC,name LIMIT 5`,
    )
    .all(start, end) as Dashboard['popular'];
  return {
    generatedAt: now.toISOString(),
    today: {
      ...today,
      averagePreparationSeconds:
        preparation.seconds === null ? null : Math.max(0, Math.round(preparation.seconds)),
    },
    active: {
      pending: count('pending'),
      preparing: count('accepted') + count('preparing'),
      ready: count('ready'),
      overdue: overdue.count,
    },
    trend,
    popular,
  };
}
