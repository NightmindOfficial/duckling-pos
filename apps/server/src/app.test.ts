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

const cleanup: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const fn of cleanup.splice(0).reverse()) await fn();
});
async function fixture() {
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
  const catalog = (await request('GET', '/catalog', undefined, owner)).json();
  const product = catalog.products.find((p: any) => p.name === 'Espresso');
  const input = {
    items: [
      {
        productId: product.id,
        version: product.version,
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
    expect(Object.keys(display).sort()).toEqual(['createdAt', 'id', 'number', 'status']);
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
      ).toBe(401);
    expect((await f.request('POST', '/login/pin', { pin: '000000' })).statusCode).toBe(429);
  });
  it('evaluates timezone-aware schedules, midnight boundaries and manual override', () => {
    const settings = {
      ...defaultSettings,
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
    ).toBe(409);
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

it('snapshots duration, allows tracking-only and staff editing in the queue, and locks all transitions', async () => {
  const f = await fixture();
  f.store.settings = { ...f.store.settings, detailedPreparation: true, acceptanceMode: 'always' };
  const { id, version, ...product } = f.product;
  const updated = await f.request(
    'PUT',
    `/admin/products/${id}`,
    { ...product, preparationSeconds: 45 },
    f.owner,
  );
  expect(updated.statusCode, updated.body).toBe(200);
  const input = { ...f.input, items: [{ ...f.input.items[0], version: updated.json().version }] };
  const created = (
    await f.request('POST', '/orders', input, f.guest, { 'idempotency-key': randomUUID() })
  ).json();
  expect(created.order).toMatchObject({ status: 'accepted', preparationSeconds: 90 });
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
  expect(edited.json().preparationSeconds).toBe(135);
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
  ).toBe(409);
  await f.request('PUT', `/admin/products/${id}`, { ...product, preparationSeconds: 120 }, f.owner);
  expect(f.store.order(created.order.id)!.preparationSeconds).toBe(135);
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
