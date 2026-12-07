import { rejectExpiredOrders } from './acceptance-expiry.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, rm, readdir, writeFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import { WebSocket } from 'ws';
import { createApp } from './app.js';
import { backup } from './backup.js';
import { restore } from './restore.js';
import { beforeUpdate } from './maintenance.js';
import { Store } from './db.js';
import { acceptance, scheduleOverlaps } from './acceptance.js';
import { defaultSettings } from './db.js';
import { sanitizeLogo } from './media.js';
import { createOrder } from './orders.js';
import { availableAt, validAvailability } from '@duckling/contracts';
import { nextAvailableAt, orderReasonDefinitions } from '@duckling/contracts';
import sharp from 'sharp';
import { seed } from '../../../tests/fixtures/menu.js';

const cleanup: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const fn of cleanup.splice(0).reverse()) await fn();
});
async function fixture(empty = false) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'duckling-test-'));
  const { app, store } = await createApp({
    dataDir: dir,
    setupCode: 'test-setup-code-123456',
    serveAssets: false,
    scheduledBackups: false,
  });
  cleanup.push(
    () => rm(dir, { recursive: true, force: true }),
    () => app.close(),
  );
  const request = (
    method: any,
    url: string,
    payload?: unknown,
    cookie?: string,
    extra: Record<string, string> = {},
  ) =>
    app.inject({
      method,
      url: `/api/v1${url}`,
      payload,
      headers: { 'x-duckling-request': '1', ...(cookie ? { cookie } : {}), ...extra },
    });
  const setup = await request('POST', '/setup', {
    code: 'test-setup-code-123456',
    username: 'owner',
    password: 'a-long-test-password',
  });
  expect(setup.statusCode, setup.body).toBe(200);
  const owner = `duckling_session=${setup.cookies[0].value}`;
  if (!empty) {
    seed(store);
    store.settings = { ...store.settings, isOpen: true, pickupDisplayEnabled: true };
  }
  const catalog = (await request('GET', '/catalog', undefined, owner)).json();
  const product = catalog.products.find((p: any) => p.name === 'Espresso');
  const input = {
    items: [
      {
        productId: product?.id,
        version: product?.version,
        quantity: 2,
        optionIds: [],
        note: 'Carefully please',
      },
    ],
    note: 'Test',
  };
  const invite = (await request('POST', '/admin/invitations', { label: 'Friends' }, owner)).json();
  const redeemed = await request('POST', '/invitations/redeem', { code: invite.code });
  const guest = `duckling_session=${redeemed.cookies[0].value}`;
  return { app, store, dir, request, owner, guest, input, product, invite };
}

it('accepts every predefined cancellation reason through HTTP and removes cancelled orders from active work', async () => {
  const f = await fixture();
  for (const reason of orderReasonDefinitions.filter((r) =>
    (r.statuses as readonly string[]).includes('cancelled'),
  )) {
    const placed = (
      await f.request('POST', '/orders', f.input, f.owner, { 'idempotency-key': randomUUID() })
    ).json();
    let order = placed.order;
    if ('readyOnly' in reason)
      order = (
        await f.request(
          'POST',
          `/orders/${order.id}/status`,
          { version: order.version, status: 'ready' },
          f.owner,
        )
      ).json();
    const cancelled = await f.request(
      'POST',
      `/orders/${order.id}/status`,
      { version: order.version, status: 'cancelled', reasonCode: reason.id },
      f.owner,
    );
    expect(cancelled.statusCode, cancelled.body).toBe(200);
    expect(cancelled.json()).toMatchObject({ status: 'cancelled', statusReason: reason.de });
    expect(f.store.activeOrders().some((o) => o.id === order.id)).toBe(false);
    expect(
      (
        await f.request('GET', '/tracking', undefined, undefined, {
          'x-order-token': placed.trackingToken,
        })
      ).json().status,
    ).toBe('cancelled');
  }
});

describe('promo codes', () => {
  it('applies whole categories to current and future products while preserving historical scope', async () => {
    const f = await prepared();
    const categoryId = f.product.categoryId;
    const result = await f.request(
      'POST',
      '/admin/promotions',
      promo({ code: 'CATEGORY', categoryIds: [categoryId], showOnProducts: true }),
      f.owner,
    );
    expect(result.statusCode, result.body).toBe(200);
    const selected = (
      await f.request(
        'POST',
        '/promotions/quote',
        { ...f.input, promoCodes: ['CATEGORY'] },
        f.guest,
      )
    ).json();
    expect(selected.promos[0]).toMatchObject({
      categoryIds: [categoryId],
      productIds: [],
      eligibleProductIds: expect.arrayContaining([f.product.id]),
    });
    const created = await f.request(
      'POST',
      '/admin/products',
      {
        categoryId,
        name: 'New category product',
        description: '',
        price: 300,
        available: true,
        archived: false,
        image: '',
        color: '#ffffff',
        sort: 100,
        groups: [],
      },
      f.owner,
    );
    expect(created.statusCode, created.body).toBe(200);
    const newProduct = created.json();
    const placed = (
      await f.request(
        'POST',
        '/orders',
        {
          items: [
            {
              productId: newProduct.id,
              version: newProduct.version,
              quantity: 1,
              optionIds: [],
              note: '',
            },
          ],
          note: '',
          serviceMode: 'takeaway',
          promoCodes: ['CATEGORY'],
        },
        f.guest,
        { 'idempotency-key': randomUUID() },
      )
    ).json().order;
    expect(placed.total).toBe(180);
    expect(placed.promos[0].eligibleProductIds).toContain(newProduct.id);
    expect(selected.promos[0].eligibleProductIds).not.toContain(newProduct.id);
    const invalid = await f.request(
      'POST',
      '/admin/promotions',
      promo({ code: 'MISSINGCAT', categoryIds: ['missing'] }),
      f.owner,
    );
    expect(invalid.json().code).toBe('INVALID_PROMO_CATEGORIES');
  });
  it('rejects conflicting manual codes without displacing mandatory automatic offers', async () => {
    const f = await prepared();
    await f.request(
      'POST',
      '/admin/promotions',
      promo({ code: 'AUTO', automatic: true, combinable: false }),
      f.owner,
    );
    await f.request('POST', '/admin/promotions', promo({ code: 'MANUAL' }), f.owner);
    const rejected = await f.request(
      'POST',
      '/promotions/quote',
      { ...f.input, promoCodes: ['AUTO', 'MANUAL'] },
      f.guest,
    );
    expect(rejected.statusCode).toBe(409);
    expect(rejected.json()).toMatchObject({
      code: 'PROMO_COMBINATION',
      details: { blockingCode: 'AUTO' },
      error: expect.stringContaining('AUTO'),
    });
    expect(
      (await f.request('POST', '/promotions/quote', f.input, f.guest))
        .json()
        .promos.map((p: any) => p.code),
    ).toEqual(['AUTO']);
  });

  it('keeps dormant codes without blocking checkout, charging a use or printing a deduction', async () => {
    const f = await prepared();
    await f.request(
      'POST',
      '/admin/promotions',
      promo({ code: 'LATER', minimum: 600, maximumUses: 1 }),
      f.owner,
    );
    const input = { ...f.input, promoCodes: ['LATER'] };
    const quote = await f.request('POST', '/promotions/quote', input, f.guest);
    expect(quote.statusCode, quote.body).toBe(200);
    expect(quote.json()).toMatchObject({
      total: 432,
      problems: [{ kind: 'minimum', minimum: 600, missing: 120 }],
    });
    const placed = await f.request('POST', '/orders', input, f.guest, {
      'idempotency-key': randomUUID(),
    });
    expect(placed.statusCode, placed.body).toBe(201);
    expect(placed.json().order.promos[0].code).toBe('LATER');
    expect(placed.json().order.discounts.filter((d: any) => d.source === 'promo')).toEqual([]);
    expect((await f.request('GET', '/admin/promotions', undefined, f.owner)).json()[0].uses).toBe(
      0,
    );
    const lock = (
      await f.request(
        'POST',
        '/tracking/edit',
        { version: placed.json().order.version },
        undefined,
        { 'x-order-token': placed.json().trackingToken },
      )
    ).json();
    const edited = await f.request(
      'PUT',
      '/tracking/edit',
      {
        ...input,
        items: [{ ...f.input.items[0], quantity: 3 }],
        version: lock.order.version,
        lease: lock.lease,
      },
      undefined,
      { 'x-order-token': placed.json().trackingToken },
    );
    expect(edited.statusCode, edited.body).toBe(200);
    expect(edited.json().total).toBe(558);
    expect((await f.request('GET', '/admin/promotions', undefined, f.owner)).json()[0].uses).toBe(
      1,
    );
  });
  it('enforces automatic offers even when omitted, hides private offers and checks eligibility before consuming uses', async () => {
    const f = await prepared();
    await f.request(
      'POST',
      '/admin/promotions',
      promo({ code: 'AUTO', automatic: true, minimum: 600, maximumUses: 1 }),
      f.owner,
    );
    await f.request('POST', '/admin/promotions', promo({ code: 'HIDDEN' }), f.owner);
    await f.request(
      'POST',
      '/admin/promotions',
      promo({ code: 'VISIBLE', showOnProducts: true, productIds: [f.product.id] }),
      f.owner,
    );
    expect(
      (await f.request('GET', '/catalog', undefined, f.guest))
        .json()
        .promotions.map((p: any) => p.code),
    ).toEqual(['AUTO', 'VISIBLE']);
    const before = (await f.request('POST', '/promotions/quote', f.input, f.guest)).json();
    expect(before.promos).toEqual([]);
    const input = { ...f.input, items: [{ ...f.input.items[0], quantity: 3 }], promoCodes: [] };
    const order = (
      await f.request('POST', '/orders', input, f.guest, { 'idempotency-key': randomUUID() })
    ).json().order;
    expect(order.promos).toMatchObject([{ code: 'AUTO', automatic: true }]);
    expect(order.total).toBe(558);
    expect((await f.request('POST', '/promotions/quote', input, f.guest)).json().promos).toEqual(
      [],
    );
    expect(
      (await f.request('GET', '/catalog', undefined, f.guest))
        .json()
        .promotions.map((p: any) => p.code),
    ).toEqual(['VISIBLE']);
  });
  it('keeps method-specific codes selected but applies only codes for the current method', async () => {
    const f = await prepared();
    await f.request(
      'POST',
      '/admin/promotions',
      promo({ code: 'HERE', serviceModes: ['dine-in'] }),
      f.owner,
    );
    const input = { ...f.input, promoCodes: ['HERE'] };
    const takeaway = (await f.request('POST', '/promotions/quote', input, f.guest)).json();
    expect(takeaway).toMatchObject({
      total: 432,
      promos: [{ code: 'HERE' }],
      problems: [{ kind: 'method', serviceModes: ['dine-in'] }],
    });
    expect(
      (
        await f.request('POST', '/promotions/quote', { ...input, serviceMode: 'dine-in' }, f.guest)
      ).json().total,
    ).toBe(380);
    f.store.settings = { ...f.store.settings, methodDiscountMode: 'dine-in' };
    expect(
      (
        await f.request('POST', '/promotions/quote', { ...input, serviceMode: 'dine-in' }, f.guest)
      ).json().total,
    ).toBe(342);
  });
  it('migrates existing single-code reservations without losing their usage', async () => {
    const f = await prepared();
    await f.request('POST', '/admin/promotions', promo({ code: 'LEGACY' }), f.owner);
    const order = (
      await f.request('POST', '/orders', { ...f.input, promoCode: 'LEGACY' }, f.owner, {
        'idempotency-key': randomUUID(),
      })
    ).json().order;
    f.store.sqlite.exec(`ALTER TABLE promo_redemptions RENAME TO new_redemptions;
      CREATE TABLE promo_redemptions(order_id TEXT PRIMARY KEY REFERENCES orders(id),promo_id TEXT NOT NULL REFERENCES promotions(id));
      INSERT INTO promo_redemptions SELECT * FROM new_redemptions;
      DROP TABLE new_redemptions;
      CREATE INDEX promo_redemptions_by_promo ON promo_redemptions(promo_id);
      DELETE FROM migrations WHERE name='0012_multiple_promotions.sql';`);
    await f.app.close();
    const reopened = await createApp({
      dataDir: f.dir,
      serveAssets: false,
      scheduledBackups: false,
    });
    cleanup.push(() => reopened.app.close());
    expect(reopened.store.order(order.id)!.promos![0]!.code).toBe('LEGACY');
    expect(reopened.store.sqlite.prepare('SELECT * FROM promo_redemptions').all()).toHaveLength(1);
    const columns = reopened.store.sqlite.prepare('PRAGMA table_info(promo_redemptions)').all() as {
      name: string;
      pk: number;
    }[];
    expect(columns.filter((c) => c.pk > 0).map((c) => c.name)).toEqual(['order_id', 'promo_id']);
  });
  it('accepts multiple codes in order, snapshots them and reserves each only once', async () => {
    const f = await prepared();
    await f.request('POST', '/admin/promotions', promo({ code: 'FIXED', maximumUses: 1 }), f.owner);
    await f.request(
      'POST',
      '/admin/promotions',
      promo({ code: 'QUARTER', type: 'percent', value: 2500, minimum: 480, maximumUses: 1 }),
      f.owner,
    );
    const input = {
      ...f.input,
      promoCodes: ['fixed', 'quarter'],
      discount: { type: 'amount', value: 10, description: '' },
    };
    const key = randomUUID();
    const placed = await f.request('POST', '/orders', input, f.owner, { 'idempotency-key': key });
    expect(placed.statusCode, placed.body).toBe(201);
    expect(placed.json().order).toMatchObject({
      total: 246,
      promos: [{ code: 'FIXED' }, { code: 'QUARTER' }],
    });
    expect(placed.json().order.discounts.map((d: any) => [d.source, d.amount])).toEqual([
      ['promo', 100],
      ['promo', 95],
      ['takeaway', 29],
      ['manual', 10],
    ]);
    expect(
      (await f.request('POST', '/orders', input, f.owner, { 'idempotency-key': key })).json().order
        .id,
    ).toBe(placed.json().order.id);
    expect(f.store.sqlite.prepare('SELECT * FROM promo_redemptions').all()).toHaveLength(2);
    const failed = await f.request('POST', '/orders', input, f.owner, {
      'idempotency-key': randomUUID(),
    });
    expect(failed.json().code).toBe('PROMO_REDEEMED');
    expect(f.store.sqlite.prepare('SELECT * FROM promo_redemptions').all()).toHaveLength(2);
    expect(
      (
        await f.request(
          'POST',
          '/promotions/quote',
          { ...f.input, promoCodes: ['FIXED', 'fixed'] },
          f.owner,
        )
      ).json().code,
    ).toBe('PROMO_DUPLICATE');
  });
  it('blocks exclusive combinations but keeps order-method and manual discounts usable', async () => {
    const f = await prepared();
    await f.request(
      'POST',
      '/admin/promotions',
      promo({ code: 'SOLO', combinable: false }),
      f.owner,
    );
    await f.request('POST', '/admin/promotions', promo({ code: 'SECOND' }), f.owner);
    const combined = await f.request(
      'POST',
      '/orders',
      { ...f.input, promoCodes: ['SOLO', 'SECOND'] },
      f.owner,
      { 'idempotency-key': randomUUID() },
    );
    expect(combined.json().code).toBe('PROMO_COMBINATION');
    expect(f.store.sqlite.prepare('SELECT * FROM promo_redemptions').all()).toHaveLength(0);
    f.store.settings = { ...f.store.settings, methodDiscountMode: 'dine-in' };
    const placed = await f.request(
      'POST',
      '/orders',
      {
        ...f.input,
        serviceMode: 'dine-in',
        promoCodes: ['SOLO'],
        discount: { type: 'amount', value: 10, description: '' },
      },
      f.owner,
      { 'idempotency-key': randomUUID() },
    );
    expect(placed.json().order).toMatchObject({ total: 332, methodDiscountMode: 'dine-in' });
    expect(placed.json().order.discounts.map((d: any) => d.source)).toEqual([
      'promo',
      'dine-in',
      'manual',
    ]);
  });
  it('exposes staff offers with eligibility reasons but does not publish codes in guest catalogs', async () => {
    const f = await prepared();
    await f.request(
      'POST',
      '/admin/promotions',
      promo({ code: 'HERE', productIds: [f.product.id], serviceModes: ['dine-in'] }),
      f.owner,
    );
    await f.request(
      'POST',
      '/admin/promotions',
      promo({ code: 'PERSONAL', invitationIds: [f.invite.id] }),
      f.owner,
    );
    const menu = (await f.request('GET', '/catalog', undefined, f.owner)).json();
    expect(menu.promotions.find((p: any) => p.code === 'HERE')).toMatchObject({
      valid: true,
      serviceModes: ['dine-in'],
    });
    expect(menu.promotions.find((p: any) => p.code === 'PERSONAL')).toMatchObject({
      valid: false,
      reason: 'This promo code is only available through selected invitation links.',
    });
    expect(
      (await f.request('GET', '/catalog', undefined, f.guest)).json().promotions,
    ).toBeUndefined();
    const wrong = await f.request(
      'POST',
      '/promotions/quote',
      { ...f.input, promoCodes: ['HERE'] },
      f.owner,
    );
    expect(wrong.statusCode).toBe(200);
    expect(wrong.json().problems[0]).toMatchObject({ kind: 'method', serviceModes: ['dine-in'] });
    expect(wrong.json().discounts.filter((d: any) => d.source === 'promo')).toEqual([]);
    f.store.settings = { ...f.store.settings, orderMethodsEnabled: false };
    expect(
      (await f.request('POST', '/promotions/quote', { ...f.input, promoCodes: ['HERE'] }, f.owner))
        .statusCode,
    ).toBe(200);
  });
  it('removes one saved offer during an edit without releasing the other redemption', async () => {
    const f = await prepared();
    await f.request('POST', '/admin/promotions', promo({ code: 'FIRST' }), f.owner);
    await f.request('POST', '/admin/promotions', promo({ code: 'SECOND', value: 50 }), f.owner);
    const placed = (
      await f.request('POST', '/orders', { ...f.input, promoCodes: ['FIRST', 'SECOND'] }, f.guest, {
        'idempotency-key': randomUUID(),
      })
    ).json();
    const headers = { 'x-order-token': placed.trackingToken };
    const lock = (
      await f.request(
        'POST',
        '/tracking/edit',
        { version: placed.order.version },
        undefined,
        headers,
      )
    ).json();
    const changed = await f.request(
      'PUT',
      '/tracking/edit',
      { ...f.input, promoCodes: ['SECOND'], version: lock.order.version, lease: lock.lease },
      undefined,
      headers,
    );
    expect(changed.statusCode, changed.body).toBe(200);
    expect(changed.json().promos.map((p: any) => p.code)).toEqual(['SECOND']);
    const codes = (await f.request('GET', '/admin/promotions', undefined, f.owner)).json();
    expect(codes.find((p: any) => p.code === 'FIRST').uses).toBe(0);
    expect(codes.find((p: any) => p.code === 'SECOND').uses).toBe(1);
  });
  const promo = (overrides = {}) => ({
    code: 'COFFEE10',
    description: 'Opening offer',
    type: 'amount',
    value: 100,
    minimum: 0,
    maximumDiscount: null,
    maximumUses: null,
    startsAt: null,
    endsAt: null,
    productIds: [],
    invitationIds: [],
    enabled: true,
    ...overrides,
  });
  async function prepared() {
    const f = await fixture();
    f.store.settings = {
      ...f.store.settings,
      pricesEnabled: true,
      promoCodesEnabled: true,
      discountsEnabled: true,
      orderMethodsEnabled: true,
      takeawayDiscountEnabled: true,
      takeawayDiscountPercent: 1000,
      detailedPreparation: true,
    };
    return { ...f, input: { ...f.input, serviceMode: 'takeaway' } };
  }
  it('applies ordered discounts authoritatively, quotes without spending a use and retries idempotently', async () => {
    const f = await prepared();
    expect(
      (await f.request('POST', '/admin/promotions', promo({ maximumUses: 1 }), f.owner)).statusCode,
    ).toBe(200);
    const input = {
      ...f.input,
      promoCode: 'coffee10',
      discount: { type: 'amount', value: 50, description: '' },
      items: [{ ...f.input.items[0], discount: { type: 'percent', value: 1000, description: '' } }],
    };
    for (let i = 0; i < 2; i++)
      expect((await f.request('POST', '/promotions/quote', input, f.owner)).json().total).toBe(258);
    const key = randomUUID(),
      placed = await f.request('POST', '/orders', input, f.owner, { 'idempotency-key': key });
    expect(placed.statusCode, placed.body).toBe(201);
    expect(placed.json().order.discounts.map((d: any) => [d.source, d.amount])).toEqual([
      ['promo', 100],
      ['takeaway', 38],
      ['manual', 50],
    ]);
    expect(placed.json().order.items[0].discount.amount).toBe(34);
    expect(
      (await f.request('POST', '/orders', input, f.owner, { 'idempotency-key': key })).json().order
        .id,
    ).toBe(placed.json().order.id);
    expect((await f.request('GET', '/admin/promotions', undefined, f.owner)).json()[0].uses).toBe(
      1,
    );
    expect(
      (
        await f.request('POST', '/orders', input, f.owner, { 'idempotency-key': randomUUID() })
      ).json().code,
    ).toBe('PROMO_REDEEMED');
    await f.request(
      'POST',
      `/orders/${placed.json().order.id}/status`,
      { version: 1, status: 'cancelled' },
      f.owner,
    );
    expect(
      (await f.request('POST', '/orders', input, f.owner, { 'idempotency-key': randomUUID() }))
        .statusCode,
    ).toBe(201);
  });
  it('enforces dates, minimums, product scopes, invitation scopes and absolute caps', async () => {
    const f = await prepared();
    for (const [code, overrides, expected] of [
      ['FUTURE', { startsAt: new Date(Date.now() + 600000).toISOString() }, 'PROMO_NOT_STARTED'],
      ['EXPIRED', { endsAt: new Date(Date.now() - 600000).toISOString() }, 'PROMO_EXPIRED'],
    ] as const) {
      await f.request('POST', '/admin/promotions', promo({ code, ...overrides }), f.owner);
      expect(
        (
          await f.request('POST', '/orders', { ...f.input, promoCode: code }, f.guest, {
            'idempotency-key': randomUUID(),
          })
        ).json().code,
      ).toBe(expected);
    }
    await f.request(
      'POST',
      '/admin/promotions',
      promo({
        code: 'INVITED',
        invitationIds: [f.invite.id],
        productIds: [f.product.id],
        type: 'percent',
        value: 5000,
        maximumDiscount: 50,
      }),
      f.owner,
    );
    expect(
      (
        await f.request('POST', '/orders', { ...f.input, promoCode: 'INVITED' }, f.owner, {
          'idempotency-key': randomUUID(),
        })
      ).json().code,
    ).toBe('PROMO_INVITATION');
    const placed = await f.request(
      'POST',
      '/orders',
      { ...f.input, promoCode: 'INVITED' },
      f.guest,
      { 'idempotency-key': randomUUID() },
    );
    expect(placed.statusCode, placed.body).toBe(201);
    expect(placed.json().order.total).toBe(387); // (480 - capped 50) - 10%
    expect(placed.json().order.promo.invitationIds).toBeUndefined();
    expect(
      (
        await f.request(
          'POST',
          '/admin/promotions',
          promo({ code: 'BAD', maximumUses: 0 }),
          f.owner,
        )
      ).statusCode,
    ).toBe(400);
    expect(
      (
        await f.request(
          'POST',
          '/admin/promotions',
          promo({ code: 'BAD', value: 10001, type: 'percent' }),
          f.owner,
        )
      ).json().code,
    ).toBe('INVALID_DISCOUNT');
  });
  it('reserves the final redemption atomically, releases rejections and prevents guest administration', async () => {
    const f = await prepared();
    await f.request('POST', '/admin/promotions', promo({ maximumUses: 1 }), f.owner);
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        f.request('POST', '/orders', { ...f.input, promoCode: 'COFFEE10' }, f.guest, {
          'idempotency-key': randomUUID(),
        }),
      ),
    );
    expect(results.filter((r) => r.statusCode === 201)).toHaveLength(1);
    expect(results.filter((r) => r.json().code === 'PROMO_REDEEMED')).toHaveLength(4);
    const placed = results.find((r) => r.statusCode === 201)!.json().order;
    await f.request(
      'POST',
      `/orders/${placed.id}/status`,
      { version: 1, status: 'rejected' },
      f.owner,
    );
    expect((await f.request('GET', '/admin/promotions', undefined, f.owner)).json()[0].uses).toBe(
      0,
    );
    expect((await f.request('POST', '/admin/promotions', promo(), f.guest)).statusCode).toBe(403);
    expect((await f.request('GET', '/admin/promotions', undefined, f.guest)).statusCode).toBe(403);
    f.store.settings = { ...f.store.settings, promoCodesEnabled: false };
    expect(
      (
        await f.request('POST', '/orders', { ...f.input, promoCode: 'COFFEE10' }, f.guest, {
          'idempotency-key': randomUUID(),
        })
      ).json().code,
    ).toBe('PROMO_DISABLED');
  });
  it('keeps snapshots on existing orders after code changes/deletion and recalculates edits without a second use', async () => {
    const f = await prepared();
    await f.request('POST', '/admin/promotions', promo({ minimum: 400 }), f.owner);
    const placed = (
      await f.request('POST', '/orders', { ...f.input, promoCode: 'COFFEE10' }, f.guest, {
        'idempotency-key': randomUUID(),
      })
    ).json();
    const saved = (await f.request('GET', '/admin/promotions', undefined, f.owner)).json()[0];
    const edited = await f.request(
      'PUT',
      `/admin/promotions/${saved.id}`,
      { ...promo({ value: 200, minimum: 400 }), version: saved.version },
      f.owner,
    );
    expect(edited.statusCode).toBe(200);
    expect(
      (
        await f.request(
          'PUT',
          `/admin/promotions/${saved.id}`,
          { ...promo(), version: saved.version },
          f.owner,
        )
      ).json().code,
    ).toBe('PROMO_CHANGED');
    await f.request('DELETE', `/admin/promotions/${saved.id}`, { version: 2 }, f.owner);
    const lock = (
      await f.request('POST', '/tracking/edit', { version: placed.order.version }, undefined, {
        'x-order-token': placed.trackingToken,
      })
    ).json();
    const headers = { 'x-order-token': placed.trackingToken };
    const updated = await f.request(
      'PUT',
      '/tracking/edit',
      {
        ...f.input,
        items: [{ ...f.input.items[0], quantity: 3 }],
        version: lock.order.version,
        lease: lock.lease,
      },
      undefined,
      headers,
    );
    expect(updated.statusCode, updated.body).toBe(200);
    expect(updated.json()).toMatchObject({ total: 558, promo: { value: 100 } });
    const lock2 = (
      await f.request(
        'POST',
        '/tracking/edit',
        { version: updated.json().version },
        undefined,
        headers,
      )
    ).json();
    const tooSmall = {
      ...f.input,
      items: [{ ...f.input.items[0], quantity: 1 }],
      version: lock2.order.version,
      lease: lock2.lease,
    };
    const dormant = await f.request('PUT', '/tracking/edit', tooSmall, undefined, headers);
    expect(dormant.statusCode, dormant.body).toBe(200);
    expect(dormant.json().discounts.some((d: any) => d.source === 'promo')).toBe(false);
    const newLock = (
      await f.request(
        'POST',
        '/tracking/edit',
        { version: dormant.json().version },
        undefined,
        headers,
      )
    ).json();
    tooSmall.version = newLock.order.version;
    tooSmall.lease = newLock.lease;
    const removed = await f.request(
      'PUT',
      '/tracking/edit',
      { ...tooSmall, promoCode: '' },
      undefined,
      headers,
    );
    expect(removed.statusCode, removed.body).toBe(200);
    expect(removed.json().promo).toBeUndefined();
    expect(removed.json().total).toBe(216);
    expect(f.store.sqlite.prepare('SELECT * FROM promo_redemptions').all()).toHaveLength(0);
  });
});

describe('first installation and public access', () => {
  it('treats a staff guest-menu checkout as a guest request while POS remains confirmed', async () => {
    const f = await fixture();
    f.store.settings = {
      ...f.store.settings,
      acceptanceMode: 'manual',
      invitationAcceptance: undefined,
      autoAccept: false,
      pickup: { ...f.store.settings.pickup, posPrefix: 'P', guestPrefix: 'G' },
    };
    const preview = (await f.request('GET', '/bootstrap?guest=true', undefined, f.owner)).json();
    expect(preview.catalog.ordering.autoAccept).toBe(false);
    expect(preview.catalog.promotions).toBeUndefined();
    const guest = await f.request('POST', '/orders', { ...f.input, channel: 'guest' }, f.owner, {
      'idempotency-key': randomUUID(),
    });
    expect(guest.json().order).toMatchObject({ status: 'pending', source: 'guest' });
    expect(guest.json().order.pickupCode).toMatch(/^G/);
    expect(guest.json().order.preparationStartedAt).toBeUndefined();
    const pos = await f.request('POST', '/orders', { ...f.input, channel: 'pos' }, f.owner, {
      'idempotency-key': randomUUID(),
    });
    expect(pos.json().order).toMatchObject({ status: 'accepted', source: 'pos' });
    expect(
      (
        await f.request('POST', '/orders', { ...f.input, channel: 'pos' }, f.guest, {
          'idempotency-key': randomUUID(),
        })
      ).statusCode,
    ).toBe(403);
  });
  it('uses 12-hour staff cookies and enforces server-side expiry', async () => {
    const f = await fixture();
    const login = await f.request('POST', '/login', {
      username: 'owner',
      password: 'a-long-test-password',
    });
    expect(login.headers['set-cookie']).toContain('Max-Age=43200');
    const cookie = `duckling_session=${login.cookies[0].value}`;
    expect((await f.request('GET', '/session', undefined, cookie)).statusCode).toBe(200);
    f.store.sqlite
      .prepare("UPDATE sessions SET expires_at=? WHERE kind='staff'")
      .run(new Date(Date.now() - 1).toISOString());
    expect((await f.request('GET', '/session', undefined, cookie)).statusCode).toBe(401);
  });
  it('keeps invitation acceptance independent of public opening hours and preserves the global pause', async () => {
    const f = await fixture();
    f.store.settings = {
      ...f.store.settings,
      publicAccessEnabled: true,
      acceptanceMode: 'schedule',
      acceptanceSchedule: [],
      outsideSchedule: 'closed',
      invitationAcceptance: {
        acceptanceMode: 'always',
        acceptanceSchedule: [],
        outsideSchedule: 'closed',
      },
    };
    const entry = await f.request('POST', '/session/public');
    const publicCookie = `duckling_session=${entry.cookies[0].value}`;
    expect(
      (await f.request('GET', '/catalog', undefined, publicCookie)).json().ordering.isOpen,
    ).toBe(false);
    expect((await f.request('GET', '/catalog', undefined, f.guest)).json().ordering).toMatchObject({
      isOpen: true,
      autoAccept: true,
    });
    const publicOrder = await f.request('POST', '/orders', f.input, publicCookie, {
      'idempotency-key': randomUUID(),
    });
    expect(publicOrder.json().code).toBe('SHOP_CLOSED');
    const invited = await f.request('POST', '/orders', f.input, f.guest, {
      'idempotency-key': randomUUID(),
    });
    expect(invited.json().order.status).toBe('accepted');
    expect(
      (await f.request('GET', '/bootstrap?operations=true', undefined, f.owner)).json().info
        .ordering.isOpen,
    ).toBe(true);
    f.store.settings = { ...f.store.settings, isOpen: false };
    expect(
      (
        await f.request('POST', '/orders', f.input, f.guest, { 'idempotency-key': randomUUID() })
      ).json().code,
    ).toBe('SHOP_CLOSED');
    const overlapping = {
      ...f.store.settings,
      invitationAcceptance: {
        acceptanceMode: 'schedule',
        outsideSchedule: 'closed',
        acceptanceSchedule: [
          { days: [1], start: '08:00', end: '12:00', mode: 'manual' },
          { days: [1], start: '11:00', end: '13:00', mode: 'automatic' },
        ],
      },
    };
    expect((await f.request('PUT', '/admin/settings', overlapping, f.owner)).json().code).toBe(
      'SCHEDULE_OVERLAP',
    );
  });
  it('blocks an unavailable category for guests and staff, including POS hours overrides', async () => {
    const f = await fixture();
    const category = f.store.categories().find((c) => c.id === f.product.categoryId)!;
    const changed = await f.request(
      'POST',
      `/categories/${category.id}/availability`,
      { available: false, expected: true },
      f.owner,
    );
    expect(changed.statusCode).toBe(200);
    const product = (await f.request('GET', '/catalog', undefined, f.guest))
      .json()
      .products.find((p: any) => p.id === f.product.id);
    expect(product).toMatchObject({ available: true, orderable: false, categoryUnavailable: true });
    const input = {
      ...f.input,
      productHoursConfirmed: true,
      items: [{ ...f.input.items[0], version: product.version }],
    };
    for (const actor of [f.guest, f.owner])
      expect(
        (
          await f.request('POST', '/orders', input, actor, { 'idempotency-key': randomUUID() })
        ).json().code,
      ).toBe('PRODUCT_UNAVAILABLE');
    expect(
      (
        await f.request(
          'POST',
          `/categories/${category.id}/availability`,
          { available: false, expected: true },
          f.owner,
        )
      ).json().code,
    ).toBe('CATALOG_CHANGED');
    expect(
      (
        await f.request(
          'POST',
          `/categories/${category.id}/availability`,
          { available: true, expected: false },
          f.guest,
        )
      ).statusCode,
    ).toBe(403);
    await f.request(
      'POST',
      `/categories/${category.id}/availability`,
      { available: true, expected: false },
      f.owner,
    );
    expect(f.store.products().find((p) => p.id === f.product.id)!.available).toBe(true);
  });
  it('measures recorded preparation durations rather than the configured estimate', async () => {
    const f = await fixture();
    expect(
      (await f.request('GET', '/admin/preparation-reference', undefined, f.owner)).json(),
    ).toEqual({ seconds: null, samples: 0 });
    const placed = (
      await f.request('POST', '/orders', f.input, f.owner, { 'idempotency-key': randomUUID() })
    ).json().order;
    const order = f.store.order(placed.id)!;
    order.status = 'completed';
    order.preparationStartedAt = '2026-12-01T10:00:00.000Z';
    order.history.push({ status: 'ready', at: '2026-12-01T10:04:00.000Z', actor: 'owner' });
    f.store.saveOrder(order);
    expect(
      (await f.request('GET', '/admin/preparation-reference', undefined, f.owner)).json(),
    ).toEqual({ seconds: 240, samples: 1 });
    expect(
      (await f.request('GET', '/admin/preparation-reference', undefined, f.guest)).statusCode,
    ).toBe(403);
  });
  it('crops sanitized SVG logos without rasterizing them and raster logos with transparency', async () => {
    const f = await fixture(true);
    const upload = (bytes: Buffer, crop: unknown, name: string) => {
      const boundary = 'duckling-logo-crop';
      return f.request(
        'POST',
        '/admin/logos',
        Buffer.concat([
          Buffer.from(
            `--${boundary}\r\nContent-Disposition: form-data; name="crop"\r\n\r\n${JSON.stringify(crop)}\r\n--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="${name}"\r\nContent-Type: application/octet-stream\r\n\r\n`,
          ),
          bytes,
          Buffer.from(`\r\n--${boundary}--\r\n`),
        ]),
        f.owner,
        { 'content-type': `multipart/form-data; boundary=${boundary}` },
      );
    };
    const crop = { x: 25, y: 0, width: 50, height: 100 };
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><rect width="200" height="100" fill="red"/><script>alert(1)</script></svg>',
    );
    const vector = await upload(svg, crop, 'logo.svg');
    expect(vector.statusCode, vector.body).toBe(200);
    expect(vector.json().image).toMatch(/\.svg$/);
    const saved = await readFile(
      path.join(f.dir, 'media', path.basename(vector.json().image)),
      'utf8',
    );
    expect(saved).toContain('viewBox="50 0 100 100"');
    expect(saved).not.toContain('script');
    const png = await sharp({
      create: { width: 200, height: 100, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .png()
      .toBuffer();
    const raster = await upload(png, crop, 'logo.png');
    expect(raster.statusCode, raster.body).toBe(200);
    const metadata = await sharp(
      await readFile(path.join(f.dir, 'media', path.basename(raster.json().image))),
    ).metadata();
    expect(metadata).toMatchObject({ width: 100, height: 100, hasAlpha: true });
    expect((await upload(svg, { ...crop, width: 90 }, 'logo.svg')).statusCode).toBe(400);
  }, 15000);

  it('starts with an empty menu and every feature package, public access and guest ordering disabled', async () => {
    const f = await fixture(true);
    const catalog = (await f.request('GET', '/catalog', undefined, f.owner)).json();
    expect(catalog.products).toEqual([]);
    expect(catalog.categories).toEqual([]);
    expect(await readdir(path.join(f.dir, 'backups')).catch(() => [])).toEqual([]);
    for (const setting of [
      'isOpen',
      'publicAccessEnabled',
      'pickupDisplayEnabled',
      'pricesEnabled',
      'orderMethodsEnabled',
      'discountsEnabled',
      'takeawayDiscountEnabled',
    ])
      expect(catalog.settings[setting], setting).toBe(false);
    expect((await f.request('POST', '/session/public')).statusCode).toBe(403);
  });

  it('permits public sessions only while enabled, isolates checkout keys and retains invitations', async () => {
    const f = await fixture();
    const settings = { ...f.store.settings, publicAccessEnabled: true };
    expect((await f.request('PUT', '/admin/settings', settings, f.owner)).statusCode).toBe(200);
    const first = await f.request('POST', '/session/public');
    const second = await f.request('POST', '/session/public');
    const a = `duckling_session=${first.cookies[0].value}`;
    const b = `duckling_session=${second.cookies[0].value}`;
    expect((await f.request('GET', '/catalog', undefined, a)).statusCode).toBe(200);
    const key = { 'idempotency-key': 'same-key-different-public-sessions' };
    const orderA = await f.request('POST', '/orders', f.input, a, key);
    const orderB = await f.request('POST', '/orders', f.input, b, key);
    expect(orderA.statusCode, orderA.body).toBe(201);
    expect(orderB.statusCode, orderB.body).toBe(201);
    expect(orderA.json().order.id).not.toBe(orderB.json().order.id);
    expect((await f.request('POST', '/session/public', undefined, f.owner)).cookies).toHaveLength(
      0,
    );
    expect((await f.request('GET', '/session', undefined, f.owner)).json().role).toBe('admin');
    await f.request('PUT', '/admin/settings', { ...settings, publicAccessEnabled: false }, f.owner);
    expect((await f.request('GET', '/catalog', undefined, a)).statusCode).toBe(401);
    expect((await f.request('GET', '/catalog', undefined, f.guest)).statusCode).toBe(200);
  });

  it('preserves the menu and enabled features after reopening an existing installation', async () => {
    const f = await fixture();
    f.store.settings = {
      ...f.store.settings,
      pricesEnabled: true,
      orderMethodsEnabled: true,
      publicAccessEnabled: true,
    };
    const before = f.store.products();
    await f.app.close();
    const restored = await createApp({
      dataDir: f.dir,
      serveAssets: false,
      scheduledBackups: false,
    });
    cleanup.push(() => restored.app.close());
    expect(restored.store.products()).toEqual(before);
    expect(restored.store.settings).toMatchObject({
      isOpen: true,
      pricesEnabled: true,
      orderMethodsEnabled: true,
      publicAccessEnabled: true,
      pickupDisplayEnabled: true,
    });
  });
});

describe('discounts, methods and reasons', () => {
  it('changes only pending order methods, validates quantities and options, and updates takeaway discounts atomically', async () => {
    const f = await fixture();
    f.store.settings = {
      ...f.store.settings,
      orderMethodsEnabled: true,
      acceptanceMode: 'manual',
      pricesEnabled: true,
      detailedPreparation: true,
      takeawayDiscountEnabled: true,
      takeawayDiscountPercent: 1000,
    };
    const { id, version, orderable, ...data } = f.product;
    const product = (
      await f.request(
        'PUT',
        `/admin/products/${id}`,
        {
          ...data,
          price: 500,
          quantityLimits: { maximum: null, perServiceMode: true, dineIn: 4, takeaway: 1 },
          groups: [
            {
              id: 'cup',
              name: 'Cup',
              min: 0,
              max: 1,
              options: [{ id: 'china', name: 'China', price: 0, serviceModes: ['dine-in'] }],
            },
          ],
        },
        f.owner,
      )
    ).json();
    const input = {
      ...f.input,
      serviceMode: 'dine-in',
      items: [{ ...f.input.items[0], version: product.version }],
    };
    const created = (
      await f.request('POST', '/orders', input, f.guest, { 'idempotency-key': randomUUID() })
    ).json();
    const extra = { 'x-order-token': created.trackingToken };
    const begin = async () =>
      (
        await f.request(
          'POST',
          '/tracking/edit',
          { version: f.store.order(created.order.id)!.version },
          undefined,
          extra,
        )
      ).json();
    const edit = (lock: any, serviceMode: string, quantity = 1, optionIds: string[] = []) =>
      f.request(
        'PUT',
        '/tracking/edit',
        {
          ...input,
          serviceMode,
          items: [{ ...input.items[0], quantity, optionIds }],
          version: lock.order.version,
          lease: lock.lease,
        },
        undefined,
        extra,
      );
    let lock = await begin();
    expect((await edit(lock, 'takeaway', 2)).json().code).toBe('PRODUCT_QUANTITY_LIMIT');
    expect((await edit(lock, 'takeaway', 1, ['china'])).json().code).toBe(
      'SERVICE_MODE_UNAVAILABLE',
    );
    expect(f.store.order(created.order.id)!.serviceMode).toBe('dine-in');
    expect(
      (
        await f.request(
          'POST',
          `/orders/${created.order.id}/status`,
          { status: 'accepted', version: lock.order.version },
          f.owner,
        )
      ).json().code,
    ).toBe('ORDER_EDITING');
    let saved = await edit(lock, 'takeaway');
    expect(saved.statusCode, saved.body).toBe(200);
    expect(saved.json()).toMatchObject({
      serviceMode: 'takeaway',
      total: 450,
      takeawayDiscountPercent: 1000,
    });
    lock = await begin();
    saved = await edit(lock, 'dine-in');
    expect(saved.json()).toMatchObject({ serviceMode: 'dine-in', total: 500 });
    expect(saved.json().takeawayDiscountPercent).toBeUndefined();
    expect(
      (
        await f.request(
          'POST',
          `/orders/${created.order.id}/status`,
          { status: 'accepted', version: saved.json().version },
          f.owner,
        )
      ).statusCode,
    ).toBe(200);
    lock = await begin();
    saved = await edit(lock, 'takeaway');
    expect(saved.statusCode, saved.body).toBe(200);
    expect(saved.json()).toMatchObject({ serviceMode: 'dine-in', total: 500 });
  });
  it('stores one active limit for a single method and allows an empty catalog without an implicit category', async () => {
    const f = await fixture();
    f.store.settings = { ...f.store.settings, orderMethodsEnabled: true };
    const { id, version, orderable, ...data } = f.product;
    const response = await f.request(
      'PUT',
      `/admin/products/${id}`,
      {
        ...data,
        serviceModes: ['takeaway'],
        quantityLimits: { maximum: 3, perServiceMode: true, dineIn: 2, takeaway: 4 },
      },
      f.owner,
    );
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json().quantityLimits).toEqual({
      maximum: 4,
      perServiceMode: false,
      dineIn: 2,
      takeaway: 4,
    });
    for (const category of f.store.categories()) {
      const products = f.store
        .products()
        .filter((p) => p.categoryId === category.id)
        .map((p) => ({ id: p.id, version: p.version }));
      const deleted = await f.request(
        'DELETE',
        `/admin/categories/${category.id}`,
        { products },
        f.owner,
      );
      expect(deleted.statusCode, deleted.body).toBe(200);
    }
    expect(f.store.categories()).toEqual([]);
    const catalog = (await f.request('GET', '/catalog', undefined, f.guest)).json();
    expect(catalog.categories).toEqual([]);
    expect(catalog.products).toEqual([]);
    const missing = await f.request(
      'POST',
      '/admin/products',
      { ...data, categoryId: '' },
      f.owner,
    );
    expect(missing.statusCode).toBe(400);
    expect(missing.json().code).toBe('INVALID_CATEGORY');
    const category = await f.request(
      'POST',
      '/admin/categories',
      { name: 'New menu', sort: 0, color: '#e4ebd9' },
      f.owner,
    );
    expect(category.statusCode, category.body).toBe(200);
    const created = await f.request(
      'POST',
      '/admin/products',
      { ...data, categoryId: category.json().id },
      f.owner,
    );
    expect(created.statusCode, created.body).toBe(200);
  });
  it(
    'enforces product totals across configurations for guests and POS, with independent method limits',
    { timeout: 15000 },
    async () => {
      const f = await fixture();
      const { id, version, orderable, ...data } = f.product;
      const limits = { maximum: 3, perServiceMode: true, dineIn: 2, takeaway: null };
      const save = await f.request(
        'PUT',
        `/admin/products/${id}`,
        {
          ...data,
          quantityLimits: limits,
          groups: [
            {
              id: 'milk-limit',
              name: 'Milk',
              min: 0,
              max: 1,
              options: [{ id: 'oat-limit', name: 'Oat', price: 0 }],
            },
          ],
        },
        f.owner,
      );
      expect(save.statusCode, save.body).toBe(200);
      expect(
        (await f.request('GET', '/catalog', undefined, f.guest))
          .json()
          .products.find((p: any) => p.id === id).quantityLimits,
      ).toEqual(limits);
      const items = [
        { ...f.input.items[0], version: save.json().version, quantity: 2, optionIds: [], note: '' },
        {
          ...f.input.items[0],
          version: save.json().version,
          quantity: 2,
          optionIds: ['oat-limit'],
          note: 'Different configuration',
        },
      ];
      const send = (payload: any, cookie = f.guest, key = randomUUID()) =>
        f.request('POST', '/orders', payload, cookie, { 'idempotency-key': key });
      // Methods disabled: neither a supplied method nor multiple positions bypasses the general cap.
      for (const cookie of [f.owner, f.guest]) {
        const result = await send({ items, note: '', serviceMode: 'takeaway' }, cookie);
        expect(result.statusCode, result.body).toBe(409);
        expect(result.json().code).toBe('PRODUCT_QUANTITY_LIMIT');
      }
      f.store.settings = { ...f.store.settings, orderMethodsEnabled: true };
      expect((await send({ items, note: '', serviceMode: 'dine-in' })).json().code).toBe(
        'PRODUCT_QUANTITY_LIMIT',
      );
      const key = randomUUID();
      const takeaway = await send({ items, note: '', serviceMode: 'takeaway' }, f.guest, key);
      expect(takeaway.statusCode, takeaway.body).toBe(201);
      expect(
        (await send({ items, note: '', serviceMode: 'takeaway' }, f.guest, key)).json().order.id,
      ).toBe(takeaway.json().order.id);
      // Exactly the limit is valid. Disabling the package restores the general limit.
      expect((await send({ items: [items[0]], note: '', serviceMode: 'dine-in' })).statusCode).toBe(
        201,
      );
      f.store.settings = { ...f.store.settings, orderMethodsEnabled: false };
      expect((await send({ items, note: '' })).json().code).toBe('PRODUCT_QUANTITY_LIMIT');
      for (const invalid of [0, -1, 1.5, 1001]) {
        expect(
          (
            await f.request(
              'PUT',
              `/admin/products/${id}`,
              { ...data, quantityLimits: { ...limits, maximum: invalid } },
              f.owner,
            )
          ).statusCode,
        ).toBe(400);
      }
    },
  );

  it('includes existing and accepted additions in limits, while declined additions consume no allowance', async () => {
    const f = await fixture();
    f.store.settings = {
      ...f.store.settings,
      acceptanceMode: 'always',
      detailedPreparation: false,
    };
    const { id, version, orderable, ...data } = f.product;
    const saved = await f.request(
      'PUT',
      `/admin/products/${id}`,
      {
        ...data,
        quantityLimits: { maximum: 3, perServiceMode: false, dineIn: null, takeaway: null },
      },
      f.owner,
    );
    const input = {
      ...f.input,
      items: [{ ...f.input.items[0], version: saved.json().version, quantity: 2 }],
    };
    const created = (
      await f.request('POST', '/orders', input, f.guest, { 'idempotency-key': randomUUID() })
    ).json();
    const extra = { 'x-order-token': created.trackingToken };
    async function add(quantity: number) {
      const current = f.store.order(created.order.id)!;
      const lock = (
        await f.request('POST', '/tracking/edit', { version: current.version }, undefined, extra)
      ).json();
      const response = await f.request(
        'PUT',
        '/tracking/edit',
        {
          ...input,
          items: [{ ...input.items[0], quantity }],
          version: lock.order.version,
          lease: lock.lease,
        },
        undefined,
        extra,
      );
      if (response.statusCode !== 200)
        await f.request('DELETE', '/tracking/edit', { lease: lock.lease }, undefined, extra);
      return response;
    }
    expect((await add(2)).json().code).toBe('PRODUCT_QUANTITY_LIMIT');
    for (const decision of ['rejected', 'accepted']) {
      const response = await add(1);
      expect(response.statusCode, response.body).toBe(200);
      const order = response.json();
      const addition = order.additions.find((a: any) => a.status === 'pending');
      const result = await f.request(
        'POST',
        `/orders/${order.id}/additions/${addition.id}`,
        { version: order.version, decision },
        f.owner,
      );
      expect(result.statusCode, result.body).toBe(200);
    }
    expect(
      f.store.order(created.order.id)!.items.reduce((sum, item) => sum + item.quantity, 0),
    ).toBe(3);
    expect((await add(1)).json().code).toBe('PRODUCT_QUANTITY_LIMIT');
  });

  it('applies quantity limits to replacement edits without losing the saved order or edit lease', async () => {
    const f = await fixture();
    const { id, version, orderable, ...data } = f.product;
    const saved = await f.request(
      'PUT',
      `/admin/products/${id}`,
      {
        ...data,
        quantityLimits: { maximum: 2, perServiceMode: false, dineIn: null, takeaway: null },
      },
      f.owner,
    );
    const input = {
      ...f.input,
      items: [{ ...f.input.items[0], version: saved.json().version, quantity: 1 }],
    };
    const created = (
      await f.request('POST', '/orders', input, f.guest, { 'idempotency-key': randomUUID() })
    ).json();
    const extra = { 'x-order-token': created.trackingToken };
    const lock = (
      await f.request(
        'POST',
        '/tracking/edit',
        { version: created.order.version },
        undefined,
        extra,
      )
    ).json();
    const edit = (quantity: number) =>
      f.request(
        'PUT',
        '/tracking/edit',
        {
          ...input,
          items: [{ ...input.items[0], quantity }],
          version: lock.order.version,
          lease: lock.lease,
        },
        undefined,
        extra,
      );
    expect((await edit(3)).json().code).toBe('PRODUCT_QUANTITY_LIMIT');
    expect(f.store.order(created.order.id)!.items[0].quantity).toBe(1);
    expect((await edit(2)).statusCode).toBe(200);
    expect(f.store.order(created.order.id)!.items[0].quantity).toBe(2);
  });
  it('restricts update metadata and checks to administrators', async () => {
    const f = await fixture();
    expect((await f.request('GET', '/admin/updates')).statusCode).toBe(401);
    expect((await f.request('GET', '/admin/updates', undefined, f.guest)).statusCode).toBe(403);
    expect((await f.request('POST', '/admin/updates/check', undefined, f.guest)).statusCode).toBe(
      403,
    );
    await f.request(
      'POST',
      '/admin/users',
      { username: 'update-barista', password: 'barista-password-123', role: 'barista' },
      f.owner,
    );
    const login = await f.request('POST', '/login', {
      username: 'update-barista',
      password: 'barista-password-123',
    });
    const barista = `duckling_session=${login.cookies[0].value}`;
    expect((await f.request('GET', '/admin/updates', undefined, barista)).statusCode).toBe(403);
    expect((await f.request('POST', '/admin/updates/check', undefined, barista)).statusCode).toBe(
      403,
    );
    for (const method of ['GET', 'POST']) {
      const result = await f.request(
        method,
        `/admin/updates${method === 'POST' ? '/check' : ''}`,
        undefined,
        f.owner,
      );
      expect(result.statusCode, result.body).toBe(200);
      expect(result.json()).toMatchObject({
        state: 'unconfigured',
        enabled: false,
        updateAvailable: false,
      });
    }
  });
  it('lets baristas pause guest ordering without changing other policies and denies kitchen/guest access', async () => {
    const f = await fixture();
    const original = f.store.settings;
    await f.request(
      'POST',
      '/admin/users',
      { username: 'operator', password: 'operator-password-123', role: 'barista' },
      f.owner,
    );
    await f.request(
      'POST',
      '/admin/users',
      { username: 'chef-control', password: 'chef-password-123', role: 'kitchen' },
      f.owner,
    );
    const login = await f.request('POST', '/login', {
      username: 'operator',
      password: 'operator-password-123',
    });
    const staffCookie = `duckling_session=${login.cookies[0].value}`;
    const pending = (
      await f.request('POST', '/orders', f.input, f.guest, { 'idempotency-key': randomUUID() })
    ).json().order;
    const paused = await f.request(
      'PUT',
      '/operations/guest-ordering',
      { isOpen: false },
      staffCookie,
    );
    expect(paused.statusCode, paused.body).toBe(200);
    expect(f.store.settings).toEqual({ ...original, isOpen: false });
    expect(f.store.order(pending.id)?.status).toBe('pending');
    expect(
      (
        await f.request('POST', '/orders', f.input, f.guest, { 'idempotency-key': randomUUID() })
      ).json().code,
    ).toBe('SHOP_CLOSED');
    expect(
      (
        await f.request(
          'PUT',
          '/operations/guest-ordering',
          { isOpen: false, pricesEnabled: true },
          staffCookie,
        )
      ).statusCode,
    ).toBe(200);
    expect(f.store.settings).toEqual({ ...original, isOpen: false });
    expect(
      (await f.request('PUT', '/operations/guest-ordering', { isOpen: true }, f.guest)).statusCode,
    ).toBe(403);
    const chef = await f.request('POST', '/login', {
      username: 'chef-control',
      password: 'chef-password-123',
    });
    expect(
      (
        await f.request(
          'PUT',
          '/operations/guest-ordering',
          { isOpen: true },
          `duckling_session=${chef.cookies[0].value}`,
        )
      ).statusCode,
    ).toBe(403);
    expect(
      (await f.request('PUT', '/operations/guest-ordering', { isOpen: true }, staffCookie))
        .statusCode,
    ).toBe(200);
    expect(f.store.settings).toEqual(original);
  });
  it('enforces option restrictions when both product methods are allowed', async () => {
    const f = await fixture();
    f.store.settings = { ...f.store.settings, orderMethodsEnabled: true };
    const { id, version, orderable, ...data } = f.product;
    const saved = await f.request(
      'PUT',
      `/admin/products/${id}`,
      {
        ...data,
        groups: [
          {
            id: 'cup',
            name: 'Cup',
            min: 0,
            max: 1,
            options: [{ id: 'china', name: 'China', price: 0, serviceModes: ['dine-in'] }],
          },
        ],
      },
      f.owner,
    );
    const body = {
      ...f.input,
      serviceMode: 'takeaway',
      items: [{ ...f.input.items[0], version: saved.json().version, optionIds: ['china'] }],
    };
    expect(
      (
        await f.request('POST', '/orders', body, f.owner, { 'idempotency-key': randomUUID() })
      ).json().code,
    ).toBe('SERVICE_MODE_UNAVAILABLE');
    expect(
      (
        await f.request('POST', '/orders', { ...body, serviceMode: 'dine-in' }, f.owner, {
          'idempotency-key': randomUUID(),
        })
      ).statusCode,
    ).toBe(201);
  });

  it('calculates signed option prices and staff discounts once, caps deductions, and blocks guest discounts', async () => {
    const f = await fixture();
    f.store.settings = {
      ...f.store.settings,
      pricesEnabled: true,
      discountsEnabled: true,
      orderMethodsEnabled: true,
      takeawayDiscountEnabled: true,
      takeawayDiscountPercent: 1000,
    };
    const { id, version, orderable, ...data } = f.product;
    const saved = await f.request(
      'PUT',
      `/admin/products/${id}`,
      {
        ...data,
        price: 500,
        groups: [
          {
            id: 'cup',
            name: 'Cup',
            min: 0,
            max: 1,
            options: [{ id: 'own', name: 'Own cup', price: -100 }],
          },
        ],
      },
      f.owner,
    );
    expect(saved.statusCode, saved.body).toBe(200);
    const input = {
      ...f.input,
      serviceMode: 'takeaway',
      discount: { type: 'amount', value: 50, description: 'Thank you' },
      items: [
        {
          ...f.input.items[0],
          version: saved.json().version,
          optionIds: ['own'],
          discount: { type: 'percent', value: 1000, description: 'Friend' },
        },
      ],
    };
    const key = randomUUID();
    const result = await f.request('POST', '/orders', input, f.owner, { 'idempotency-key': key });
    expect(result.statusCode, result.body).toBe(201);
    expect(result.json().order).toMatchObject({
      total: 598,
      items: [{ unitPrice: 400, discount: { amount: 72 } }],
      discounts: [
        { source: 'takeaway', amount: 80 },
        { source: 'manual', amount: 50 },
      ],
    });
    f.store.settings = { ...f.store.settings, takeawayDiscountPercent: 5000 };
    expect(
      (await f.request('POST', '/orders', input, f.owner, { 'idempotency-key': key })).json().order
        .total,
    ).toBe(598);
    expect(
      (await f.request('POST', '/orders', input, f.guest, { 'idempotency-key': randomUUID() }))
        .statusCode,
    ).toBe(403);
    expect(
      (
        await f.request(
          'POST',
          '/orders',
          { ...input, discount: { type: 'percent', value: 10001, description: '' } },
          f.owner,
          { 'idempotency-key': randomUUID() },
        )
      ).json().code,
    ).toBe('INVALID_DISCOUNT');
    const capped = await f.request(
      'POST',
      '/orders',
      { ...input, discount: { type: 'amount', value: 100000, description: '' } },
      f.owner,
      { 'idempotency-key': randomUUID() },
    );
    expect(capped.json().order.total).toBe(0);
    f.store.settings = { ...f.store.settings, discountsEnabled: false };
    expect(
      (await f.request('POST', '/orders', input, f.owner, { 'idempotency-key': randomUUID() }))
        .statusCode,
    ).toBe(403);
    const negative = await f.request(
      'PUT',
      `/admin/products/${id}`,
      {
        ...data,
        price: 50,
        groups: [
          {
            id: 'cup',
            name: 'Cup',
            min: 0,
            max: 1,
            options: [{ id: 'own', name: 'Own cup', price: -100 }],
          },
        ],
      },
      f.owner,
    );
    const free = await f.request(
      'POST',
      '/orders',
      {
        ...f.input,
        serviceMode: 'dine-in',
        items: [{ ...f.input.items[0], version: negative.json().version, optionIds: ['own'] }],
      },
      f.owner,
      { 'idempotency-key': randomUUID() },
    );
    expect(free.json().order.total).toBe(0);
  });
  it('enforces product and option method restrictions when editing pending orders', async () => {
    const f = await fixture();
    f.store.settings = {
      ...f.store.settings,
      orderMethodsEnabled: true,
      pricesEnabled: true,
      takeawayDiscountEnabled: true,
      takeawayDiscountPercent: 1000,
    };
    const { id, version, orderable, ...data } = f.product;
    const saved = await f.request(
      'PUT',
      `/admin/products/${id}`,
      {
        ...data,
        price: 500,
        serviceModes: ['takeaway'],
        groups: [
          {
            id: 'cup',
            name: 'Cup',
            min: 0,
            max: 1,
            options: [{ id: 'china', name: 'China', price: 0, serviceModes: ['dine-in'] }],
          },
        ],
      },
      f.owner,
    );
    const input = {
      ...f.input,
      serviceMode: 'takeaway',
      items: [{ ...f.input.items[0], version: saved.json().version }],
    };
    expect(
      (
        await f.request('POST', '/orders', { ...input, serviceMode: 'dine-in' }, f.owner, {
          'idempotency-key': randomUUID(),
        })
      ).json().code,
    ).toBe('SERVICE_MODE_UNAVAILABLE');
    expect(saved.json().groups[0].options[0].serviceModes).toBeUndefined();
    const inherited = await f.request(
      'POST',
      '/orders',
      { ...input, items: [{ ...input.items[0], optionIds: ['china'] }] },
      f.owner,
      { 'idempotency-key': randomUUID() },
    );
    expect(inherited.statusCode, inherited.body).toBe(201);
    const created = (
      await f.request('POST', '/orders', input, f.guest, { 'idempotency-key': randomUUID() })
    ).json();
    const headers = { 'x-order-token': created.trackingToken };
    const lease = (
      await f.request(
        'POST',
        '/tracking/edit',
        { version: created.order.version },
        undefined,
        headers,
      )
    ).json();
    const incompatible = await f.request(
      'PUT',
      '/tracking/edit',
      {
        ...input,
        serviceMode: 'dine-in',
        items: [{ ...input.items[0], quantity: 3 }],
        version: lease.order.version,
        lease: lease.lease,
      },
      undefined,
      headers,
    );
    expect(incompatible.json().code).toBe('SERVICE_MODE_UNAVAILABLE');
    const updated = await f.request(
      'PUT',
      '/tracking/edit',
      {
        ...input,
        items: [{ ...input.items[0], quantity: 3 }],
        version: lease.order.version,
        lease: lease.lease,
      },
      undefined,
      headers,
    );
    expect(updated.statusCode, updated.body).toBe(200);
    expect(updated.json()).toMatchObject({ serviceMode: 'takeaway', total: 1350 });
    const nextLease = (
      await f.request(
        'POST',
        '/tracking/edit',
        { version: updated.json().version },
        undefined,
        headers,
      )
    ).json();
    expect(
      (
        await f.request(
          'PUT',
          '/tracking/edit',
          {
            ...input,
            discount: { type: 'amount', value: 100, description: '' },
            version: nextLease.order.version,
            lease: nextLease.lease,
          },
          undefined,
          headers,
        )
      ).statusCode,
    ).toBe(403);
  });
  it('stores optional cancellation and rejection reasons and guards the uncollected preset', async () => {
    const f = await fixture();
    const create = async (guest = false) =>
      (
        await f.request('POST', '/orders', f.input, guest ? f.guest : f.owner, {
          'idempotency-key': randomUUID(),
        })
      ).json().order;
    const order = await create();
    expect(
      (
        await f.request(
          'POST',
          `/orders/${order.id}/status`,
          { version: order.version, status: 'cancelled', reasonCode: 'not-collected' },
          f.owner,
        )
      ).json().code,
    ).toBe('INVALID_REASON');
    const cancelled = await f.request(
      'POST',
      `/orders/${order.id}/status`,
      {
        version: order.version,
        status: 'cancelled',
        reasonCode: 'cannot-prepare',
        reason: '  Machine offline  ',
      },
      f.owner,
    );
    expect(cancelled.statusCode, cancelled.body).toBe(200);
    expect(cancelled.json().statusReason).toBe(
      'Produkt kann nicht zubereitet werden · Machine offline',
    );
    expect(cancelled.json().history.at(-1).reason).toBe(cancelled.json().statusReason);
    const pending = await create(true);
    const rejected = await f.request(
      'POST',
      `/orders/${pending.id}/status`,
      { version: pending.version, status: 'rejected', reason: '  ' },
      f.owner,
    );
    expect(rejected.statusCode, rejected.body).toBe(200);
    expect(rejected.json().statusReason).toBeUndefined();
    const preparing = await create();
    const ready = (
      await f.request(
        'POST',
        `/orders/${preparing.id}/status`,
        { version: preparing.version, status: 'ready' },
        f.owner,
      )
    ).json();
    const uncollected = await f.request(
      'POST',
      `/orders/${ready.id}/status`,
      { version: ready.version, status: 'cancelled', reasonCode: 'not-collected' },
      f.owner,
    );
    expect(uncollected.statusCode, uncollected.body).toBe(200);
    expect(uncollected.json().statusReason).toBe('Bestellung wurde nicht abgeholt');
  });
});

describe('ordering windows and menu declarations', () => {
  it('stores personal dark mode on the user and requires a method only when its package is enabled', async () => {
    const f = await fixture();
    expect(
      (await f.request('PUT', '/account/preferences', { darkMode: true }, f.guest)).statusCode,
    ).toBe(403);
    expect(
      (await f.request('PUT', '/account/preferences', { darkMode: true }, f.owner)).statusCode,
    ).toBe(200);
    expect((await f.request('GET', '/bootstrap', undefined, f.owner)).json().session.darkMode).toBe(
      true,
    );
    await f.request(
      'POST',
      '/admin/users',
      { username: 'Another barista', password: 'barista-password-123', role: 'barista' },
      f.owner,
    );
    const login = await f.request('POST', '/login', {
      username: 'Another barista',
      password: 'barista-password-123',
    });
    const cookie = `duckling_session=${login.cookies[0].value}`;
    expect((await f.request('GET', '/account', undefined, cookie)).json().darkMode).toBe(false);
    const relogin = await f.request('POST', '/login', {
      username: 'owner',
      password: 'a-long-test-password',
    });
    expect(
      (
        await f.request(
          'GET',
          '/bootstrap',
          undefined,
          `duckling_session=${relogin.cookies[0].value}`,
        )
      ).json().session.darkMode,
    ).toBe(true);
    f.store.settings = { ...f.store.settings, orderMethodsEnabled: true };
    expect(
      (
        await f.request('POST', '/orders', f.input, f.guest, { 'idempotency-key': randomUUID() })
      ).json().code,
    ).toBe('ORDER_METHOD_REQUIRED');
    const key = randomUUID(),
      input = { ...f.input, serviceMode: 'takeaway' };
    const order = await f.request('POST', '/orders', input, f.guest, { 'idempotency-key': key });
    expect(order.statusCode, order.body).toBe(201);
    expect(order.json().order.serviceMode).toBe('takeaway');
    expect(
      (await f.request('POST', '/orders', input, f.guest, { 'idempotency-key': key })).json().order
        .id,
    ).toBe(order.json().order.id);
    expect(
      (
        await f.request('POST', '/orders', { ...f.input, serviceMode: 'invalid' }, f.owner, {
          'idempotency-key': randomUUID(),
        })
      ).statusCode,
    ).toBe(400);
    f.store.settings = { ...f.store.settings, orderMethodsEnabled: false };
    const disabled = await f.request('POST', '/orders', input, f.owner, {
      'idempotency-key': randomUUID(),
    });
    expect(disabled.statusCode, disabled.body).toBe(201);
    expect(disabled.json().order.serviceMode).toBeUndefined();
    expect(f.store.order(order.json().order.id)!.serviceMode).toBe('takeaway');
  });
  it('deletes products and categories atomically, guards stale confirmations and preserves historical order snapshots', async () => {
    const f = await fixture();
    const category = (
      await f.request(
        'POST',
        '/admin/categories',
        { name: 'Temporary', color: '#e4ebd9', sort: 50, availability: [] },
        f.owner,
      )
    ).json();
    const { id: _, version: __, ...base } = f.product;
    const first = (
      await f.request(
        'POST',
        '/admin/products',
        { ...base, categoryId: category.id, name: 'Temporary coffee' },
        f.owner,
      )
    ).json();
    const order = await f.request(
      'POST',
      '/orders',
      { ...f.input, items: [{ ...f.input.items[0], productId: first.id, version: first.version }] },
      f.owner,
      { 'idempotency-key': randomUUID() },
    );
    expect(order.statusCode, order.body).toBe(201);
    expect(
      (
        await f.request(
          'DELETE',
          `/admin/products/${first.id}`,
          { version: first.version },
          f.guest,
        )
      ).statusCode,
    ).toBe(403);
    expect(
      (
        await f.request(
          'DELETE',
          `/admin/products/${first.id}`,
          { version: first.version + 1 },
          f.owner,
        )
      ).statusCode,
    ).toBe(409);
    expect(
      (await f.request('DELETE', `/admin/categories/${category.id}`, {}, f.owner)).json().code,
    ).toBe('CATEGORY_NOT_EMPTY');
    const second = (
      await f.request(
        'POST',
        '/admin/products',
        { ...base, categoryId: category.id, name: 'Another temporary coffee' },
        f.owner,
      )
    ).json();
    expect(
      (
        await f.request(
          'DELETE',
          `/admin/categories/${category.id}`,
          { products: [{ id: first.id, version: first.version }] },
          f.owner,
        )
      ).statusCode,
    ).toBe(409);
    expect(f.store.products().filter((p) => p.categoryId === category.id)).toHaveLength(2);
    expect(
      (
        await f.request(
          'DELETE',
          `/admin/products/${second.id}`,
          { version: second.version },
          f.owner,
        )
      ).statusCode,
    ).toBe(200);
    expect(
      (
        await f.request(
          'DELETE',
          `/admin/categories/${category.id}`,
          { products: [{ id: first.id, version: first.version }] },
          f.owner,
        )
      ).statusCode,
    ).toBe(200);
    expect(f.store.products().some((p) => p.categoryId === category.id)).toBe(false);
    expect(f.store.categories().some((c) => c.id === category.id)).toBe(false);
    expect(f.store.order(order.json().order.id)!.items[0]!.name).toBe('Temporary coffee');
    const empty = (
      await f.request(
        'POST',
        '/admin/categories',
        { name: 'Empty', color: '#e4ebd9', sort: 50, availability: [] },
        f.owner,
      )
    ).json();
    expect(
      (await f.request('DELETE', `/admin/categories/${empty.id}`, {}, f.owner)).statusCode,
    ).toBe(200);
  });
  it('finds the next intersecting opening period and handles repeated hours and DST gaps', () => {
    expect(
      nextAvailableAt(
        [{ days: [1], start: '18:00', end: '23:00' }],
        'Europe/Berlin',
        new Date('2026-11-30T10:00:00Z'),
        [{ days: [1], start: '20:00', end: '02:00' }],
      )?.toISOString(),
    ).toBe('2026-11-30T19:00:00.000Z');
    expect(
      nextAvailableAt(
        [{ days: [0], start: '02:30', end: '04:00' }],
        'Europe/Berlin',
        new Date('2026-03-29T00:00:00Z'),
      )?.toISOString(),
    ).toBe('2026-03-29T01:00:00.000Z');
    expect(
      nextAvailableAt(
        [{ days: [0], start: '02:30', end: '02:45' }],
        'Europe/Berlin',
        new Date('2026-10-25T00:50:00Z'),
      )?.toISOString(),
    ).toBe('2026-10-25T01:30:00.000Z');
    expect(
      nextAvailableAt(
        [{ days: [1], start: '18:00', end: '19:00' }],
        'Europe/Berlin',
        new Date('2026-11-30T10:00:00Z'),
        [{ days: [1], start: '20:00', end: '22:00' }],
      ),
    ).toBeUndefined();
  });
  it('keeps self-service account changes scoped, verifies the current password and preserves this session', async () => {
    const f = await fixture();
    expect((await f.request('GET', '/account', undefined, f.owner)).json()).toMatchObject({
      username: 'owner',
      pinEnabled: 0,
    });
    expect(
      (
        await f.request(
          'PUT',
          '/account/password',
          { currentPassword: 'wrong', newPassword: 'new-owner-password-123' },
          f.owner,
        )
      ).json().code,
    ).toBe('CURRENT_PASSWORD_INVALID');
    await f.request(
      'POST',
      '/admin/users',
      { username: 'Barista', password: 'barista-password-123', role: 'barista' },
      f.owner,
    );
    const login = await f.request('POST', '/login', {
      username: 'Barista',
      password: 'barista-password-123',
    });
    const barista = `duckling_session=${login.cookies[0].value}`;
    const second = await f.request('POST', '/login', {
      username: 'Barista',
      password: 'barista-password-123',
    });
    const pin = await f.request(
      'PUT',
      '/account/pin',
      { currentPassword: 'barista-password-123', pin: '384729' },
      barista,
    );
    expect(pin.statusCode, pin.body).toBe(200);
    expect(
      (
        await f.request(
          'PUT',
          '/account/pin',
          { currentPassword: 'a-long-test-password', pin: '384729' },
          f.owner,
        )
      ).json().code,
    ).toBe('PIN_IN_USE');
    const change = await f.request(
      'PUT',
      '/account/password',
      { currentPassword: 'barista-password-123', newPassword: 'changed-barista-password-123' },
      barista,
    );
    expect(change.statusCode, change.body).toBe(200);
    expect((await f.request('GET', '/account', undefined, barista)).statusCode).toBe(200);
    expect(
      (await f.request('GET', '/account', undefined, `duckling_session=${second.cookies[0].value}`))
        .statusCode,
    ).toBe(401);
    expect(
      (
        await f.request(
          'PUT',
          '/account/pin',
          { currentPassword: 'changed-barista-password-123', pin: null },
          barista,
        )
      ).statusCode,
    ).toBe(200);
    expect((await f.request('GET', '/account', undefined, barista)).json().pinEnabled).toBe(0);
    expect(
      (
        await f.request(
          'PUT',
          '/account/pin',
          { currentPassword: 'anything', pin: '111111' },
          f.guest,
        )
      ).statusCode,
    ).toBe(403);
  });
  it('crops large product uploads using the original and keeps logo limits separate', async () => {
    const f = await fixture();
    const bytes = await sharp({
      create: { width: 1600, height: 1200, channels: 3, background: { r: 220, g: 80, b: 40 } },
    })
      .png({ compressionLevel: 0 })
      .toBuffer();
    expect(bytes.length).toBeGreaterThan(2 * 1024 * 1024);
    const boundary = 'duckling-image-test';
    const payload = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="crop"\r\n\r\n${JSON.stringify({ x: 25, y: 25, width: 50, height: 50 })}\r\n--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="photo.png"\r\nContent-Type: image/png\r\n\r\n`,
      ),
      bytes,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const uploaded = await f.request('POST', '/admin/media', payload, f.owner, {
      'content-type': `multipart/form-data; boundary=${boundary}`,
    });
    expect(uploaded.statusCode, uploaded.body).toBe(200);
    const result = uploaded.json();
    expect(result.image).toMatch(/\.webp$/);
    expect(
      (
        await sharp(
          await readFile(path.join(f.dir, 'media', path.basename(result.image))),
        ).metadata()
      ).width,
    ).toBe(800);
    const crop = await f.request(
      'POST',
      '/admin/media/crop',
      { image: result.imageSource, crop: { x: 0, y: 0, width: 25, height: 25 } },
      f.owner,
    );
    expect(crop.statusCode, crop.body).toBe(200);
    expect(
      (
        await sharp(
          await readFile(path.join(f.dir, 'media', path.basename(crop.json().image))),
        ).metadata()
      ).width,
    ).toBe(400);
    expect(
      (
        await f.request(
          'POST',
          '/admin/media/crop',
          { image: result.imageSource, crop: { x: 90, y: 0, width: 50, height: 50 } },
          f.owner,
        )
      ).statusCode,
    ).toBe(400);
  });
  it('aggregates dashboard metrics over venue days and excludes cancelled orders from popular products', async () => {
    const f = await fixture();
    const first = (
      await f.request('POST', '/orders', f.input, f.owner, { 'idempotency-key': randomUUID() })
    ).json().order;
    const second = (
      await f.request('POST', '/orders', f.input, f.guest, { 'idempotency-key': randomUUID() })
    ).json().order;
    await f.request(
      'POST',
      `/orders/${second.id}/status`,
      { version: second.version, status: 'rejected' },
      f.owner,
    );
    const result = await f.request('GET', '/admin/dashboard', undefined, f.owner);
    expect(result.statusCode, result.body).toBe(200);
    expect(result.json().today).toMatchObject({ orders: 2, guests: 1, pos: 1, rejected: 1 });
    expect(result.json().active).toMatchObject({ pending: 0, preparing: 1, ready: 0 });
    expect(result.json().popular).toEqual([{ name: 'Espresso', quantity: 2 }]);
    expect(result.json().trend).toHaveLength(7);
    expect(result.json().trend[6].orders).toBe(2);
    expect((await f.request('GET', '/admin/dashboard', undefined, f.guest)).statusCode).toBe(403);
    expect(first.source).toBe('pos');
  });
  it('uses the business timezone, exclusive ends and overnight week boundaries', () => {
    const slots = [{ days: [0], start: '22:00', end: '02:00' }];
    expect(availableAt([], 'Europe/Berlin')).toBe(true);
    expect(availableAt(slots, 'Europe/Berlin', new Date('2026-11-29T20:59:00Z'))).toBe(false);
    expect(availableAt(slots, 'Europe/Berlin', new Date('2026-11-29T21:00:00Z'))).toBe(true);
    expect(availableAt(slots, 'Europe/Berlin', new Date('2026-11-30T00:59:00Z'))).toBe(true);
    expect(availableAt(slots, 'Europe/Berlin', new Date('2026-11-30T01:00:00Z'))).toBe(false);
    expect(validAvailability([...slots, { days: [1], start: '01:00', end: '03:00' }])).toBe(false);
    expect(validAvailability([...slots, { days: [1], start: '02:00', end: '03:00' }])).toBe(true);
    expect(validAvailability([{ days: [1], start: '12:00', end: '12:00' }])).toBe(false);
    const dst = [{ days: [0], start: '02:00', end: '03:00' }];
    expect(availableAt(dst, 'Europe/Berlin', new Date('2026-10-25T00:30:00Z'))).toBe(true);
    expect(availableAt(dst, 'Europe/Berlin', new Date('2026-10-25T01:30:00Z'))).toBe(true);
  });
  it('requires explicit POS confirmation during a pause, keeps retries idempotent and still blocks guests', async () => {
    const f = await fixture();
    f.store.settings = { ...f.store.settings, isOpen: false };
    const key = randomUUID();
    const rejected = await f.request('POST', '/orders', f.input, f.owner, {
      'idempotency-key': key,
    });
    expect(rejected.statusCode).toBe(409);
    expect(rejected.json().code).toBe('CLOSED_CONFIRMATION_REQUIRED');
    const body = { ...f.input, closedOrderingConfirmed: true };
    const sent = await f.request('POST', '/orders', body, f.owner, { 'idempotency-key': key });
    expect(sent.statusCode, sent.body).toBe(201);
    expect(sent.json().order.status).toBe('accepted');
    const retry = await f.request('POST', '/orders', body, f.owner, { 'idempotency-key': key });
    expect(retry.json().order.id).toBe(sent.json().order.id);
    expect(f.store.orders()).toHaveLength(1);
    const guest = await f.request('POST', '/orders', body, f.guest, {
      'idempotency-key': randomUUID(),
    });
    expect(guest.json().code).toBe('SHOP_CLOSED');
    expect(
      (await f.request('GET', '/bootstrap', undefined, f.owner)).json().info.ordering,
    ).toMatchObject({ isOpen: false, activeOrderCount: 1 });
  });
  it('intersects category and product periods and rejects a stale cart after the time window ends', async () => {
    const f = await fixture();
    const category = f.store.categories().find((c) => c.id === f.product.categoryId)!;
    const categoryResult = await f.request(
      'PUT',
      `/admin/categories/${category.id}`,
      { ...category, availability: [{ days: [1], start: '18:00', end: '23:00' }] },
      f.owner,
    );
    expect(categoryResult.statusCode, categoryResult.body).toBe(200);
    const {
      id,
      version: _,
      orderable: __,
      ...product
    } = f.store.products().find((p) => p.id === f.product.id)!;
    const updated = await f.request(
      'PUT',
      `/admin/products/${id}`,
      { ...product, availability: [{ days: [1], start: '20:00', end: '02:00' }] },
      f.owner,
    );
    expect(updated.statusCode, updated.body).toBe(200);
    const input = {
      ...f.input,
      items: [{ ...f.input.items[0]!, version: updated.json().version }],
    };
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-11-30T20:00:00Z'));
      const catalog = (await f.request('GET', '/catalog', undefined, f.owner)).json();
      expect(catalog.products.find((p: any) => p.id === id).orderable).toBe(true);
      expect(
        (await f.request('POST', '/orders', input, f.owner, { 'idempotency-key': randomUUID() }))
          .statusCode,
      ).toBe(201);
      vi.setSystemTime(new Date('2026-11-30T23:30:00Z'));
      expect(
        (await f.request('GET', '/catalog', undefined, f.owner))
          .json()
          .products.find((p: any) => p.id === id).orderable,
      ).toBe(false);
      const blocked = await f.request('POST', '/orders', input, f.owner, {
        'idempotency-key': randomUUID(),
      });
      expect(blocked.json().code).toBe('PRODUCT_HOURS_CONFIRMATION_REQUIRED');
      const override = { ...input, productHoursConfirmed: true };
      const key = randomUUID();
      const allowed = await f.request('POST', '/orders', override, f.owner, {
        'idempotency-key': key,
      });
      expect(allowed.statusCode, allowed.body).toBe(201);
      expect(
        (await f.request('POST', '/orders', override, f.owner, { 'idempotency-key': key })).json()
          .order.id,
      ).toBe(allowed.json().order.id);
      const guest = await f.request('POST', '/orders', override, f.guest, {
        'idempotency-key': randomUUID(),
      });
      expect(guest.json().code).toBe('PRODUCT_UNAVAILABLE');
      const unavailable = await f.request(
        'POST',
        `/products/${id}/availability`,
        { version: updated.json().version, available: false },
        f.owner,
      );
      expect(unavailable.statusCode, unavailable.body).toBe(200);
      const manual = await f.request(
        'POST',
        '/orders',
        { ...override, items: [{ ...input.items[0], version: unavailable.json().version }] },
        f.owner,
        { 'idempotency-key': randomUUID() },
      );
      expect(manual.json().code).toBe('PRODUCT_UNAVAILABLE');
    } finally {
      vi.useRealTimers();
    }
    const overlap = await f.request(
      'PUT',
      `/admin/categories/${category.id}`,
      {
        ...category,
        availability: [
          { days: [0], start: '22:00', end: '02:00' },
          { days: [1], start: '01:00', end: '03:00' },
        ],
      },
      f.owner,
    );
    expect(overlap.json().code).toBe('INVALID_AVAILABILITY');
  });
  it('combines only selected option declarations and snapshots them with the order', async () => {
    const f = await fixture();
    const { id, version: _, orderable: __, ...product } = f.product;
    const updated = await f.request(
      'PUT',
      `/admin/products/${id}`,
      {
        ...product,
        allergens: ['wheat'],
        additives: ['colour'],
        groups: [
          {
            id: 'milk',
            name: 'Milk',
            min: 0,
            max: 1,
            options: [
              { id: 'cow', name: 'Cow milk', price: 0, allergens: ['milk'], additives: ['colour'] },
              { id: 'nut', name: 'Nut milk', price: 0, allergens: ['hazelnuts'] },
            ],
          },
        ],
      },
      f.owner,
    );
    expect(updated.statusCode, updated.body).toBe(200);
    const sent = await f.request(
      'POST',
      '/orders',
      {
        ...f.input,
        items: [{ ...f.input.items[0], version: updated.json().version, optionIds: ['cow'] }],
      },
      f.guest,
      { 'idempotency-key': randomUUID() },
    );
    expect(sent.statusCode, sent.body).toBe(201);
    expect(sent.json().order.items[0]).toMatchObject({
      allergens: ['wheat', 'milk'],
      additives: ['colour'],
    });
    await f.request(
      'PUT',
      `/admin/products/${id}`,
      { ...product, allergens: [], additives: [], groups: [] },
      f.owner,
    );
    const tracked = await f.request('GET', '/tracking', undefined, undefined, {
      'x-order-token': sent.json().trackingToken,
    });
    expect(tracked.json().items[0].allergens).toEqual(['wheat', 'milk']);
  });
  it('normalizes existing settings without losing configured placeholder text', async () => {
    const f = await fixture();
    const saved = {
      ...f.store.settings,
      appearance: {
        guest: { heroTitle: 'Original', placeholders: { emptyCart: { title: 'Bring your cup' } } },
      },
    };
    f.store.sqlite
      .prepare('UPDATE settings SET value=? WHERE key=?')
      .run(JSON.stringify(saved), 'venue');
    const result = (await f.request('GET', '/bootstrap')).json().info.settings;
    expect(result.appearance.guest.heroTitle).toBe('Original');
    expect(result.appearance.guest.placeholders.emptyCart.title).toBe('Bring your cup');
    expect(result.appearance.guest.placeholders.emptyCart.icon).toBe('bag');
    expect(result.appearance.guest.signature).toMatchObject({ enabled: true, cardSize: 'compact' });
    expect(result.appearance.guest.placeholders.closedCategory.icon).toBe('clock');
    expect(result.display.showClosedNotice).toBe(false);
    expect(result.pricesEnabled).toBe(false);
  });
});
describe('installation and access', () => {
  it('returns a scoped startup snapshot and a revision for the socket handshake', async () => {
    const f = await fixture();
    const anonymous = (await f.request('GET', '/bootstrap')).json();
    expect(anonymous.accessError.status).toBe(401);
    expect(anonymous.catalog).toBeUndefined();
    expect(anonymous.orders).toBeUndefined();
    const guest = (await f.request('GET', '/bootstrap', undefined, f.guest)).json();
    expect(guest.session.kind).toBe('guest');
    expect(guest.catalog.products.length).toBeGreaterThan(0);
    expect(guest.orders).toBeUndefined();
    expect(guest.display).toBeUndefined();
    const owner = (await f.request('GET', '/bootstrap?operations=true', undefined, f.owner)).json();
    expect(owner.session.role).toBe('admin');
    expect(owner.orders).toEqual([]);
    await f.request('POST', '/orders', f.input, f.guest, { 'idempotency-key': randomUUID() });
    const updated = (
      await f.request('GET', '/bootstrap?operations=true', undefined, f.owner)
    ).json();
    expect(updated.revision).toBeGreaterThan(owner.revision);
    expect(updated.orders).toHaveLength(1);
    const pairing = (await f.request('POST', '/admin/displays', undefined, f.owner)).json();
    const redeem = await f.request('POST', '/displays/redeem', { code: pairing.code });
    const display = (
      await f.request('GET', '/bootstrap', undefined, `duckling_session=${redeem.cookies[0].value}`)
    ).json();
    expect(display.session.kind).toBe('display');
    expect(display.catalog).toBeUndefined();
    expect(display.orders).toBeUndefined();
    await f.request('DELETE', `/admin/invitations/${f.invite.id}`, undefined, f.owner);
    expect((await f.request('GET', '/bootstrap', undefined, f.guest)).json().accessError.code).toBe(
      'INVALID_INVITATION',
    );
  });
  it('locks setup, blocks cross-origin writes and separates staff roles', async () => {
    const f = await fixture();
    expect(
      (
        await f.request('POST', '/setup', {
          code: 'test-setup-code-123456',
          username: 'other',
          password: 'another-password',
        })
      ).statusCode,
    ).toBe(409);
    expect((await f.request('GET', '/orders', undefined, f.guest)).statusCode).toBe(403);
    expect((await f.request('GET', '/catalog')).statusCode).toBe(401);
    expect(
      (
        await f.request('POST', '/admin/invitations', { label: 'x' }, f.owner, {
          origin: 'https://evil.example',
        })
      ).statusCode,
    ).toBe(403);
    await f.request(
      'POST',
      '/admin/users',
      { username: 'chef', password: 'a-chef-password-123', role: 'kitchen' },
      f.owner,
    );
    const login = await f.request('POST', '/login', {
      username: 'chef',
      password: 'a-chef-password-123',
    });
    const chef = `duckling_session=${login.cookies[0].value}`;
    expect(
      (await f.request('POST', '/orders', f.input, chef, { 'idempotency-key': randomUUID() }))
        .statusCode,
    ).toBe(403);
    expect((await f.request('GET', '/admin/users', undefined, chef)).statusCode).toBe(403);
  });
  it('revokes invitations without breaking existing tracking capabilities', async () => {
    const f = await fixture();
    const result = (
      await f.request('POST', '/orders', f.input, f.guest, { 'idempotency-key': randomUUID() })
    ).json();
    await f.request('DELETE', `/admin/invitations/${f.invite.id}`, undefined, f.owner);
    expect((await f.request('GET', '/catalog', undefined, f.guest)).statusCode).toBe(401);
    expect(
      (
        await f.request('GET', '/tracking', undefined, undefined, {
          'x-order-token': result.trackingToken,
        })
      ).statusCode,
    ).toBe(200);
    expect(
      (await f.request('GET', '/tracking', undefined, undefined, { 'x-order-token': 'wrong' }))
        .statusCode,
    ).toBe(404);
    expect(
      (await f.request('GET', `/orders/${result.order.id}`, undefined, f.guest)).statusCode,
    ).toBe(401);
  });
});
describe('order correctness', () => {
  it('survives repeated checkout, freezes snapshots and detects key reuse', async () => {
    const f = await fixture(),
      key = randomUUID();
    const a = await f.request('POST', '/orders', f.input, f.owner, { 'idempotency-key': key });
    const b = await f.request('POST', '/orders', f.input, f.owner, { 'idempotency-key': key });
    expect(a.statusCode, a.body).toBe(201);
    expect(b.json()).toEqual(a.json());
    expect(f.store.orders()).toHaveLength(1);
    expect(a.json().order.status).toBe('accepted');
    expect(a.json().order.total).toBe(0);
    expect(
      (
        await f.request('POST', '/orders', { ...f.input, note: 'changed' }, f.owner, {
          'idempotency-key': key,
        })
      ).statusCode,
    ).toBe(409);
    const { id, version, ...product } = f.product;
    await f.request('PUT', `/admin/products/${id}`, { ...product, name: 'Renamed' }, f.owner);
    expect(f.store.order(a.json().order.id)!.items[0].name).toBe('Espresso');
    expect(
      (
        await f.request('POST', '/orders', f.input, f.owner, { 'idempotency-key': randomUUID() })
      ).json().code,
    ).toBe('CATALOG_CHANGED');
  });
  it('validates required options and calculates prices on the server', async () => {
    const f = await fixture();
    await f.request(
      'PUT',
      '/admin/settings',
      { ...f.store.settings, pricesEnabled: true },
      f.owner,
    );
    const product = f.store.products().find((p) => p.name === 'Flat White')!;
    const input = {
      items: [
        { productId: product.id, version: product.version, quantity: 2, optionIds: [], note: '' },
      ],
      note: '',
    };
    expect(
      (
        await f.request('POST', '/orders', input, f.owner, { 'idempotency-key': randomUUID() })
      ).json().code,
    ).toBe('OPTION_REQUIRED');
    input.items[0].optionIds = ['oat', 'shot'];
    const result = await f.request('POST', '/orders', input, f.owner, {
      'idempotency-key': randomUUID(),
    });
    expect(result.json().order.total).toBe((360 + 40 + 80) * 2);
    expect(
      (
        await f.request('POST', '/orders', { ...input, total: 1 }, f.owner, {
          'idempotency-key': randomUUID(),
        })
      ).json().order.total,
    ).toBe(960);
  });
  it('guards transitions, optimistic concurrency and customer cancellation', async () => {
    const f = await fixture();
    const { order, trackingToken } = (
      await f.request('POST', '/orders', f.input, f.guest, { 'idempotency-key': randomUUID() })
    ).json();
    expect(order.status).toBe('pending');
    const attempts = await Promise.all([
      f.request('POST', `/orders/${order.id}/status`, { status: 'accepted', version: 1 }, f.owner),
      f.request('POST', `/orders/${order.id}/status`, { status: 'rejected', version: 1 }, f.owner),
    ]);
    expect(attempts.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    expect(
      (
        await f.request('POST', '/tracking/cancel', { version: 2 }, undefined, {
          'x-order-token': trackingToken,
        })
      ).statusCode,
    ).toBe(409);
    let current = f.store.order(order.id)!;
    for (const status of ['preparing', 'ready', 'completed']) {
      const response = await f.request(
        'POST',
        `/orders/${order.id}/status`,
        { status, version: current.version },
        f.owner,
      );
      expect(response.statusCode, response.body).toBe(200);
      current = response.json();
    }
    expect((await f.request('GET', '/display', undefined, f.owner)).json()).toHaveLength(0);
    expect(current.history).toHaveLength(5);
  });
  it('supports automatic acceptance, shop closure and private display projections', async () => {
    const f = await fixture();
    await f.request(
      'PUT',
      '/admin/settings',
      { ...f.store.settings, acceptanceMode: 'always' },
      f.owner,
    );
    const result = (
      await f.request('POST', '/orders', f.input, f.guest, { 'idempotency-key': randomUUID() })
    ).json();
    expect(result.order.status).toBe('accepted');
    const display = (await f.request('GET', '/display', undefined, f.owner)).json()[0];
    expect(Object.keys(display).sort()).toEqual([
      'createdAt',
      'id',
      'number',
      'pickupCode',
      'status',
    ]);
    await f.request('PUT', '/admin/settings', { ...f.store.settings, isOpen: false }, f.owner);
    expect(
      (
        await f.request('POST', '/orders', f.input, f.guest, { 'idempotency-key': randomUUID() })
      ).json().code,
    ).toBe('SHOP_CLOSED');
  });
  it('requires cart review when the pricing mode changes', async () => {
    const f = await fixture();
    await f.request(
      'PUT',
      '/admin/settings',
      { ...f.store.settings, pricesEnabled: true },
      f.owner,
    );
    const response = await f.request('POST', '/orders', f.input, f.guest, {
      'idempotency-key': randomUUID(),
    });
    expect(response.statusCode).toBe(409);
    expect(response.json().code).toBe('CATALOG_CHANGED');
  });
});
it('exports a consistent backup and restores the full order history', async () => {
  const f = await fixture();
  const logo = `${randomUUID()}.svg`,
    bytes = '<svg xmlns="http://www.w3.org/2000/svg"><circle r="5"/></svg>';
  await writeFile(path.join(f.dir, 'media', logo), bytes);
  await f.request('POST', '/orders', f.input, f.owner, { 'idempotency-key': randomUUID() });
  const zip = await backup(f.store);
  await expect(restore(zip, f.dir)).rejects.toThrow('Stop the Duckling server');
  const target = `${f.dir}-restored`;
  cleanup.push(() => rm(target, { recursive: true, force: true }));
  await restore(zip, target);
  const restored = await createApp({
    dataDir: target,
    serveAssets: false,
    scheduledBackups: false,
  });
  cleanup.push(() => restored.app.close());
  expect(restored.store.orders()).toEqual(f.store.orders());
  expect(restored.store.products()).toHaveLength(8);
  expect(await readFile(path.join(target, 'media', logo), 'utf8')).toBe(bytes);
});

it('requires exclusive access and a quiet queue before making a pre-update backup', async () => {
  const f = await fixture();
  await expect(beforeUpdate(f.dir)).rejects.toThrow('Another Duckling process');
  await f.request('POST', '/orders', f.input, f.owner, { 'idempotency-key': randomUUID() });
  await f.app.close();
  await expect(beforeUpdate(f.dir)).rejects.toThrow('unfinished order');
  const old = new Store(f.dir);
  old.sqlite.prepare("UPDATE orders SET data=json_set(data,'$.status','completed')").run();
  const migrations = old.sqlite.prepare('SELECT * FROM migrations').all();
  old.sqlite.close();
  expect(await beforeUpdate(f.dir)).toMatch(/\.zip$/);
  const after = new Store(f.dir);
  expect(after.sqlite.prepare('SELECT * FROM migrations').all()).toEqual(migrations);
  after.sqlite.close();
});

it('pairs read-only displays once and revokes their sessions', async () => {
  const f = await fixture();
  const pair = (await f.request('POST', '/admin/displays', undefined, f.owner)).json();
  const response = await f.request('POST', '/displays/redeem', { code: pair.code });
  expect(response.statusCode, response.body).toBe(200);
  const display = `duckling_session=${response.cookies[0].value}`;
  expect((await f.request('GET', '/display', undefined, display)).statusCode).toBe(200);
  expect((await f.request('GET', '/catalog', undefined, display)).statusCode).toBe(403);
  expect((await f.request('GET', '/orders', undefined, display)).statusCode).toBe(403);
  expect((await f.request('POST', '/displays/redeem', { code: pair.code })).statusCode).toBe(403);
  await f.request('DELETE', '/admin/displays', undefined, f.owner);
  expect((await f.request('GET', '/display', undefined, display)).statusCode).toBe(401);
});

it('sends realtime invalidations without exposing order records', async () => {
  const f = await fixture();
  const messages: any[] = [];
  const address = await f.app.listen({ host: '127.0.0.1', port: 0 });
  const socket = new WebSocket(`${address.replace('http:', 'ws:')}/api/v1/events`, {
    headers: { cookie: f.owner, origin: 'http://localhost:5173' },
  });
  socket.on('message', (data) => messages.push(JSON.parse(data.toString())));
  await new Promise<void>((resolve, reject) => {
    socket.once('open', () => resolve());
    socket.once('error', reject);
  });
  await f.request('POST', '/orders', f.input, f.owner, { 'idempotency-key': randomUUID() });
  await vi.waitFor(() => expect(messages.some((m) => m.resource === 'orders')).toBe(true));
  expect(Object.keys(messages.find((m) => m.resource === 'orders')).sort()).toEqual([
    'at',
    'resource',
    'revision',
    'type',
  ]);
  socket.terminate();
});

it('creates an overdue backup after restart and finishes it before shutting down', async () => {
  const f = await fixture();
  await f.app.close();
  const restarted = await createApp({ dataDir: f.dir, serveAssets: false, scheduledBackups: true });
  await restarted.app.close();
  expect(
    (await readdir(path.join(f.dir, 'backups'))).filter((name) => name.endsWith('.zip')),
  ).toHaveLength(1);
});

describe('customization and order editing', () => {
  it('normalizes Unicode usernames, including umlauts and decomposed input', async () => {
    const f = await fixture();
    const create = await f.request(
      'POST',
      '/admin/users',
      { username: 'Änne Müller', password: 'unicode-password-123', role: 'barista' },
      f.owner,
    );
    expect(create.statusCode, create.body).toBe(200);
    const login = await f.request('POST', '/login', {
      username: 'A\u0308NNE MU\u0308LLER',
      password: 'unicode-password-123',
    });
    expect(login.statusCode, login.body).toBe(200);
    expect(login.json().username).toBe('Änne Müller');
    expect(
      (
        await f.request(
          'POST',
          '/admin/users',
          { username: 'änne müller', password: 'unicode-password-123', role: 'barista' },
          f.owner,
        )
      ).statusCode,
    ).toBe(409);
  });
  it('sets unique hashed PINs, signs in and revokes quick login', async () => {
    const f = await fixture();
    const user = (await f.request('GET', '/admin/users', undefined, f.owner)).json()[0];
    expect(
      (await f.request('PUT', `/admin/users/${user.id}/pin`, { pin: '582941' }, f.owner))
        .statusCode,
    ).toBe(200);
    const row = f.store.sqlite
      .prepare('SELECT pin_hash,pin_lookup FROM users WHERE id=?')
      .get(user.id) as any;
    expect(row.pin_hash).not.toContain('582941');
    expect(row.pin_lookup).not.toBe('582941');
    expect((await f.request('POST', '/login/pin', { pin: '000000' })).statusCode).toBe(401);
    const login = await f.request('POST', '/login/pin', { pin: '582941' });
    expect(login.statusCode, login.body).toBe(200);
    expect(login.json().role).toBe('admin');
    await f.request('DELETE', `/admin/users/${user.id}/pin`, undefined, f.owner);
    expect((await f.request('POST', '/login/pin', { pin: '582941' })).statusCode).toBe(401);
  });
  it('locks repeated PIN guesses independently of session cookies', async () => {
    const f = await fixture();
    for (let i = 0; i < 5; i++)
      expect(
        (
          await f.request('POST', '/login/pin', { pin: '000000' }, undefined, {
            cookie: `duckling_session=guess${i}`,
          })
        ).statusCode,
      ).toBe(i === 4 ? 429 : 401);
    expect((await f.request('POST', '/login/pin', { pin: '000000' })).statusCode).toBe(429);
  });
  it('persists the five-failure PIN lock for 24 hours, including parallel guesses and spoofed headers', async () => {
    const f = await fixture();
    const user = (await f.request('GET', '/admin/users', undefined, f.owner)).json()[0];
    await f.request('PUT', `/admin/users/${user.id}/pin`, { pin: '582941' }, f.owner);
    const guesses = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        f.request('POST', '/login/pin', { pin: '000000' }, undefined, {
          cookie: `duckling_session=guess${i}`,
          'x-forwarded-for': `203.0.113.${i + 1}`,
          'cf-connecting-ip': `203.0.113.${i + 1}`,
        }),
      ),
    );
    expect(guesses.filter((response) => response.statusCode === 401)).toHaveLength(4);
    expect(guesses.filter((response) => response.statusCode === 429)).toHaveLength(6);
    expect(guesses.find((response) => response.statusCode === 429)!.json().code).toBe('PIN_LOCKED');
    expect(Number(guesses[4].headers['retry-after'])).toBeGreaterThan(86390);
    expect((await f.request('POST', '/login/pin', { pin: '582941' })).statusCode).toBe(429);
    expect(
      (
        await f.app.inject({
          method: 'POST',
          url: '/api/v1/login/pin',
          payload: { pin: '582941' },
          headers: { 'x-duckling-request': '1' },
          remoteAddress: '192.0.2.20',
        })
      ).statusCode,
    ).toBe(200);
    expect(
      (await f.request('POST', '/login', { username: 'owner', password: 'a-long-test-password' }))
        .statusCode,
    ).toBe(200);
    const blockedUntil = (
      f.store.sqlite
        .prepare('SELECT blocked_until FROM login_attempts WHERE address=?')
        .get('127.0.0.1') as { blocked_until: number }
    ).blocked_until;
    await f.app.close();
    const restored = await createApp({
      dataDir: f.dir,
      serveAssets: false,
      scheduledBackups: false,
    });
    cleanup.push(() => restored.app.close());
    const login = () =>
      restored.app.inject({
        method: 'POST',
        url: '/api/v1/login/pin',
        payload: { pin: '582941' },
        headers: { 'x-duckling-request': '1' },
      });
    expect((await login()).statusCode).toBe(429);
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date(blockedUntil - 1));
      expect((await login()).statusCode).toBe(429);
      vi.setSystemTime(new Date(blockedUntil + 1));
      expect((await login()).statusCode).toBe(200);
      expect(
        restored.store.sqlite
          .prepare('SELECT address FROM login_attempts WHERE address=?')
          .get('127.0.0.1'),
      ).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it('evaluates timezone-aware schedules, midnight boundaries and manual override', () => {
    const settings = {
      ...defaultSettings,
      isOpen: true,
      acceptanceMode: 'schedule' as const,
      timezone: 'Europe/Berlin',
      outsideSchedule: 'closed' as const,
      acceptanceSchedule: [{ days: [1], mode: 'automatic' as const, start: '22:00', end: '02:00' }],
    };
    expect(acceptance(settings, new Date('2026-11-30T21:00:00Z'))).toMatchObject({
      isOpen: true,
      autoAccept: true,
    });
    expect(acceptance(settings, new Date('2026-12-01T00:59:00Z'))).toMatchObject({
      isOpen: true,
      autoAccept: true,
    });
    expect(acceptance(settings, new Date('2026-12-01T01:00:00Z'))).toMatchObject({
      isOpen: false,
      autoAccept: false,
    });
    expect(
      acceptance({ ...settings, outsideSchedule: 'manual' }, new Date('2026-12-01T12:00:00Z')),
    ).toMatchObject({ isOpen: true, autoAccept: false });
    expect(
      acceptance({ ...settings, isOpen: false }, new Date('2026-11-30T21:30:00Z')).isOpen,
    ).toBe(false);
  });
  it('locks a pending guest order during editing, saves atomically and disallows late changes', async () => {
    const f = await fixture();
    const created = (
      await f.request('POST', '/orders', f.input, f.guest, { 'idempotency-key': randomUUID() })
    ).json();
    const headers = { 'x-order-token': created.trackingToken };
    const begin = await f.request(
      'POST',
      '/tracking/edit',
      { version: created.order.version },
      f.guest,
      headers,
    );
    expect(begin.statusCode, begin.body).toBe(200);
    const lock = begin.json();
    const staff = (
      await f.request('GET', `/orders/${created.order.id}`, undefined, f.owner)
    ).json();
    expect(staff.editingUntil).toBeTruthy();
    const blocked = await f.request(
      'POST',
      `/orders/${created.order.id}/status`,
      { version: staff.version, status: 'accepted' },
      f.owner,
    );
    expect(blocked.json().code).toBe('ORDER_EDITING');
    expect(
      (
        await f.request('POST', '/tracking/edit', { version: lock.order.version }, f.guest, headers)
      ).json().code,
    ).toBe('ORDER_EDITING');
    expect(
      (
        await f.request(
          'POST',
          '/tracking/edit',
          { version: lock.order.version, lease: lock.lease },
          f.guest,
          headers,
        )
      ).statusCode,
    ).toBe(200);
    const saved = await f.request(
      'PUT',
      '/tracking/edit',
      {
        ...f.input,
        items: [{ ...f.input.items[0], quantity: 3 }],
        note: 'Mit Hafer, bitte.',
        version: lock.order.version,
        lease: lock.lease,
      },
      f.guest,
      headers,
    );
    expect(saved.statusCode, saved.body).toBe(200);
    expect(saved.json().items[0].quantity).toBe(3);
    expect(saved.json().editingUntil).toBeUndefined();
    const accepted = await f.request(
      'POST',
      `/orders/${created.order.id}/status`,
      { version: saved.json().version, status: 'accepted' },
      f.owner,
    );
    expect(accepted.statusCode, accepted.body).toBe(200);
    expect(
      (
        await f.request(
          'POST',
          '/tracking/edit',
          { version: accepted.json().version },
          f.guest,
          headers,
        )
      ).statusCode,
    ).toBe(200);
  });
  it('expires abandoned edit leases and protects against stale staff requests', async () => {
    const f = await fixture();
    const created = (
      await f.request('POST', '/orders', f.input, f.guest, { 'idempotency-key': randomUUID() })
    ).json();
    await f.request('POST', '/tracking/edit', { version: created.order.version }, f.guest, {
      'x-order-token': created.trackingToken,
    });
    f.store.sqlite
      .prepare('UPDATE order_edits SET expires_at=?')
      .run(new Date(Date.now() - 1000).toISOString());
    const order = f.store.order(created.order.id)!;
    expect(order.editingUntil).toBeUndefined();
    expect(
      (
        await f.request(
          'POST',
          `/orders/${order.id}/status`,
          { version: order.version, status: 'accepted' },
          f.owner,
        )
      ).statusCode,
    ).toBe(200);
  });
  it('hides revoked invitations and rejects previously redeemed sessions immediately', async () => {
    const f = await fixture();
    await f.request('DELETE', `/admin/invitations/${f.invite.id}`, undefined, f.owner);
    expect((await f.request('GET', '/admin/invitations', undefined, f.owner)).json()).toHaveLength(
      0,
    );
    expect((await f.request('GET', '/session', undefined, f.guest)).json().code).toBe(
      'INVALID_INVITATION',
    );
    expect(
      (await f.request('POST', '/invitations/redeem', { code: f.invite.code })).json().code,
    ).toBe('INVALID_INVITATION');
  });
  it('allows only POS staff to change availability and detects competing edits', async () => {
    const f = await fixture();
    expect(
      (
        await f.request(
          'POST',
          `/products/${f.product.id}/availability`,
          { available: false, version: f.product.version },
          f.guest,
        )
      ).statusCode,
    ).toBe(403);
    expect(
      (
        await f.request(
          'POST',
          `/products/${f.product.id}/availability`,
          { available: false, version: f.product.version },
          f.owner,
        )
      ).statusCode,
    ).toBe(200);
    expect(
      (
        await f.request('POST', '/orders', f.input, f.guest, { 'idempotency-key': randomUUID() })
      ).json().code,
    ).toBe('PRODUCT_UNAVAILABLE');
    expect(
      (
        await f.request(
          'POST',
          `/products/${f.product.id}/availability`,
          { available: true, version: f.product.version },
          f.owner,
        )
      ).json().code,
    ).toBe('CATALOG_CHANGED');
  });
  it('sanitizes active SVG content and rejects malformed XML and entities', () => {
    const clean = sanitizeLogo(
      Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" onload="alert(1)"><script>alert(1)</script><path d="M0 0h4v4" fill="#204f40"/><use href="https://bad.invalid/a.svg#x"/><foreignObject><div>Bad</div></foreignObject></svg>',
      ),
    );
    expect(clean.extension).toBe('svg');
    expect(clean.bytes.toString()).not.toMatch(/script|onload|https:|foreignObject/);
    expect(clean.bytes.toString()).toContain('fill="#204f40"');
    expect(() => sanitizeLogo(Buffer.from('<!DOCTYPE svg [<!ENTITY x "bad">]><svg/>'))).toThrow();
  });
});

it('rejects overlapping day groups including overnight and week-boundary collisions', async () => {
  const f = await fixture();
  const slots = [
    { days: [1, 2, 3, 4, 5], start: '09:00', end: '12:00', mode: 'automatic' as const },
    { days: [1, 2, 3, 4, 5], start: '12:00', end: '18:00', mode: 'manual' as const },
  ];
  expect(scheduleOverlaps(slots)).toBe(false);
  const valid = await f.request(
    'PUT',
    '/admin/settings',
    {
      ...f.store.settings,
      acceptanceMode: 'schedule',
      acceptanceSchedule: slots,
      outsideSchedule: 'closed',
    },
    f.owner,
  );
  expect(valid.statusCode, valid.body).toBe(200);
  const invalid = await f.request(
    'PUT',
    '/admin/settings',
    {
      ...f.store.settings,
      acceptanceSchedule: [
        ...slots,
        { days: [5, 6, 0], start: '11:00', end: '13:00', mode: 'closed' },
      ],
    },
    f.owner,
  );
  expect(invalid.json().code).toBe('SCHEDULE_OVERLAP');
  expect(
    scheduleOverlaps([
      { days: [0], start: '23:00', end: '02:00', mode: 'automatic' },
      { days: [1], start: '01:00', end: '03:00', mode: 'manual' },
    ]),
  ).toBe(true);
  expect(
    acceptance(
      { ...f.store.settings, acceptanceSchedule: slots },
      new Date('2026-11-30T12:00:00Z'),
    ),
  ).toMatchObject({ isOpen: true, autoAccept: false });
});
it('allows editing in the optional queue and lets kitchen staff cancel preparation', async () => {
  const f = await fixture();
  f.store.settings = { ...f.store.settings, detailedPreparation: true, acceptanceMode: 'always' };
  const created = (
    await f.request('POST', '/orders', f.input, f.guest, { 'idempotency-key': randomUUID() })
  ).json();
  expect(created.order.status).toBe('accepted');
  const headers = { 'x-order-token': created.trackingToken };
  const lock = await f.request(
    'POST',
    '/tracking/edit',
    { version: created.order.version },
    f.guest,
    headers,
  );
  expect(lock.statusCode, lock.body).toBe(200);
  await f.request('DELETE', '/tracking/edit', { lease: lock.json().lease }, f.guest, headers);
  await f.request(
    'POST',
    '/admin/users',
    { username: 'Küche', password: 'kitchen-password-123', role: 'kitchen' },
    f.owner,
  );
  const login = await f.request('POST', '/login', {
    username: 'Küche',
    password: 'kitchen-password-123',
  });
  const cookie = `duckling_session=${login.cookies[0].value}`;
  const cancelled = await f.request(
    'POST',
    `/orders/${created.order.id}/status`,
    { version: f.store.order(created.order.id)!.version, status: 'cancelled' },
    cookie,
  );
  expect(cancelled.statusCode, cancelled.body).toBe(200);
});
it('offers stable copyable invitation links to admins and preserves revocation', async () => {
  const f = await fixture();
  const invitations = (await f.request('GET', '/admin/invitations', undefined, f.owner)).json();
  expect(invitations[0].url).toBe(f.invite.url);
  expect((await f.request('GET', '/admin/invitations', undefined, f.guest)).statusCode).toBe(403);
  await f.request('DELETE', `/admin/invitations/${f.invite.id}`, undefined, f.owner);
  expect(
    (await f.request('POST', `/admin/invitations/${f.invite.id}/link`, undefined, f.owner))
      .statusCode,
  ).toBe(404);
});

it('snapshots service estimates, allows tracking-only and staff editing in the queue, and locks all transitions', async () => {
  const f = await fixture();
  f.store.settings = { ...f.store.settings, detailedPreparation: true, acceptanceMode: 'always' };
  const { id, version, ...product } = f.product;
  const updated = await f.request('PUT', `/admin/products/${id}`, { ...product }, f.owner);
  expect(updated.statusCode, updated.body).toBe(200);
  const input = { ...f.input, items: [{ ...f.input.items[0], version: updated.json().version }] };
  const created = (
    await f.request('POST', '/orders', input, f.guest, { 'idempotency-key': randomUUID() })
  ).json();
  expect(created.order.status).toBe('accepted');
  expect(created.order.preparationSeconds).toBeGreaterThan(0);
  expect(created.order.preparationStartedAt).toBeUndefined();
  const headers = { 'x-order-token': created.trackingToken };
  expect(
    (await f.request('GET', '/tracking/catalog', undefined, undefined, headers)).statusCode,
  ).toBe(200);
  expect((await f.request('GET', '/tracking/catalog')).statusCode).toBe(404);
  const lock = (
    await f.request(
      'POST',
      '/tracking/edit',
      { version: created.order.version },
      undefined,
      headers,
    )
  ).json();
  expect(lock.lease).toBeTruthy();
  expect(lock.order.history.every((h: any) => ['staff', 'guest'].includes(h.actor))).toBe(true);
  for (const status of ['preparing', 'ready', 'cancelled']) {
    const blocked = await f.request(
      'POST',
      `/orders/${created.order.id}/status`,
      { version: lock.order.version, status },
      f.owner,
    );
    expect(blocked.json().code).toBe('ORDER_EDITING');
  }
  const edited = await f.request(
    'PUT',
    '/tracking/edit',
    {
      ...input,
      items: [{ ...input.items[0], quantity: 3 }],
      version: lock.order.version,
      lease: lock.lease,
    },
    f.owner,
    headers,
  );
  expect(edited.statusCode, edited.body).toBe(200);
  expect(edited.json().preparationSeconds).toBeGreaterThan(created.order.preparationSeconds);
  const second = (
    await f.request('POST', '/tracking/edit', { version: edited.json().version }, f.owner, headers)
  ).json();
  expect(second.lease).toBeTruthy();
  const released = (
    await f.request('DELETE', '/tracking/edit', { lease: second.lease }, undefined, headers)
  ).json();
  const preparing = (
    await f.request(
      'POST',
      `/orders/${created.order.id}/status`,
      { version: released.version, status: 'preparing' },
      f.owner,
    )
  ).json();
  expect(preparing.preparationStartedAt).toBeTruthy();
  expect(
    (await f.request('POST', '/tracking/edit', { version: preparing.version }, undefined, headers))
      .statusCode,
  ).toBe(200);
  f.store.settings = { ...f.store.settings, serviceTargetSeconds: 600 };
  expect(f.store.order(created.order.id)!.preparationSeconds).toBe(preparing.preparationSeconds);
  const link = await f.request('GET', `/orders/${created.order.id}/tracking`, undefined, f.owner);
  expect(link.json().token).toBe(created.trackingToken);
  expect(
    (await f.request('GET', `/orders/${created.order.id}/tracking`, undefined, f.guest)).statusCode,
  ).toBe(403);
});

it('validates optional defaults, atomically reorders products and rejects stale grids', async () => {
  const f = await fixture();
  const { id, version, ...product } = f.product;
  const options = ['a', 'b'].map((id) => ({ id, name: id, price: 0, defaultActive: true }));
  const body = { ...product, groups: [{ id: 'extras', name: 'Extras', min: 0, max: 1, options }] };
  expect((await f.request('PUT', `/admin/products/${id}`, body, f.owner)).json().code).toBe(
    'INVALID_GROUPS',
  );
  body.groups[0].max = 2;
  expect((await f.request('PUT', `/admin/products/${id}`, body, f.owner)).statusCode).toBe(200);
  const products = f.store
    .products()
    .sort((a, b) => a.sort - b.sort)
    .reverse()
    .map((p) => ({ id: p.id, version: p.version }));
  const reordered = await f.request('POST', '/admin/products/reorder', { products }, f.owner);
  expect(reordered.statusCode, reordered.body).toBe(200);
  const ordered = () =>
    f.store
      .products()
      .sort((a, b) => a.sort - b.sort)
      .map((p) => p.id);
  expect(ordered()).toEqual(products.map((p) => p.id));
  expect(
    (
      await f.request(
        'POST',
        '/admin/products/reorder',
        { products: [...products].reverse() },
        f.owner,
      )
    ).statusCode,
  ).toBe(409);
  expect(ordered()).toEqual(products.map((p) => p.id));
  expect(
    (await f.request('POST', '/admin/products/reorder', { products }, f.guest)).statusCode,
  ).toBe(403);
});

it('reorders categories atomically, rejects stale snapshots and preserves product versions', async () => {
  const f = await fixture();
  const categories = [...f.store.categories()].reverse();
  const versions = f.store.products().map((product) => [product.id, product.version]);
  const reorder = await f.request('POST', '/admin/categories/reorder', { categories }, f.owner);
  expect(reorder.statusCode, reorder.body).toBe(200);
  expect(f.store.categories().map((category) => category.id)).toEqual(
    categories.map((category) => category.id),
  );
  expect(f.store.products().map((product) => [product.id, product.version])).toEqual(versions);
  const current = f.store.categories();
  const edited = { ...current[0]!, name: 'Changed by another administrator' };
  expect(
    (await f.request('PUT', `/admin/categories/${edited.id}`, edited, f.owner)).statusCode,
  ).toBe(200);
  const stale = await f.request(
    'POST',
    '/admin/categories/reorder',
    { categories: current.reverse() },
    f.owner,
  );
  expect(stale.statusCode, stale.body).toBe(409);
  expect(f.store.categories().map((category) => category.id)).toEqual(
    categories.map((category) => category.id),
  );
  expect(f.store.categories()[0]!.name).toBe(edited.name);
  const duplicate = await f.request(
    'POST',
    '/admin/categories/reorder',
    { categories: [edited, edited] },
    f.owner,
  );
  expect(duplicate.statusCode, duplicate.body).toBe(409);
  expect(
    (
      await f.request(
        'POST',
        '/admin/categories/reorder',
        { categories: f.store.categories() },
        f.guest,
      )
    ).statusCode,
  ).toBe(403);
});

it('filters and paginates history with stable page snapshots, Unicode search and venue-local date boundaries', async () => {
  const f = await fixture();
  f.store.settings = { ...f.store.settings, timezone: 'Europe/Berlin' };
  const principal = {
    kind: 'staff' as const,
    role: 'admin' as const,
    userId: 'history-test',
    username: 'owner',
    sessionHash: 'history-test',
  };
  const dates = [
    '2026-03-28T22:59:59.000Z',
    '2026-03-28T23:00:00.000Z',
    '2026-03-29T21:59:59.000Z',
    '2026-03-29T22:00:00.000Z',
  ];
  for (let i = 0; i < 22; i++) {
    const { order } = createOrder(f.store, f.input, randomUUID(), principal);
    order.source = i % 2 ? 'guest' : 'pos';
    order.serviceMode = i % 2 ? 'takeaway' : 'dine-in';
    order.status = i % 3 ? 'completed' : 'cancelled';
    if (dates[i]) order.createdAt = dates[i]!;
    if (i === 1) order.items[0].name = 'Crème Brûlée';
    f.store.saveOrder(order);
  }
  const first = (
    await f.request('GET', '/admin/order-history?page=1&limit=10', undefined, f.owner)
  ).json();
  expect(first).toMatchObject({ page: 1, total: 22, pageCount: 3, limit: 10 });
  createOrder(f.store, f.input, randomUUID(), principal);
  const second = (
    await f.request(
      'GET',
      `/admin/order-history?page=2&limit=10&through=${first.through}`,
      undefined,
      f.owner,
    )
  ).json();
  expect(second.total).toBe(22);
  expect(new Set([...first.items, ...second.items].map((o: any) => o.id)).size).toBe(20);
  const last = (
    await f.request(
      'GET',
      `/admin/order-history?page=99&limit=10&through=${first.through}`,
      undefined,
      f.owner,
    )
  ).json();
  expect(last).toMatchObject({ page: 3, total: 22 });
  expect(last.items).toHaveLength(2);
  const query = async (filters: string) =>
    (
      await f.request('GET', `/admin/order-history?page=1&limit=10&${filters}`, undefined, f.owner)
    ).json();
  expect((await query(`q=${encodeURIComponent('CRÈME')}`)).total).toBe(1);
  const filtered = await query('source=guest&status=completed&serviceMode=takeaway');
  expect(filtered.total).toBeGreaterThan(0);
  expect(
    filtered.items.every(
      (o: any) => o.source === 'guest' && o.status === 'completed' && o.serviceMode === 'takeaway',
    ),
  ).toBe(true);
  expect((await query('from=2026-03-29&to=2026-03-29')).total).toBe(2);
  expect((await query('from=2026-03-30&to=2026-03-29')).code).toBe('INVALID_DATE_RANGE');
  expect(
    (await f.request('GET', '/admin/order-history?page=1&from=2026-02-31', undefined, f.owner))
      .statusCode,
  ).toBe(400);
  expect(
    (await f.request('GET', '/admin/order-history?page=1', undefined, f.guest)).statusCode,
  ).toBe(403);
});

it('paginates history by a stable cursor without duplicates when new orders arrive', async () => {
  const f = await fixture();
  const create = () =>
    createOrder(f.store, f.input, randomUUID(), {
      kind: 'staff',
      role: 'admin',
      userId: 'history-test',
      username: 'owner',
      sessionHash: 'history-test',
    });
  for (let i = 0; i < 65; i++) create();
  const first = (
    await f.request('GET', '/admin/order-history?limit=30', undefined, f.owner)
  ).json();
  expect(first.items).toHaveLength(30);
  expect(first.items[0].number).toBe(65);
  create();
  const second = (
    await f.request(
      'GET',
      `/admin/order-history?limit=30&before=${first.nextCursor}`,
      undefined,
      f.owner,
    )
  ).json();
  const third = (
    await f.request(
      'GET',
      `/admin/order-history?limit=30&before=${second.nextCursor}`,
      undefined,
      f.owner,
    )
  ).json();
  expect(third.nextCursor).toBeNull();
  expect(new Set([...first.items, ...second.items, ...third.items].map((o) => o.id)).size).toBe(65);
  expect(
    (await f.request('GET', '/admin/order-history?limit=1000', undefined, f.owner)).statusCode,
  ).toBe(400);
  expect((await f.request('GET', '/admin/order-history', undefined, f.guest)).statusCode).toBe(403);
});

it('includes recent terminal events for action sounds while the active board stays clean', async () => {
  const f = await fixture();
  const created = (
    await f.request('POST', '/orders', f.input, f.guest, { 'idempotency-key': randomUUID() })
  ).json();
  await f.request(
    'POST',
    `/orders/${created.order.id}/status`,
    { version: 1, status: 'cancelled' },
    f.owner,
  );
  expect((await f.request('GET', '/orders', undefined, f.owner)).json()).toHaveLength(0);
  expect((await f.request('GET', '/orders?recent=true', undefined, f.owner)).json()[0].status).toBe(
    'cancelled',
  );
  expect((await f.request('GET', '/orders?recent=true', undefined, f.guest)).statusCode).toBe(403);
  await f.request(
    'POST',
    '/admin/users',
    { username: 'Barista', password: 'barista-password-123', role: 'barista' },
    f.owner,
  );
  const login = await f.request('POST', '/login', {
    username: 'Barista',
    password: 'barista-password-123',
  });
  const barista = `duckling_session=${login.cookies[0].value}`;
  expect((await f.request('POST', '/admin/displays', undefined, barista)).statusCode).toBe(200);
  expect((await f.request('POST', '/admin/displays', undefined, f.guest)).statusCode).toBe(403);
});

it('keeps connection health available when a session exhausts its API request budget', async () => {
  const f = await fixture();
  let limited = false;
  for (let i = 0; i < 190; i++) {
    const response = await f.request('GET', '/session', undefined, f.owner);
    if (response.statusCode === 429) {
      limited = true;
      break;
    }
  }
  expect(limited).toBe(true);
  for (const url of ['/health', '/api/v1/health']) {
    const health = await f.app.inject({ url, headers: { cookie: f.owner } });
    expect(health.statusCode, health.body).toBe(200);
    expect(health.json()).toEqual({ ok: true });
    expect((await f.app.inject({ url })).json()).toEqual({ ok: true });
  }
});

it('updates invitation greetings and prefixes, counts idempotent orders once and protects option availability', async () => {
  const f = await fixture();
  const changed = await f.request(
    'PUT',
    `/admin/invitations/${f.invite.id}`,
    { label: 'Friends', displayName: '  Jörg  ', pickupPrefix: 'VIP-' },
    f.owner,
  );
  expect(changed.statusCode).toBe(200);
  expect((await f.request('GET', '/session', undefined, f.guest)).json().displayName).toBe('Jörg');
  const key = randomUUID(),
    first = await f.request('POST', '/orders', f.input, f.guest, { 'idempotency-key': key });
  expect(first.json().order.pickupCode).toBe('VIP-000');
  await f.request('POST', '/orders', f.input, f.guest, { 'idempotency-key': key });
  expect(
    (await f.request('GET', '/admin/invitations', undefined, f.owner)).json()[0],
  ).toMatchObject({ displayName: 'Jörg', pickupPrefix: 'VIP-', orderCount: 1 });
  const { id, version, ...product } = f.product;
  const saved = await f.request(
    'PUT',
    `/admin/products/${id}`,
    {
      ...product,
      groups: [
        {
          id: 'milk',
          name: 'Milk',
          min: 0,
          max: 1,
          options: [{ id: 'oat', name: 'Oat', price: 0, defaultActive: true, available: true }],
        },
      ],
    },
    f.owner,
  );
  const off = await f.request(
    'POST',
    `/products/${id}/options/oat/availability`,
    { available: false, version: saved.json().version },
    f.owner,
  );
  expect(off.statusCode).toBe(200);
  expect(
    (await f.request('GET', '/catalog', undefined, f.guest))
      .json()
      .products.find((p: any) => p.id === id).groups[0].options[0].available,
  ).toBe(false);
  const unavailable = await f.request(
    'POST',
    '/orders',
    {
      ...f.input,
      items: [{ ...f.input.items[0], version: off.json().version, optionIds: ['oat'] }],
    },
    f.guest,
    { 'idempotency-key': randomUUID() },
  );
  expect(unavailable.json().code).toBe('OPTION_UNAVAILABLE');
  expect(
    (
      await f.request(
        'POST',
        `/products/${id}/options/oat/availability`,
        { available: true, version: off.json().version },
        f.guest,
      )
    ).statusCode,
  ).toBe(403);
  expect(
    (
      await f.request(
        'POST',
        `/products/${id}/options/oat/availability`,
        { available: true, version: saved.json().version },
        f.owner,
      )
    ).statusCode,
  ).toBe(409);
});

it('requires manual approval for append-only preparation additions and keeps originals intact on rejection', async () => {
  const f = await fixture();
  f.store.settings = {
    ...f.store.settings,
    acceptanceMode: 'always',
    detailedPreparation: false,
    pricesEnabled: true,
  };
  const created = (
    await f.request('POST', '/orders', f.input, f.guest, { 'idempotency-key': randomUUID() })
  ).json();
  const original = created.order;
  const headers = { 'x-order-token': created.trackingToken };
  f.store.settings = { ...f.store.settings, detailedPreparation: true, pricesEnabled: false };
  const editCatalog = (
    await f.request('GET', '/tracking/catalog', undefined, undefined, headers)
  ).json();
  expect(editCatalog.settings.pricesEnabled).toBe(true);
  expect(
    editCatalog.products.find((product: any) => product.id === f.product.id).price,
  ).toBeGreaterThan(0);
  const ready = (order: any) =>
    f.request(
      'POST',
      `/orders/${order.id}/status`,
      { version: order.version, status: 'ready' },
      f.owner,
    );
  async function propose(order: any) {
    const lock = (
      await f.request('POST', '/tracking/edit', { version: order.version }, undefined, headers)
    ).json();
    expect(lock.mode).toBe('add');
    expect((await ready(lock.order)).json().code).toBe('ORDER_EDITING');
    const saved = await f.request(
      'PUT',
      '/tracking/edit',
      {
        ...f.input,
        items: [{ ...f.input.items[0], quantity: 1, note: 'Additional only' }],
        note: 'Extra please',
        version: lock.order.version,
        lease: lock.lease,
      },
      undefined,
      headers,
    );
    expect(saved.statusCode, saved.body).toBe(200);
    return saved.json();
  }
  const first = await propose(original);
  expect(first.items).toEqual(original.items);
  expect(first.total).toBe(original.total);
  expect(first.additions[0].status).toBe('pending');
  expect((await ready(first)).json().code).toBe('ADDITION_PENDING');
  expect(
    (await f.request('POST', '/tracking/edit', { version: first.version }, undefined, headers))
      .statusCode,
  ).toBe(409);
  const decisionUrl = (order: any) => `/orders/${order.id}/additions/${order.additions.at(-1).id}`;
  expect(
    (
      await f.request(
        'POST',
        decisionUrl(first),
        { version: first.version, decision: 'accepted' },
        f.guest,
      )
    ).statusCode,
  ).toBe(403);
  const declined = (
    await f.request(
      'POST',
      decisionUrl(first),
      { version: first.version, decision: 'rejected' },
      f.owner,
    )
  ).json();
  expect(declined.items).toEqual(original.items);
  expect(declined.note).toBe(original.note);
  expect(declined.total).toBe(original.total);
  expect(declined.preparationSeconds).toBe(original.preparationSeconds);
  expect(declined.status).toBe('accepted');
  const next = await propose(declined);
  const accepted = await f.request(
    'POST',
    decisionUrl(next),
    { version: next.version, decision: 'accepted' },
    f.owner,
  );
  expect(accepted.statusCode, accepted.body).toBe(200);
  const merged = accepted.json();
  expect(merged.items[0]).toEqual(original.items[0]);
  expect(merged.items).toHaveLength(2);
  expect(merged.total).toBe(original.total + next.additions.at(-1).total);
  expect(merged.preparationSeconds).toBeGreaterThan(original.preparationSeconds);
  expect(merged.note).toBe(`${original.note}\nExtra please`);
  expect(
    (
      await f.request(
        'POST',
        decisionUrl(next),
        { version: next.version, decision: 'accepted' },
        f.owner,
      )
    ).statusCode,
  ).toBe(409);
  expect((await ready(merged)).statusCode).toBe(200);
});

it('expires idle guest sessions without extending them through background reads, and renews on interaction', async () => {
  const f = await fixture();
  const old = new Date(Date.now() - 9 * 60000).toISOString();
  f.store.sqlite.prepare("UPDATE sessions SET last_active_at=? WHERE kind='guest'").run(old);
  expect((await f.request('GET', '/bootstrap', undefined, f.guest)).json().session.kind).toBe(
    'guest',
  );
  expect(
    (f.store.sqlite.prepare("SELECT last_active_at FROM sessions WHERE kind='guest'").get() as any)
      .last_active_at,
  ).toBe(old);
  expect((await f.request('POST', '/session/activity', undefined, f.guest)).statusCode).toBe(200);
  expect(
    (f.store.sqlite.prepare("SELECT last_active_at FROM sessions WHERE kind='guest'").get() as any)
      .last_active_at,
  ).not.toBe(old);
  f.store.sqlite
    .prepare("UPDATE sessions SET last_active_at=? WHERE kind='guest'")
    .run(new Date(Date.now() - 10 * 60000 - 1).toISOString());
  expect((await f.request('GET', '/catalog', undefined, f.guest)).statusCode).toBe(401);
  expect((await f.request('POST', '/session/activity', undefined, f.guest)).statusCode).toBe(401);
  expect((await f.request('GET', '/session', undefined, f.owner)).statusCode).toBe(200);
  expect((await f.request('POST', '/invitations/redeem', { code: f.invite.code })).statusCode).toBe(
    200,
  );
});

it('preserves null prefix inheritance and explicit empty prefixes across HTTP validation', async () => {
  const f = await fixture();
  const config = {
    ...f.store.settings,
    pickup: { ...f.store.settings.pickup, defaultPrefix: '#', posPrefix: null, guestPrefix: null },
  };
  const saved = await f.request('PUT', '/admin/settings', config, f.owner);
  expect(saved.statusCode, saved.body).toBe(200);
  expect(saved.json().pickup.posPrefix).toBeNull();
  expect(saved.json().pickup.guestPrefix).toBeNull();
  const invitation = await f.request(
    'PUT',
    `/admin/invitations/${f.invite.id}`,
    { label: 'Friends', pickupPrefix: null },
    f.owner,
  );
  expect(invitation.statusCode, invitation.body).toBe(200);
  expect(
    (
      f.store.sqlite
        .prepare('SELECT pickup_prefix FROM invitations WHERE id=?')
        .get(f.invite.id) as any
    ).pickup_prefix,
  ).toBeNull();
  expect(
    (
      await f.request('POST', '/orders', f.input, f.guest, { 'idempotency-key': randomUUID() })
    ).json().order.pickupCode,
  ).toBe('#000');
  const empty = await f.request(
    'PUT',
    '/admin/settings',
    { ...config, pickup: { ...config.pickup, posPrefix: '' } },
    f.owner,
  );
  expect(empty.json().pickup.posPrefix).toBe('');
  expect(
    (
      await f.request('POST', '/orders', f.input, f.owner, { 'idempotency-key': randomUUID() })
    ).json().order.pickupCode,
  ).toBe('000');
});

it('pins the editing mode so settings changes cannot turn a queued replacement into appended items', async () => {
  const f = await fixture();
  f.store.settings = { ...f.store.settings, acceptanceMode: 'always', detailedPreparation: true };
  const created = (
    await f.request('POST', '/orders', f.input, f.guest, { 'idempotency-key': randomUUID() })
  ).json();
  const headers = { 'x-order-token': created.trackingToken };
  const lock = (
    await f.request(
      'POST',
      '/tracking/edit',
      { version: created.order.version },
      undefined,
      headers,
    )
  ).json();
  expect(lock.mode).toBe('edit');
  f.store.settings = { ...f.store.settings, detailedPreparation: false };
  const save = await f.request(
    'PUT',
    '/tracking/edit',
    { ...f.input, version: lock.order.version, lease: lock.lease },
    undefined,
    headers,
  );
  expect(save.statusCode, save.body).toBe(409);
  expect(f.store.order(created.order.id)!.items).toEqual(created.order.items);
  expect(f.store.order(created.order.id)!.additions).toBeUndefined();
  expect(
    (await f.request('DELETE', '/tracking/edit', { lease: lock.lease }, undefined, headers))
      .statusCode,
  ).toBe(200);
  const staffExpiry = await f.request('POST', '/session/guest/expire', undefined, f.owner);
  expect(staffExpiry.cookies).toHaveLength(0);
  expect((await f.request('GET', '/session', undefined, f.owner)).statusCode).toBe(200);
});

describe('display package and unanswered request deadlines', () => {
  it('revokes paired screens and unused pairing links permanently when disabling the display', async () => {
    const f = await fixture();
    const first = (await f.request('POST', '/admin/displays', {}, f.owner)).json();
    const second = (await f.request('POST', '/admin/displays', {}, f.owner)).json();
    const redeemed = await f.request('POST', '/displays/redeem', { code: first.code });
    expect(redeemed.statusCode).toBe(200);
    const display = `duckling_session=${redeemed.cookies[0].value}`;
    expect((await f.request('GET', '/display', undefined, display)).statusCode).toBe(200);
    const disabled = { ...f.store.settings, pickupDisplayEnabled: false };
    expect((await f.request('PUT', '/admin/settings', disabled, f.owner)).statusCode).toBe(200);
    expect(
      (await f.request('GET', '/bootstrap', undefined, display)).json().session,
    ).toBeUndefined();
    expect((await f.request('GET', '/display', undefined, f.owner)).json().code).toBe(
      'FEATURE_DISABLED',
    );
    expect((await f.request('POST', '/admin/displays', {}, f.owner)).statusCode).toBe(403);
    await f.request('PUT', '/admin/settings', { ...disabled, pickupDisplayEnabled: true }, f.owner);
    expect((await f.request('GET', '/display', undefined, display)).statusCode).toBe(401);
    expect((await f.request('POST', '/displays/redeem', { code: second.code })).statusCode).toBe(
      403,
    );
    const third = (await f.request('POST', '/admin/displays', {}, f.owner)).json();
    expect((await f.request('POST', '/displays/redeem', { code: third.code })).statusCode).toBe(
      200,
    );
  });

  it('expires only unanswered requests, respects active edits, and records the automatic reason once', async () => {
    const f = await fixture();
    const submit = async (staff = false) =>
      (
        await f.request('POST', '/orders', f.input, staff ? f.owner : f.guest, {
          'idempotency-key': randomUUID(),
        })
      ).json().order;
    const expired = await submit(),
      fresh = await submit(),
      accepted = await submit(true),
      edited = await submit();
    const now = Date.now();
    for (const order of [expired, accepted, edited]) {
      f.store.saveOrder({ ...order, createdAt: new Date(now - 6 * 60000).toISOString() });
    }
    f.store.sqlite
      .prepare('INSERT INTO order_edits(order_id,lease_hash,expires_at,mode) VALUES (?,?,?,?)')
      .run(edited.id, 'lease', new Date(now + 60000).toISOString(), 'replace');
    expect(rejectExpiredOrders(f.store, now)).toEqual([]);
    f.store.settings = { ...f.store.settings, autoRejectAfterMinutes: 5 };
    expect(rejectExpiredOrders(f.store, now)).toEqual([expired.id]);
    expect(f.store.order(expired.id)).toMatchObject({
      status: 'rejected',
      statusReason: expect.stringContaining('5 Minuten'),
    });
    expect(f.store.order(expired.id)!.history.at(-1)).toMatchObject({
      actor: 'system',
      status: 'rejected',
    });
    expect(f.store.order(fresh.id)!.status).toBe('pending');
    expect(f.store.order(accepted.id)!.status).toBe('accepted');
    expect(f.store.order(edited.id)!.status).toBe('pending');
    expect(rejectExpiredOrders(f.store, now)).toEqual([]);
    f.store.sqlite.prepare('DELETE FROM order_edits WHERE order_id=?').run(edited.id);
    expect(rejectExpiredOrders(f.store, now)).toEqual([edited.id]);
  });

  it('fills new settings for existing installations without losing customized tracker copy', async () => {
    const f = await fixture();
    const legacy = JSON.parse(JSON.stringify(f.store.settings));
    delete legacy.pickupDisplayEnabled;
    delete legacy.autoRejectAfterMinutes;
    delete legacy.appearance.tracker.success;
    legacy.appearance.tracker.copy.pending.title = 'Please wait';
    f.store.sqlite
      .prepare("UPDATE settings SET value=? WHERE key='venue'")
      .run(JSON.stringify(legacy));
    expect(f.store.settings).toMatchObject({
      pickupDisplayEnabled: true,
      autoRejectAfterMinutes: 0,
      appearance: {
        tracker: {
          success: { enabled: true, variant: 'coffee' },
          copy: { pending: { title: 'Please wait' } },
        },
      },
    });
  });
});

it('retires alcohol-free only from the live menu, preserves order snapshots and accepts the distinct alcohol tag', async () => {
  const f = await fixture();
  const result = (
    await f.request('POST', '/orders', f.input, f.guest, { 'idempotency-key': randomUUID() })
  ).json();
  const historical = f.store.order(result.order.id)!;
  historical.items[0]!.tags = ['alcohol-free'];
  f.store.saveOrder(historical);
  const { id, version, orderable, ...input } = f.product;
  const legacy = {
    ...input,
    description: 'alcohol-free',
    tags: ['vegan', 'alcohol-free', 'organic'],
    groups: [
      {
        id: 'extras',
        name: 'Extras',
        min: 0,
        max: 1,
        options: [
          { id: 'one', name: 'One', price: 0, tags: ['alcohol-free', 'gluten-free'] },
          { id: 'two', name: 'Two', price: 0, tags: ['organic'] },
        ],
      },
    ],
  };
  f.store.sqlite.prepare('UPDATE products SET data=? WHERE id=?').run(JSON.stringify(legacy), id);
  f.store.sqlite.prepare('DELETE FROM migrations WHERE name=?').run('0010_retire_alcohol_free.sql');
  await f.store.migrate();
  const migrated = f.store.products().find((p) => p.id === id)!;
  expect(migrated.tags).toEqual(['vegan', 'organic']);
  expect(migrated.groups[0]!.options[0]!.tags).toEqual(['gluten-free']);
  expect(migrated.groups[0]!.options[1]!.tags).toEqual(['organic']);
  expect(migrated.description).toBe('alcohol-free');
  expect(migrated.version).toBe(version + 1);
  await f.store.migrate();
  expect(f.store.products().find((p) => p.id === id)!.version).toBe(version + 1);
  expect(
    (
      await f.request('GET', '/tracking', undefined, undefined, {
        'x-order-token': result.trackingToken,
      })
    ).json().items[0].tags,
  ).toEqual(['alcohol-free']);
  expect(
    (await f.request('PUT', `/admin/products/${id}`, { ...input, tags: ['alcohol-free'] }, f.owner))
      .statusCode,
  ).toBe(400);
  const updated = await f.request(
    'PUT',
    `/admin/products/${id}`,
    { ...input, tags: ['contains-alcohol'] },
    f.owner,
  );
  expect(updated.statusCode, updated.body).toBe(200);
  expect(updated.json().tags).toEqual(['contains-alcohol']);
});
