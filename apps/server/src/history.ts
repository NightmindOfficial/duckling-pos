import type { HistoryQuery, HistoryPage } from '@duckling/contracts';
import { venueTime } from '@duckling/contracts';
import type { Store } from './db.js';
import { requireThat } from './errors.js';

/** Count and page share a snapshot. Later pages exclude orders created after the first page. */
export function orderHistory(store: Store, query: HistoryQuery): HistoryPage {
  requireThat(
    !query.from || !query.to || query.from <= query.to,
    400,
    'INVALID_DATE_RANGE',
    'The end date must not be before the start date.',
  );
  return store.sqlite.transaction(() => {
    const through =
      query.through ??
      (
        store.sqlite.prepare('SELECT coalesce(max(number),0) AS n FROM orders').get() as {
          n: number;
        }
      ).n;
    const clauses = ['number <= ?'],
      values: (string | number)[] = [through];
    for (const key of ['status', 'source', 'serviceMode'] as const)
      if (query[key]) {
        clauses.push(`json_extract(data,'$.${key}') = ?`);
        values.push(query[key]!);
      }
    if (query.q?.trim()) {
      const needle = query.q.trim().normalize('NFKC').toLocaleLowerCase('und');
      clauses.push(
        "(instr(unicode_fold(json_extract(data,'$.pickupCode')),?) > 0 OR instr(unicode_fold(json_extract(data,'$.orderNumber')),?) > 0 OR EXISTS (SELECT 1 FROM json_each(orders.data,'$.items') i WHERE instr(unicode_fold(json_extract(i.value,'$.name')),?) > 0))",
      );
      values.push(needle, needle, needle);
    }
    if (query.from) {
      clauses.push("json_extract(data,'$.createdAt') >= ?");
      values.push(
        venueTime(
          new Date(`${query.from}T00:00:00Z`),
          '00:00',
          store.settings.timezone,
        )[0]!.toISOString(),
      );
    }
    if (query.to) {
      const next = new Date(`${query.to}T00:00:00Z`);
      next.setUTCDate(next.getUTCDate() + 1);
      clauses.push("json_extract(data,'$.createdAt') < ?");
      values.push(venueTime(next, '00:00', store.settings.timezone)[0]!.toISOString());
    }
    const where = clauses.join(' AND ');
    const total = (
      store.sqlite.prepare(`SELECT count(*) AS n FROM orders WHERE ${where}`).get(...values) as {
        n: number;
      }
    ).n;
    const pageCount = Math.max(1, Math.ceil(total / query.limit)),
      page = Math.min(query.page, pageCount);
    const rows = store.sqlite
      .prepare(`SELECT data FROM orders WHERE ${where} ORDER BY number DESC LIMIT ? OFFSET ?`)
      .all(...values, query.limit, (page - 1) * query.limit) as { data: string }[];
    return {
      items: rows.map((row) => store.withEdit(JSON.parse(row.data))),
      total,
      page,
      pageCount,
      limit: query.limit,
      through,
    };
  })();
}
