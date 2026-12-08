import { afterEach, expect, it, vi } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { Store } from './db.js';
import { changeStatus, createOrder } from './orders.js';
import { estimatePreparation } from './estimates.js';
import { resetBucket } from './pickup.js';
import type { Checkout, OrderItem } from '@duckling/contracts';
import type { Principal } from './auth.js';

const cleanup: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  vi.useRealTimers();
  for (const close of cleanup.splice(0).reverse()) await close();
});
const owner: Principal = {
  kind: 'staff',
  sessionHash: 'owner',
  userId: 'owner',
  role: 'admin',
  username: 'Owner',
};
async function fixture() {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'duckling-pickup-')),
    store = new Store(dir);
  cleanup.push(
    () => rm(dir, { recursive: true, force: true }),
    async () => {
      store.sqlite.close();
    },
  );
  await store.migrate();
  store.settings = { ...store.settings, isOpen: true };
  const product = {
    name: 'Cappuccino',
    description: '',
    categoryId: 'coffee',
    price: 300,
    available: true,
    archived: false,
    image: '',
    color: '#e4ebd9',
    sort: 0,
    groups: [],
  };
  store.sqlite
    .prepare('INSERT INTO products VALUES (?,?,1)')
    .run('coffee', JSON.stringify(product));
  const input: Checkout = {
    items: [{ productId: 'coffee', version: 1, quantity: 1, optionIds: [], note: '' }],
    note: '',
  };
  return {
    store,
    input,
    create: (body = input, p = owner, key = randomUUID()) => createOrder(store, body, key, p),
  };
}
it('wraps within the configured digits, skips active codes and preserves unique order numbers within a second', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-30T10:00:00Z'));
  const f = await fixture();
  f.store.settings = { ...f.store.settings, pickup: { ...f.store.settings.pickup, digits: 1 } };
  const rows = Array.from({ length: 10 }, () => f.create().order);
  expect(rows.map((order) => order.pickupCode)).toEqual(
    Array.from({ length: 10 }, (_, i) => `#${i}`),
  );
  expect(() => f.create()).toThrow('All eligible pickup codes');
  changeStatus(f.store, rows[0].id, rows[0].version, 'cancelled', 'Owner');
  expect(() => f.create()).toThrow('All eligible pickup codes'); // That timestamp/code already exists.
  vi.setSystemTime(new Date('2026-11-30T10:00:01Z'));
  const next = f.create().order;
  expect(next.pickupCode).toBe('#0');
  expect(next.number).toBe(11);
  expect(next.orderNumber).toBe('20261130110001-#0');
  expect(new Set(f.store.orders().map((order) => order.orderNumber)).size).toBe(11);
});
it('applies invitation, source and global prefix overrides, including an explicitly empty prefix', async () => {
  const f = await fixture();
  f.store.sqlite
    .prepare(
      'INSERT INTO invitations(id,label,token_hash,created_at,display_name,pickup_prefix) VALUES (?,?,?,?,?,?)',
    )
    .run('friends', 'Internal', 'token', new Date().toISOString(), 'Jörg', 'X');
  const guest: Principal = { kind: 'guest', sessionHash: 'guest', invitationId: 'friends' };
  f.store.settings = {
    ...f.store.settings,
    pickup: { ...f.store.settings.pickup, defaultPrefix: '#', posPrefix: 'P', guestPrefix: 'G' },
  };
  expect(f.create().order.pickupCode).toBe('P000');
  const key = randomUUID(),
    result = f.create(f.input, guest, key);
  expect(result.order.pickupCode).toBe('X000');
  expect(f.create(f.input, guest, key).order.id).toBe(result.order.id);
  expect(
    (
      f.store.sqlite
        .prepare('SELECT order_count AS n FROM invitations WHERE id=?')
        .get('friends') as { n: number }
    ).n,
  ).toBe(1);
  f.store.sqlite.prepare('UPDATE invitations SET pickup_prefix=NULL WHERE id=?').run('friends');
  expect(f.create(f.input, guest).order.pickupCode).toBe('G000');
  f.store.sqlite.prepare("UPDATE invitations SET pickup_prefix='' WHERE id=?").run('friends');
  expect(f.create(f.input, guest).order.pickupCode).toBe('000');
  f.store.settings = {
    ...f.store.settings,
    pickup: { ...f.store.settings.pickup, posPrefix: null },
  };
  expect(f.create().order.pickupCode).toBe('#000');
});
it('resets using local days, Monday weeks and distinct repeated daylight-saving hours without duplicating active codes', async () => {
  const f = await fixture(),
    base = f.store.settings;
  expect(
    resetBucket(new Date('2026-11-29T23:30:00Z'), {
      ...base,
      pickup: { ...base.pickup, reset: 'daily' },
    }),
  ).toBe('day:20261130');
  expect(
    resetBucket(new Date('2026-11-30T12:00:00Z'), {
      ...base,
      pickup: { ...base.pickup, reset: 'weekly' },
    }),
  ).toBe('week:2026-11-30');
  expect(
    resetBucket(new Date('2026-11-29T12:00:00Z'), {
      ...base,
      pickup: { ...base.pickup, reset: 'weekly' },
    }),
  ).toBe('week:2026-11-23');
  const settings = { ...base, pickup: { ...base.pickup, reset: 'hourly' } };
  expect(resetBucket(new Date('2026-10-25T00:30:00Z'), settings)).not.toBe(
    resetBucket(new Date('2026-10-25T01:30:00Z'), settings),
  );
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-30T12:00:00Z'));
  f.store.settings = { ...base, pickup: { ...base.pickup, reset: 'daily' } };
  const first = f.create().order;
  vi.setSystemTime(new Date('2026-12-01T12:00:00Z'));
  expect(f.create().order.pickupCode).toBe('#001');
  changeStatus(f.store, first.id, first.version, 'cancelled', 'Owner');
  vi.setSystemTime(new Date('2026-12-02T12:00:00Z'));
  expect(f.create().order.pickupCode).toBe('#000');
});
it('uses every city exactly once per random round and never duplicates an active phrase, even after a language change', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-30T12:00:00Z'));
  const f = await fixture();
  f.store.settings = {
    ...f.store.settings,
    pickup: { ...f.store.settings.pickup, mode: 'phrases', defaultPrefix: 'IGNORED' },
  };
  const first = Array.from({ length: 250 }, () => f.create().order);
  expect(new Set(first.map((order) => order.pickupCode)).size).toBe(250);
  expect(first.every((order) => !order.pickupCode!.startsWith('IGNORED'))).toBe(true);
  f.store.settings = {
    ...f.store.settings,
    pickup: { ...f.store.settings.pickup, phraseLocale: 'en' },
  };
  expect(() => f.create()).toThrow('All eligible pickup codes');
  f.store.sqlite.prepare("UPDATE orders SET data=json_set(data,'$.status','cancelled')").run();
  vi.setSystemTime(new Date('2026-11-30T12:00:01Z'));
  const second = Array.from({ length: 250 }, () => f.create().order);
  expect(new Set(second.map((order) => order.pickupPhraseId)).size).toBe(250);
  const counts = new Map<string, number>();
  for (const order of [...first, ...second])
    counts.set(order.pickupPhraseId!, 1 + (counts.get(order.pickupPhraseId!) ?? 0));
  expect([...counts.values()].every((count) => count === 2)).toBe(true);
});
it('estimates batch work sublinearly and accounts for variety, options, notes and live preparation load', async () => {
  const f = await fixture();
  const item: OrderItem = {
    productId: 'coffee',
    name: 'Coffee',
    quantity: 1,
    unitPrice: 0,
    options: [],
    note: '',
  };
  const one = estimatePreparation(f.store, [item], '');
  expect(one).toBe(180);
  const ten = estimatePreparation(f.store, [{ ...item, quantity: 10 }], '');
  expect(ten).toBeGreaterThan(one);
  expect(ten).toBeLessThan(one * 3);
  expect(
    estimatePreparation(
      f.store,
      [
        { ...item, quantity: 5 },
        { ...item, productId: 'cake', quantity: 5 },
      ],
      '',
    ),
  ).toBeGreaterThan(ten);
  expect(
    estimatePreparation(
      f.store,
      [{ ...item, options: [{ id: 'oat', name: 'Oat', price: 0 }], note: 'Extra hot please' }],
      'Separate cups',
    ),
  ).toBeGreaterThan(one);
  const order = f.create().order;
  expect(estimatePreparation(f.store, [item], '')).toBeGreaterThan(one);
  changeStatus(f.store, order.id, order.version, 'ready', 'Owner');
  expect(estimatePreparation(f.store, [item], '')).toBe(one);
});

it('upgrades legacy identities and invitation counts without rewriting historical estimates', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-30T12:00:00Z'));
  const f = await fixture();
  f.store.sqlite
    .prepare('INSERT INTO invitations(id,label,token_hash,created_at) VALUES (?,?,?,?)')
    .run('legacy', 'Legacy', 'legacy-token', new Date().toISOString());
  const result = f.create(f.input, { kind: 'guest', sessionHash: 'guest', invitationId: 'legacy' });
  f.store.sqlite
    .prepare('INSERT INTO idempotency VALUES (?,?,?,?)')
    .run('legacy', 'retry-key', 'same', result.order.id);
  f.store.sqlite.exec(
    "DROP INDEX orders_order_number; DROP INDEX orders_active_pickup; ALTER TABLE invitations DROP COLUMN display_name; ALTER TABLE invitations DROP COLUMN pickup_prefix; ALTER TABLE invitations DROP COLUMN order_count; DELETE FROM migrations WHERE name='0004_pickup_and_service.sql'; DELETE FROM settings WHERE key LIKE 'pickup:%';",
  );
  f.store.sqlite
    .prepare(
      "UPDATE orders SET data=json_set(json_remove(data,'$.pickupCode','$.pickupKey','$.pickupPhraseId','$.orderNumber','$.serviceTargetSeconds'),'$.preparationSeconds',45)",
    )
    .run();
  f.store.sqlite.prepare("UPDATE products SET data=json_set(data,'$.preparationSeconds',45)").run();
  await f.store.migrate();
  const old = f.store.order(result.order.id)!;
  expect(old).toMatchObject({
    pickupCode: '#001',
    orderNumber: '20261130130000-#001',
    preparationSeconds: 45,
  });
  expect((f.store.products()[0] as any).preparationSeconds).toBeUndefined();
  expect(
    f.store.sqlite
      .prepare(
        'SELECT order_count AS n,display_name AS name,pickup_prefix AS prefix FROM invitations WHERE id=?',
      )
      .get('legacy'),
  ).toEqual({ n: 1, name: '', prefix: null });
  expect(f.create().order.pickupCode).toBe('#000');
});
