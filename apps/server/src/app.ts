import { rejectExpiredOrders } from './acceptance-expiry.js';
import { isPageRequest, isPageRoute, pagePathname, pageRoutes } from '@duckling/contracts/routes';
import { UpdateChecker, type UpdateOptions } from './update-checker.js';
import Fastify, { type FastifyRequest, type FastifyReply } from 'fastify';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import swagger from '@fastify/swagger';
import websocket from '@fastify/websocket';
import { Type } from '@sinclair/typebox';
import { Value } from '@sinclair/typebox/value';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, createReadStream } from 'node:fs';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import type { WebSocket } from 'ws';
import {
  VERSION,
  UpdateStatusSchema,
  PinSchema,
  EditLeaseSchema,
  EditOrderSchema,
  CheckoutSchema,
  ProductInputSchema,
  SettingsSchema,
  CredentialsSchema,
  SetupSchema,
  TransitionSchema,
  UserInputSchema,
  CatalogSchema,
  OrderSchema,
  DisplayOrderSchema,
  SessionSchema,
  BootstrapSchema,
  DashboardSchema,
  AvailabilitySchema,
  validAvailability,
  normalizeProductQuantityLimits,
  productOrderable,
  type Category,
  type ProductInput,
  type Settings,
  type Checkout,
  type OrderStatus,
  type Role,
} from '@duckling/contracts';
import { Store } from './db.js';
import { orderHistory } from './history.js';
import { StatusSchema, type HistoryQuery } from '@duckling/contracts';
import {
  admin,
  authenticated,
  createSession,
  digest,
  passwordHash,
  normalizedUsername,
  invitationToken,
  pinLookup,
  passwordMatches,
  sameSecret,
  secret,
  sessionFor,
  staff,
} from './auth.js';
import { DomainError, requireThat } from './errors.js';
import { activeOrders, changeStatus, createOrder, trackedOrder, trackingToken } from './orders.js';
import { backup } from './backup.js';
import { InvitationInputSchema } from '@duckling/contracts';
import { acquireDataLock } from './lock.js';
import { acceptance, scheduleOverlaps } from './acceptance.js';
import { beginEdit, finishEdit, decideAddition, canAddToOrder } from './editing.js';
import { sanitizeLogo, cropSvgLogo } from './media.js';
import { registerAccountRoutes } from './account.js';
import { dashboard } from './dashboard.js';
import { cropProductImage, CropSchema, type ImageCrop } from './product-image.js';
import { registerCatalogDeletion } from './catalog-deletion.js';
import { withSitePreview } from './site-preview.js';
import { registerPromotions, promotionOffers } from './promotions.js';

export interface AppOptions {
  dataDir: string;
  origin?: string;
  secureCookie?: boolean;
  setupCode?: string;
  logger?: boolean;
  serveAssets?: boolean;
  sourceUrl?: string;
  root?: string;
  scheduledBackups?: boolean;
  rateLimitMax?: number;
  trustProxy?: number | false;
  updates?: UpdateOptions;
}
const prefix = '/api/v1';
const param = (r: FastifyRequest, name = 'id') => (r.params as Record<string, string>)[name];
const header = (r: FastifyRequest, name: string) =>
  typeof r.headers[name] === 'string' ? (r.headers[name] as string) : '';
const codeSchema = Type.Object(
  { code: Type.String({ minLength: 16, maxLength: 100 }) },
  { additionalProperties: false },
);

export async function createApp(options: AppOptions) {
  const releaseLock = await acquireDataLock(options.dataDir);
  let failedStore: Store | undefined;
  try {
    const store = new Store(options.dataDir);
    failedStore = store;
    await store.migrate();
    const updates = new UpdateChecker(store, options.updates);
    await mkdir(path.join(store.dir, 'media'), { recursive: true });
    const proxyHops = options.trustProxy || 0;
    const app = Fastify({
      logger: options.logger
        ? {
            redact: [
              'req.headers.cookie',
              'req.headers.authorization',
              'req.headers.x-order-token',
              'req.headers.idempotency-key',
            ],
            serializers: { req: (r) => ({ method: r.method, url: r.url?.split('?')[0] }) },
          }
        : false,
      bodyLimit: 128 * 1024,
      trustProxy: proxyHops > 0 ? (_address: string, hop: number) => hop < proxyHops : false,
    });
    const origin = new URL(options.origin ?? 'http://localhost:5173').origin;
    const secureCookie = options.secureCookie ?? false;
    // Serialize PIN checks per IP so concurrent guesses cannot lose failed attempts.
    const pinLogins = new Map<string, Promise<void>>();
    app.decorate('store', store);
    app.decorateRequest('principal', null);
    app.addHook('onRoute', (route) => {
      const url = route.url,
        method = route.method;
      let response: Record<number, unknown> | undefined;
      if (url === `${prefix}/catalog`) response = { 200: CatalogSchema };
      if (url === `${prefix}/orders` && method === 'GET')
        response = { 200: Type.Array(OrderSchema) };
      if (url === `${prefix}/orders` && method === 'POST')
        response = { 201: Type.Object({ order: OrderSchema, trackingToken: Type.String() }) };
      if (
        [
          `${prefix}/orders/:id`,
          `${prefix}/orders/:id/status`,
          `${prefix}/orders/:id/additions/:additionId`,
          `${prefix}/tracking`,
          `${prefix}/tracking/cancel`,
        ].includes(url)
      )
        response = { 200: OrderSchema };
      if (url === `${prefix}/tracking/edit`)
        response = {
          200:
            method === 'POST'
              ? Type.Object({
                  order: OrderSchema,
                  lease: Type.String(),
                  mode: Type.Union([Type.Literal('edit'), Type.Literal('add')]),
                })
              : OrderSchema,
        };
      if (url === `${prefix}/tracking/catalog`) response = { 200: CatalogSchema };
      if (url === `${prefix}/display`) response = { 200: Type.Array(DisplayOrderSchema) };
      if (
        [
          `${prefix}/session`,
          `${prefix}/login`,
          `${prefix}/login/pin`,
          `${prefix}/setup`,
          `${prefix}/invitations/redeem`,
          `${prefix}/displays/redeem`,
        ].includes(url)
      )
        response = { 200: SessionSchema };
      if (response) route.schema = { ...route.schema, response };
    });
    await app.register(cookie);
    app.addHook('onRequest', async (req) => {
      req.principal = sessionFor(store, req.cookies.duckling_session);
      if (req.principal?.kind === 'guest' && !['GET', 'HEAD', 'OPTIONS'].includes(req.method))
        store.sqlite
          .prepare('UPDATE sessions SET last_active_at=? WHERE token_hash=?')
          .run(new Date().toISOString(), req.principal.sessionHash);
    });
    await app.register(rateLimit, {
      max: options.rateLimitMax ?? 180,
      timeWindow: '1 minute',
      keyGenerator: (req) => req.principal?.sessionHash ?? req.ip,
    });
    await app.register(multipart, { limits: { fileSize: 2 * 1024 * 1024, files: 1, fields: 0 } });
    await app.register(swagger, {
      openapi: {
        info: { title: 'Duckling POS API', version: VERSION },
        servers: [{ url: origin }],
      },
    });
    await app.register(websocket);
    const sockets = new Map<
      WebSocket,
      { kind: string; trackingId?: string; publicGuest?: boolean }
    >();
    let revision = 0;
    const notify = (resource: 'orders' | 'catalog' | 'settings', orderId?: string) => {
      revision++;
      for (const [ws, access] of sockets) {
        if (access.trackingId && (resource !== 'orders' || access.trackingId !== orderId)) continue;
        if (!access.trackingId && access.kind === 'guest' && resource === 'orders') continue;
        if (ws.readyState === 1)
          ws.send(
            JSON.stringify({ type: 'changed', resource, revision, at: new Date().toISOString() }),
          );
      }
    };
    app.addHook('onRequest', async (req, reply) => {
      reply
        .header('X-Content-Type-Options', 'nosniff')
        .header('Referrer-Policy', 'no-referrer')
        .header('X-Frame-Options', 'DENY');
      reply.header(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self' ws: wss:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
      );
      if (req.url.startsWith('/api')) reply.header('Cache-Control', 'no-store');
      if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
        requireThat(
          header(req, 'x-duckling-request') === '1',
          403,
          'CSRF_REJECTED',
          'Missing request protection.',
        );
        requireThat(
          !req.headers.origin || req.headers.origin === origin,
          403,
          'ORIGIN_REJECTED',
          'This origin is not permitted.',
        );
        requireThat(
          req.headers['sec-fetch-site'] !== 'cross-site',
          403,
          'ORIGIN_REJECTED',
          'Cross-site requests are not permitted.',
        );
      }
    });
    app.setErrorHandler((error, req, reply) => {
      if (error instanceof DomainError)
        return reply.code(error.status).send({
          error: error.message,
          code: error.code,
          ...(error.details ? { details: error.details } : {}),
        });
      const failure = error as { validation?: unknown; statusCode?: number; message?: string };
      if (failure.validation)
        return reply
          .code(400)
          .send({ error: 'Please check the submitted fields.', code: 'INVALID_INPUT' });
      if (failure.statusCode && failure.statusCode < 500)
        return reply
          .code(failure.statusCode)
          .send({ error: failure.message, code: 'REQUEST_FAILED' });
      req.log.error(error);
      return reply
        .code(500)
        .send({ error: 'Something went wrong. Please try again.', code: 'INTERNAL_ERROR' });
    });
    let setupCode = options.setupCode ?? '';
    if (!store.sqlite.prepare('SELECT id FROM users LIMIT 1').get()) {
      const file = path.join(store.dir, '.setup-code');
      setupCode ||= existsSync(file) ? readFileSync(file, 'utf8').trim() : secret();
      if (!options.setupCode) {
        await writeFile(file, setupCode, { mode: 0o600 });
        console.info(`Duckling first-run setup code: ${setupCode}`);
      }
    }
    for (const url of ['/health', `${prefix}/health`])
      app.get(
        url,
        {
          config: { rateLimit: false },
          schema: {
            response: {
              200: Type.Object({ ok: Type.Boolean() }, { additionalProperties: false }),
            },
          },
        },
        async () => ({ ok: store.sqlite.prepare('SELECT 1').get() !== undefined }),
      );
    const ordering = (invited = false, operations = false) => ({
      ...acceptance(store.settings, new Date(), invited),
      ...(operations
        ? {
            isOpen:
              (store.settings.publicAccessEnabled === true && acceptance(store.settings).isOpen) ||
              acceptance(store.settings, new Date(), true).isOpen,
          }
        : {}),
      activeOrderCount: store.activeOrderCount(),
    });
    const info = (operations = false) => ({
      version: VERSION,
      setupRequired: !store.sqlite.prepare('SELECT id FROM users LIMIT 1').get(),
      sourceUrl: options.sourceUrl ?? '/source.zip',
      settings: store.settings,
      ordering: ordering(false, operations),
    });
    app.get(`${prefix}/info`, async (req) =>
      info(req.principal?.kind === 'staff' || req.principal?.kind === 'display'),
    );
    app.post(
      `${prefix}/categories/:id/availability`,
      {
        schema: {
          body: Type.Object(
            { available: Type.Boolean(), expected: Type.Boolean() },
            { additionalProperties: false },
          ),
        },
      },
      async (req) => {
        const actor = staff(req, ['admin', 'barista']),
          id = param(req),
          body = req.body as { available: boolean; expected: boolean };
        store.sqlite.transaction(() => {
          const result = store.sqlite
            .prepare('UPDATE categories SET available=? WHERE id=? AND available=?')
            .run(body.available ? 1 : 0, id, body.expected ? 1 : 0);
          requireThat(
            result.changes,
            409,
            'CATALOG_CHANGED',
            'The menu has changed. Please review your cart.',
          );
          store.sqlite
            .prepare(
              "UPDATE products SET version=version+1 WHERE json_extract(data,'$.categoryId')=?",
            )
            .run(id);
          store.audit(actor.username!, 'category.availability', id);
        })();
        notify('catalog');
        return { ok: true };
      },
    );
    registerPromotions(app, store, prefix, () => notify('settings'));
    const catalog = (p: NonNullable<FastifyRequest['principal']>) => {
      const settings = store.settings;
      const categories = store.categories();
      const now = new Date();
      return {
        products: store
          .products()
          .filter((item) => p.role === 'admin' || !item.archived)
          .map((item) => ({
            ...item,
            orderable: productOrderable(item, categories, settings.timezone, now),
            categoryUnavailable:
              categories.find((c) => c.id === item.categoryId)?.available === false,
          }))
          .map((item) =>
            settings.pricesEnabled || p.role === 'admin'
              ? item
              : {
                  ...item,
                  price: 0,
                  groups: item.groups.map((group) => ({
                    ...group,
                    options: group.options.map((option) => ({ ...option, price: 0 })),
                  })),
                },
          ),
        categories,
        ...(promotionOffers(store, p).length ? { promotions: promotionOffers(store, p) } : {}),
        settings:
          p.invitationId && settings.invitationAcceptance
            ? { ...settings, ...settings.invitationAcceptance }
            : settings,
        ordering: ordering(!!p.invitationId, p.kind === 'staff'),
      };
    };
    const pickup = () =>
      activeOrders(store)
        .filter((o) => ['accepted', 'preparing', 'ready'].includes(o.status))
        .map(({ id, number, pickupCode, status, createdAt }) => ({
          id,
          number,
          pickupCode,
          status,
          createdAt,
        }));
    app.get(
      `${prefix}/bootstrap`,
      { schema: { response: { 200: BootstrapSchema } } },
      async (req) => {
        const p = req.principal;
        if (!p) {
          const revoked =
            req.cookies.duckling_session &&
            store.sqlite
              .prepare(
                'SELECT i.id FROM sessions s JOIN invitations i ON i.id=s.invitation_id WHERE s.token_hash=? AND i.revoked=1',
              )
              .get(digest(req.cookies.duckling_session));
          return {
            revision,
            info: info(),
            accessError: revoked
              ? {
                  status: 403,
                  code: 'INVALID_INVITATION',
                  message: 'This invitation is invalid or has been revoked.',
                }
              : {
                  status: 401,
                  code: 'SIGN_IN_REQUIRED',
                  message: 'Please sign in or open an invitation.',
                },
          };
        }
        const session = {
          kind: p.kind,
          darkMode: p.darkMode,
          role: p.role,
          username: p.username,
          displayName: p.displayName,
        };
        if (p.kind === 'staff' && (req.query as { guest?: string }).guest === 'true')
          return {
            revision,
            info: info(),
            session,
            catalog: catalog({ ...p, kind: 'guest', role: undefined }),
          };
        if (p.kind === 'display') return { revision, info: info(true), session, display: pickup() };
        const menu = catalog(p);
        if (p.kind === 'guest') return { revision, info: info(), session, catalog: menu };
        staff(req);
        const orders =
          (req.query as { operations?: string }).operations === 'true'
            ? store.recentOrders()
            : activeOrders(store);
        return {
          revision,
          info: info(true),
          session,
          catalog: menu,
          orders: orders.filter((o) => p.role !== 'kitchen' || o.status !== 'pending'),
          display: store.settings.pickupDisplayEnabled ? pickup() : [],
        };
      },
    );
    app.get(`${prefix}/openapi.json`, async (req) => {
      admin(req);
      return app.swagger();
    });
    app.post(
      `${prefix}/setup`,
      { schema: { body: SetupSchema }, config: { rateLimit: { max: 5, timeWindow: '1 minute' } } },
      async (req, reply) => {
        const body = req.body as { code: string; username: string; password: string };
        requireThat(
          !store.sqlite.prepare('SELECT id FROM users LIMIT 1').get(),
          409,
          'ALREADY_CONFIGURED',
          'This installation has already been configured.',
        );
        requireThat(
          setupCode && sameSecret(body.code, setupCode),
          403,
          'INVALID_CODE',
          'The setup code is invalid.',
        );
        const identity = normalizedUsername(body.username);
        const password = await passwordHash(body.password);
        store.sqlite.transaction(() => {
          requireThat(
            !store.sqlite.prepare('SELECT id FROM users LIMIT 1').get(),
            409,
            'ALREADY_CONFIGURED',
            'Already configured.',
          );
          const id = randomUUID();
          store.sqlite
            .prepare(
              'INSERT INTO users (id,username,password_hash,role,username_key) VALUES (?,?,?,?,?)',
            )
            .run(id, identity.username, password, 'admin', identity.key);
          createSession(store, reply, secureCookie, 'staff', id);
        })();
        setupCode = '';
        await unlink(path.join(store.dir, '.setup-code')).catch(() => {});
        return { kind: 'staff', role: 'admin', username: identity.username };
      },
    );
    app.post(
      `${prefix}/login`,
      {
        schema: { body: CredentialsSchema },
        config: {
          rateLimit: {
            max: 10,
            timeWindow: '1 minute',
            keyGenerator: (req: FastifyRequest) => req.ip,
          },
        },
      },
      async (req, reply) => {
        const body = req.body as { username: string; password: string };
        const identity = normalizedUsername(body.username);
        const user = store.sqlite
          .prepare('SELECT * FROM users WHERE username_key=?')
          .get(identity.key) as any;
        requireThat(
          user && (await passwordMatches(body.password, user.password_hash)),
          401,
          'INVALID_LOGIN',
          'Username or password is incorrect.',
        );
        if (req.cookies.duckling_session)
          store.sqlite
            .prepare('DELETE FROM sessions WHERE token_hash=?')
            .run(digest(req.cookies.duckling_session));
        createSession(store, reply, secureCookie, 'staff', user.id);
        return { kind: 'staff', role: user.role, username: user.username };
      },
    );
    app.post(
      `${prefix}/login/pin`,
      {
        schema: { body: PinSchema },
        config: {
          rateLimit: {
            max: 30,
            timeWindow: '1 minute',
            keyGenerator: (req: FastifyRequest) => req.ip,
          },
        },
      },
      async (req, reply) => {
        const previous = pinLogins.get(req.ip) ?? Promise.resolve();
        let release!: () => void;
        const queued = new Promise<void>((resolve) => {
          release = resolve;
        });
        pinLogins.set(req.ip, queued);
        await previous;
        try {
          const attempts = store.sqlite
            .prepare('SELECT * FROM login_attempts WHERE address=?')
            .get(req.ip) as { failures: number; blocked_until: number } | undefined;
          const locked = () => {
            reply.header(
              'Retry-After',
              String(Math.max(1, Math.ceil((attempts!.blocked_until - Date.now()) / 1000))),
            );
            throw new DomainError(
              429,
              'PIN_LOCKED',
              'PIN sign-in is blocked for this IP for 24 hours. Use your password instead.',
            );
          };
          if (attempts && attempts.blocked_until > Date.now()) locked();
          const pin = (req.body as { pin: string }).pin;
          const user = store.sqlite
            .prepare('SELECT * FROM users WHERE pin_lookup=?')
            .get(pinLookup(store, pin)) as any;
          if (!user || !(await passwordMatches(pin, user.pin_hash))) {
            const failures = (attempts?.blocked_until ? 0 : (attempts?.failures ?? 0)) + 1;
            store.sqlite
              .prepare(
                'INSERT INTO login_attempts VALUES (?,?,?) ON CONFLICT(address) DO UPDATE SET failures=excluded.failures,blocked_until=excluded.blocked_until',
              )
              .run(req.ip, failures, failures >= 5 ? Date.now() + 86400000 : 0);
            if (failures >= 5) {
              reply.header('Retry-After', '86400');
              throw new DomainError(
                429,
                'PIN_LOCKED',
                'PIN sign-in is blocked for this IP for 24 hours. Use your password instead.',
              );
            }
            throw new DomainError(401, 'INVALID_PIN', 'The PIN is incorrect.');
          }
          store.sqlite.prepare('DELETE FROM login_attempts WHERE address=?').run(req.ip);
          if (req.cookies.duckling_session)
            store.sqlite
              .prepare('DELETE FROM sessions WHERE token_hash=?')
              .run(digest(req.cookies.duckling_session));
          createSession(store, reply, secureCookie, 'staff', user.id);
          store.audit(user.username, 'user.pin_login', user.id);
          return { kind: 'staff', role: user.role, username: user.username };
        } finally {
          release();
          if (pinLogins.get(req.ip) === queued) pinLogins.delete(req.ip);
        }
      },
    );
    app.post(`${prefix}/logout`, async (req, reply) => {
      if (req.cookies.duckling_session)
        store.sqlite
          .prepare('DELETE FROM sessions WHERE token_hash=?')
          .run(digest(req.cookies.duckling_session));
      reply.clearCookie('duckling_session', { path: '/' });
      return { ok: true };
    });
    app.get(`${prefix}/session`, async (req) => {
      if (!req.principal && req.cookies.duckling_session) {
        const revoked = store.sqlite
          .prepare(
            'SELECT i.id FROM sessions s JOIN invitations i ON i.id=s.invitation_id WHERE s.token_hash=? AND i.revoked=1',
          )
          .get(digest(req.cookies.duckling_session));
        requireThat(
          !revoked,
          403,
          'INVALID_INVITATION',
          'This invitation is invalid or has been revoked.',
        );
      }
      const p = authenticated(req);
      return {
        kind: p.kind,
        role: p.role,
        username: p.username,
        displayName: p.displayName,
        darkMode: p.darkMode,
      };
    });
    app.post(`${prefix}/session/public`, async (req, reply) => {
      requireThat(
        store.settings.publicAccessEnabled,
        403,
        'PUBLIC_ACCESS_DISABLED',
        'Please open an invitation to access the menu.',
      );
      // Never replace a staff, display or personalized invitation session.
      if (!req.principal) createSession(store, reply, secureCookie, 'guest');
      return { ok: true };
    });
    app.post(`${prefix}/session/activity`, async (req) => {
      authenticated(req);
      return { ok: true };
    });
    app.post(`${prefix}/session/guest/expire`, async (req) => {
      if (req.principal?.kind === 'guest')
        store.sqlite
          .prepare('DELETE FROM sessions WHERE token_hash=?')
          .run(req.principal.sessionHash);
      // A delayed expiry response must never erase a freshly redeemed session cookie.
      return { ok: true };
    });
    app.post(
      `${prefix}/invitations/redeem`,
      { schema: { body: codeSchema }, config: { rateLimit: { max: 15, timeWindow: '1 minute' } } },
      async (req, reply) => {
        const row = store.sqlite
          .prepare('SELECT id FROM invitations WHERE token_hash=? AND revoked=0')
          .get(digest((req.body as { code: string }).code)) as { id: string } | undefined;
        requireThat(
          row,
          403,
          'INVALID_INVITATION',
          'This invitation is invalid or has been revoked.',
        );
        createSession(store, reply, secureCookie, 'guest', null, row.id);
        return {
          kind: 'guest',
          displayName: (
            store.sqlite.prepare('SELECT display_name FROM invitations WHERE id=?').get(row.id) as {
              display_name: string;
            }
          ).display_name,
        };
      },
    );
    app.get(`${prefix}/catalog`, async (req) => {
      const p = authenticated(req);
      requireThat(p.kind !== 'display', 403, 'FORBIDDEN', 'Display access only.');
      return catalog(p);
    });
    app.post(
      `${prefix}/orders`,
      {
        schema: { body: CheckoutSchema },
        config: {
          rateLimit: {
            max: 20,
            timeWindow: '1 minute',
            keyGenerator: (r: FastifyRequest) => r.principal?.sessionHash ?? r.ip,
          },
        },
      },
      async (req, reply) => {
        const result = createOrder(
          store,
          req.body as Checkout,
          header(req, 'idempotency-key'),
          authenticated(req),
        );
        notify('orders', result.order.id);
        return reply.code(201).send(result);
      },
    );
    app.get(`${prefix}/orders`, async (req) => {
      const p = staff(req);
      const history = (req.query as { history?: string }).history === 'true';
      requireThat(
        !history || p.role !== 'kitchen',
        403,
        'FORBIDDEN',
        'History is not available for this role.',
      );
      const recent = (req.query as { recent?: string }).recent === 'true';
      return (
        history ? store.orders(500).reverse() : recent ? store.recentOrders() : activeOrders(store)
      ).filter((o) => p.role !== 'kitchen' || o.status !== 'pending');
    });
    app.get(`${prefix}/orders/:id`, async (req) => {
      staff(req);
      const order = store.order(param(req));
      requireThat(order, 404, 'ORDER_NOT_FOUND', 'Order not found.');
      return order;
    });
    app.get(`${prefix}/orders/:id/tracking`, async (req) => {
      staff(req);
      requireThat(store.order(param(req)), 404, 'ORDER_NOT_FOUND', 'Order not found.');
      return { token: trackingToken(store, param(req)) };
    });
    app.get(
      `${prefix}/admin/order-history`,
      {
        schema: {
          querystring: Type.Object(
            {
              before: Type.Optional(Type.Integer({ minimum: 1 })),
              limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, default: 30 })),
              page: Type.Optional(Type.Integer({ minimum: 1, maximum: 1000000 })),
              through: Type.Optional(
                Type.Integer({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER }),
              ),
              q: Type.Optional(Type.String({ maxLength: 200 })),
              status: Type.Optional(StatusSchema),
              source: Type.Optional(Type.Union([Type.Literal('guest'), Type.Literal('pos')])),
              serviceMode: Type.Optional(
                Type.Union([Type.Literal('dine-in'), Type.Literal('takeaway')]),
              ),
              from: Type.Optional(Type.String({ format: 'date' })),
              to: Type.Optional(Type.String({ format: 'date' })),
            },
            { additionalProperties: false },
          ),
        },
      },
      async (req) => {
        admin(req);
        if ((req.query as Partial<HistoryQuery>).page !== undefined)
          return orderHistory(store, req.query as HistoryQuery);
        const { before, limit = 30 } = req.query as { before?: number; limit?: number };
        const rows = store.historyPage(before, limit + 1);
        return {
          items: rows.slice(0, limit),
          nextCursor: rows.length > limit ? rows[limit - 1]!.number : null,
        };
      },
    );
    app.post(`${prefix}/orders/:id/status`, { schema: { body: TransitionSchema } }, async (req) => {
      const p = staff(req),
        body = req.body as {
          status: OrderStatus;
          version: number;
          reason?: string;
          reasonCode?: string;
        };
      const order = store.order(param(req));
      requireThat(order, 404, 'ORDER_NOT_FOUND', 'Order not found.');
      if (p.role === 'kitchen')
        requireThat(
          ['accepted', 'preparing', 'ready'].includes(order.status) &&
            ['preparing', 'ready', 'completed', 'cancelled'].includes(body.status),
          403,
          'FORBIDDEN',
          'The kitchen cannot accept or reject orders.',
        );
      const updated = changeStatus(
        store,
        param(req),
        body.version,
        body.status,
        p.username!,
        body.reason,
        body.reasonCode,
      );
      notify('orders', updated.id);
      return updated;
    });
    app.post(
      `${prefix}/orders/:id/additions/:additionId`,
      {
        schema: {
          body: Type.Object(
            {
              version: Type.Integer({ minimum: 1 }),
              decision: Type.Union([Type.Literal('accepted'), Type.Literal('rejected')]),
            },
            { additionalProperties: false },
          ),
        },
      },
      async (req) => {
        const p = staff(req, ['admin', 'barista']);
        const { version, decision } = req.body as {
          version: number;
          decision: 'accepted' | 'rejected';
        };
        const result = decideAddition(
          store,
          param(req),
          (req.params as { additionId: string }).additionId,
          version,
          decision,
          p.username!,
        );
        notify('orders', result.id);
        return result;
      },
    );
    const publicOrder = (order: import('@duckling/contracts').Order) => ({
      ...order,
      history: order.history.map((h) => ({ ...h, actor: h.actor === 'guest' ? 'guest' : 'staff' })),
    });
    app.get(`${prefix}/tracking`, async (req) => {
      const order = trackedOrder(store, header(req, 'x-order-token'));
      return publicOrder(order);
    });
    app.post(
      `${prefix}/tracking/cancel`,
      {
        schema: {
          body: Type.Object(
            { version: Type.Integer({ minimum: 1 }) },
            { additionalProperties: false },
          ),
        },
      },
      async (req) => {
        const order = trackedOrder(store, header(req, 'x-order-token'));
        requireThat(
          order.status === 'pending',
          409,
          'CANNOT_CANCEL',
          'Please ask the barista to cancel this order.',
        );
        const updated = changeStatus(
          store,
          order.id,
          (req.body as { version: number }).version,
          'cancelled',
          'guest',
        );
        notify('orders', updated.id);
        return updated;
      },
    );
    app.get(`${prefix}/tracking/catalog`, async (req) => {
      const order = trackedOrder(store, header(req, 'x-order-token'));
      // Additions retain the original order's pricing mode; queued edits use the current menu.
      const settings = canAddToOrder(store, order)
        ? { ...store.settings, pricesEnabled: order.pricesEnabled }
        : store.settings;
      return {
        settings,
        categories: store.categories(),
        products: store
          .products()
          .filter((p) => !p.archived || order.items.some((item) => item.productId === p.id))
          .map((p) =>
            settings.pricesEnabled
              ? p
              : {
                  ...p,
                  price: 0,
                  groups: p.groups.map((g) => ({
                    ...g,
                    options: g.options.map((o) => ({ ...o, price: 0 })),
                  })),
                },
          ),
      };
    });
    app.post(`${prefix}/tracking/edit`, { schema: { body: EditLeaseSchema } }, async (req) => {
      const order = trackedOrder(store, header(req, 'x-order-token'));
      const { version, lease } = req.body as { version: number; lease?: string };
      const result = beginEdit(store, order.id, version, lease);
      notify('orders', order.id);
      return { ...result, order: publicOrder(result.order) };
    });
    app.put(`${prefix}/tracking/edit`, { schema: { body: EditOrderSchema } }, async (req) => {
      const order = trackedOrder(store, header(req, 'x-order-token'));
      const body = req.body as Checkout & { version: number; lease: string };
      const result = finishEdit(store, order.id, body.lease, body);
      notify('orders', order.id);
      return publicOrder(result);
    });
    app.delete(
      `${prefix}/tracking/edit`,
      {
        schema: {
          body: Type.Object(
            { lease: Type.String({ minLength: 32, maxLength: 100 }) },
            { additionalProperties: false },
          ),
        },
      },
      async (req) => {
        const order = trackedOrder(store, header(req, 'x-order-token'));
        const result = finishEdit(store, order.id, (req.body as { lease: string }).lease);
        notify('orders', order.id);
        return publicOrder(result);
      },
    );
    app.post(
      `${prefix}/products/:id/availability`,
      {
        schema: {
          body: Type.Object(
            { available: Type.Boolean(), version: Type.Integer() },
            { additionalProperties: false },
          ),
        },
      },
      async (req) => {
        const p = staff(req, ['admin', 'barista']),
          body = req.body as { available: boolean; version: number };
        const product = store.products().find((item) => item.id === param(req));
        requireThat(product, 404, 'PRODUCT_NOT_FOUND', 'Product not found.');
        requireThat(
          product.version === body.version,
          409,
          'CATALOG_CHANGED',
          'The menu changed. Please try again.',
        );
        const { id, version, ...data } = product;
        data.available = body.available;
        store.sqlite
          .prepare('UPDATE products SET data=?,version=version+1 WHERE id=?')
          .run(JSON.stringify(data), id);
        store.audit(p.username!, 'product.availability', id);
        notify('catalog');
        return { ...data, id, version: version + 1 };
      },
    );
    app.post(
      `${prefix}/products/:id/options/:optionId/availability`,
      {
        schema: {
          body: Type.Object(
            { available: Type.Boolean(), version: Type.Integer() },
            { additionalProperties: false },
          ),
        },
      },
      async (req) => {
        const p = staff(req, ['admin', 'barista']),
          body = req.body as { available: boolean; version: number };
        const product = store.products().find((item) => item.id === param(req));
        requireThat(product, 404, 'PRODUCT_NOT_FOUND', 'Product not found.');
        requireThat(
          product.version === body.version,
          409,
          'CATALOG_CHANGED',
          'The menu changed. Please try again.',
        );
        const option = product.groups
          .flatMap((group) => group.options)
          .find((item) => item.id === (req.params as { optionId: string }).optionId);
        requireThat(option, 404, 'INVALID_OPTION', 'An option is invalid.');
        option.available = body.available;
        const { id, version, ...data } = product;
        store.sqlite
          .prepare('UPDATE products SET data=?,version=version+1 WHERE id=?')
          .run(JSON.stringify(data), id);
        store.audit(p.username!, 'option.availability', option.id);
        notify('catalog');
        return { ...data, id, version: version + 1 };
      },
    );
    app.get(`${prefix}/display`, async (req) => {
      requireThat(
        store.settings.pickupDisplayEnabled,
        403,
        'FEATURE_DISABLED',
        'Pickup display is disabled.',
      );
      const p = authenticated(req);
      requireThat(
        p.kind === 'display' || p.kind === 'staff',
        403,
        'FORBIDDEN',
        'Display access required.',
      );
      return pickup();
    });
    app.get(`${prefix}/events`, { websocket: true }, (socket, req) => {
      if (req.headers.origin && req.headers.origin !== origin) {
        socket.close(1008, 'Origin rejected');
        return;
      }
      const token = req.cookies.duckling_session;
      // Guests track through an independent capability, never by subscribing to staff data.
      const track = (req.query as { tracking?: string }).tracking;
      let trackingId: string | undefined;
      if (!req.principal && !track) {
        socket.close(1008, 'Authentication required');
        return;
      }
      if (track) {
        try {
          trackingId = trackedOrder(store, track).id;
        } catch {
          socket.close(1008, 'Invalid tracking link');
          return;
        }
      }
      if (sockets.size >= 200) {
        socket.close(1013, 'Connection limit reached');
        return;
      }
      sockets.set(socket, {
        kind: req.principal?.kind ?? 'tracking',
        trackingId,
        publicGuest: req.principal?.kind === 'guest' && !req.principal.invitationId,
      });
      socket.send(JSON.stringify({ type: 'connected', revision }));
      let alive = true;
      socket.on('pong', () => {
        alive = true;
      });
      const heartbeat = setInterval(() => {
        if (!alive) {
          socket.terminate();
          return;
        }
        if (!track && !sessionFor(store, token)) {
          socket.close(1008, 'Session expired');
          return;
        }
        if (socket.readyState === 1) {
          alive = false;
          socket.ping();
        }
      }, 15000);
      socket.on('close', () => {
        clearInterval(heartbeat);
        sockets.delete(socket);
      });
    });
    registerAccountRoutes(app, store, prefix);
    app.get(
      `${prefix}/admin/dashboard`,
      { schema: { response: { 200: DashboardSchema } } },
      async (req) => {
        admin(req);
        return dashboard(store);
      },
    );
    app.put(
      `${prefix}/operations/guest-ordering`,
      {
        schema: { body: Type.Object({ isOpen: Type.Boolean() }, { additionalProperties: false }) },
      },
      async (req) => {
        const p = staff(req, ['admin', 'barista']);
        const { isOpen } = req.body as { isOpen: boolean };
        store.sqlite.transaction(() => {
          store.settings = { ...store.settings, isOpen };
          store.audit(p.username!, 'guest_ordering.changed', 'venue');
        })();
        notify('settings');
        return { isOpen };
      },
    );
    app.get(
      `${prefix}/admin/updates`,
      { schema: { response: { 200: UpdateStatusSchema } } },
      async (req) => {
        admin(req);
        return updates.status;
      },
    );
    app.post(
      `${prefix}/admin/updates/check`,
      { schema: { response: { 200: UpdateStatusSchema } } },
      async (req) => {
        admin(req);
        void updates.check();
        return updates.status;
      },
    );
    app.get(`${prefix}/admin/settings`, async (req) => {
      admin(req);
      return store.settings;
    });
    app.get(`${prefix}/admin/preparation-reference`, async (req) => {
      admin(req);
      const row = store.sqlite
        .prepare(
          `SELECT round(avg(seconds)) AS seconds,count(*) AS samples FROM (
        SELECT (julianday((SELECT json_extract(h.value,'$.at') FROM json_each(o.data,'$.history') h WHERE json_extract(h.value,'$.status')='ready' ORDER BY json_extract(h.value,'$.at') LIMIT 1))-julianday(json_extract(o.data,'$.preparationStartedAt')))*86400 AS seconds
        FROM orders o WHERE json_extract(o.data,'$.status') IN ('ready','completed') AND json_extract(o.data,'$.preparationStartedAt') IS NOT NULL
      ) WHERE seconds>0`,
        )
        .get() as { seconds: number | null; samples: number };
      return row;
    });
    app.put(`${prefix}/admin/settings`, { schema: { body: SettingsSchema } }, async (req) => {
      const p = admin(req),
        settings = req.body as Settings;
      try {
        new Intl.DateTimeFormat('en', { timeZone: settings.timezone });
        new Intl.NumberFormat('en', { style: 'currency', currency: settings.currency });
      } catch {
        throw new DomainError(400, 'INVALID_SETTINGS', 'Invalid currency or timezone.');
      }
      for (const image of [settings.logo, settings.smallLogo])
        requireThat(
          !image || /^\/media\/[a-f0-9-]+\.(png|jpg|webp|svg)$/.test(image),
          400,
          'INVALID_IMAGE',
          'Upload a logo first.',
        );
      requireThat(
        settings.acceptanceSchedule.every((slot) => slot.start !== slot.end),
        400,
        'INVALID_SCHEDULE',
        'Start and end time must differ.',
      );
      requireThat(
        !scheduleOverlaps(settings.acceptanceSchedule),
        400,
        'SCHEDULE_OVERLAP',
        'Opening hours overlap. Please adjust the highlighted periods.',
      );
      settings.autoAccept = settings.acceptanceMode === 'always';
      if (settings.invitationAcceptance)
        requireThat(
          validAvailability(settings.invitationAcceptance.acceptanceSchedule),
          400,
          'SCHEDULE_OVERLAP',
          'Opening hours overlap. Please adjust the highlighted periods.',
        );
      const previous = store.settings;
      store.sqlite.transaction(() => {
        if (
          previous.currency !== settings.currency ||
          previous.pricesEnabled !== settings.pricesEnabled
        )
          store.sqlite.prepare('UPDATE products SET version=version+1').run();
        store.settings = settings;
        if (!settings.publicAccessEnabled)
          store.sqlite
            .prepare("DELETE FROM sessions WHERE kind='guest' AND invitation_id IS NULL")
            .run();
        if (!settings.pickupDisplayEnabled) {
          store.sqlite.prepare("DELETE FROM sessions WHERE kind='display'").run();
          store.sqlite.prepare("DELETE FROM settings WHERE key LIKE 'display:%'").run();
        }
        store.audit(p.username!, 'settings.updated', 'venue');
      })();
      notify('settings');
      if (!settings.publicAccessEnabled)
        for (const [socket, connection] of sockets)
          if (connection.publicGuest && !connection.trackingId)
            socket.close(1008, 'Public access disabled');
      if (!settings.pickupDisplayEnabled)
        for (const [socket, connection] of sockets)
          if (connection.kind === 'display') socket.close(1008, 'Pickup display disabled');
      return settings;
    });
    const categoryBody = Type.Object(
      {
        name: Type.String({ minLength: 1, maxLength: 80 }),
        sort: Type.Integer(),
        color: Type.String({ pattern: '^#[0-9a-fA-F]{6}$', default: '#e4ebd9' }),
        availability: Type.Optional(AvailabilitySchema),
        available: Type.Optional(Type.Boolean()),
      },
      { additionalProperties: false },
    );
    for (const method of ['POST', 'PUT'] as const) {
      app.route({
        method,
        url: `${prefix}/admin/categories${method === 'PUT' ? '/:id' : ''}`,
        schema: { body: categoryBody },
        handler: async (req) => {
          const p = admin(req),
            body = req.body as Omit<Category, 'id'>,
            id = method === 'POST' ? randomUUID() : param(req);
          if (method === 'PUT')
            requireThat(
              store.categories().some((c) => c.id === id),
              404,
              'CATEGORY_NOT_FOUND',
              'Category not found.',
            );
          requireThat(
            validAvailability(body.availability),
            400,
            'INVALID_AVAILABILITY',
            'Availability periods overlap or have identical start and end times.',
          );
          store.sqlite.transaction(() => {
            store.sqlite
              .prepare(
                'INSERT INTO categories (id,name,sort,color,availability,available) VALUES (?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,sort=excluded.sort,color=excluded.color,availability=excluded.availability,available=excluded.available',
              )
              .run(
                id,
                body.name,
                body.sort,
                body.color,
                JSON.stringify(body.availability ?? []),
                body.available === false ? 0 : 1,
              );
            store.sqlite
              .prepare(
                "UPDATE products SET version=version+1 WHERE json_extract(data,'$.categoryId')=?",
              )
              .run(id);
            store.audit(p.username!, 'category.saved', id);
          })();
          notify('catalog');
          return { id, ...body };
        },
      });
      app.route({
        method,
        url: `${prefix}/admin/products${method === 'PUT' ? '/:id' : ''}`,
        schema: { body: ProductInputSchema },
        handler: async (req) => {
          const p = admin(req),
            body = req.body as ProductInput,
            id = method === 'POST' ? randomUUID() : param(req);
          const previous = store.products().find((p) => p.id === id);
          requireThat(
            validAvailability(body.availability),
            400,
            'INVALID_AVAILABILITY',
            'Availability periods overlap or have identical start and end times.',
          );
          if (method === 'PUT')
            requireThat(previous, 404, 'PRODUCT_NOT_FOUND', 'Product not found.');
          requireThat(
            store.categories().some((c) => c.id === body.categoryId),
            400,
            'INVALID_CATEGORY',
            'Choose an existing category.',
          );
          requireThat(
            [body.image, body.imageSource].every(
              (image) => !image || /^\/media\/[a-f0-9-]+\.(png|jpg|webp)$/.test(image),
            ),
            400,
            'INVALID_IMAGE',
            'Upload a product image first.',
          );
          const optionIds = body.groups.flatMap((g) => g.options.map((o) => o.id));
          requireThat(
            new Set(optionIds).size === optionIds.length &&
              new Set(body.groups.map((g) => g.id)).size === body.groups.length &&
              body.groups.every(
                (g) =>
                  g.min <= g.max &&
                  g.min <= g.options.length &&
                  g.options.filter((o) => o.defaultActive).length <= g.max,
              ),
            400,
            'INVALID_GROUPS',
            'Option IDs must be unique and selection limits valid.',
          );
          if (body.serviceModes?.length === 1) {
            body.quantityLimits = normalizeProductQuantityLimits(
              body,
              store.settings.orderMethodsEnabled,
            ).quantityLimits;
            body.groups = body.groups.map((group) => ({
              ...group,
              options: group.options.map(({ serviceModes: _, ...option }) => option),
            }));
          }
          const version = (previous?.version ?? 0) + 1;
          store.sqlite
            .prepare(
              'INSERT INTO products VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,version=excluded.version',
            )
            .run(id, JSON.stringify(body), version);
          store.audit(p.username!, 'product.saved', id);
          notify('catalog');
          return { id, ...body, version };
        },
      });
    }
    registerCatalogDeletion(app, store, prefix, () => notify('catalog'));
    app.post(
      `${prefix}/admin/categories/reorder`,
      {
        schema: {
          body: Type.Object(
            {
              categories: Type.Array(
                Type.Object(
                  { ...categoryBody.properties, id: Type.String() },
                  { additionalProperties: false },
                ),
                { minItems: 1, maxItems: 5000 },
              ),
            },
            { additionalProperties: false },
          ),
        },
      },
      async (req) => {
        const actor = admin(req);
        const { categories } = req.body as { categories: Category[] };
        store.sqlite.transaction(() => {
          const current = store.categories();
          requireThat(
            categories.length === current.length &&
              new Set(categories.map((c) => c.id)).size === current.length &&
              categories.every((expected) => {
                const found = current.find((c) => c.id === expected.id);
                return (
                  found &&
                  found.name === expected.name &&
                  found.sort === expected.sort &&
                  found.color === expected.color &&
                  (found.available !== false) === (expected.available !== false) &&
                  JSON.stringify(found.availability ?? []) ===
                    JSON.stringify(expected.availability ?? [])
                );
              }),
            409,
            'CATALOG_CHANGED',
            'The categories changed. Reload the page and try again.',
          );
          const update = store.sqlite.prepare('UPDATE categories SET sort=? WHERE id=?');
          categories.forEach((category, sort) => update.run(sort, category.id));
          store.audit(actor.username!, 'categories.reordered', 'menu');
        })();
        notify('catalog');
        return { ok: true };
      },
    );
    app.post(
      `${prefix}/admin/products/reorder`,
      {
        schema: {
          body: Type.Object(
            {
              products: Type.Array(
                Type.Object(
                  { id: Type.String(), version: Type.Integer({ minimum: 1 }) },
                  { additionalProperties: false },
                ),
                { minItems: 1, maxItems: 5000 },
              ),
            },
            { additionalProperties: false },
          ),
        },
      },
      async (req) => {
        const actor = admin(req);
        const { products } = req.body as { products: { id: string; version: number }[] };
        store.sqlite.transaction(() => {
          const current = store.products();
          requireThat(
            products.length === current.length &&
              new Set(products.map((p) => p.id)).size === current.length &&
              products.every((p) => current.some((c) => c.id === p.id && c.version === p.version)),
            409,
            'CATALOG_CHANGED',
            'The menu has changed. Please review your cart.',
          );
          for (const [sort, item] of products.entries()) {
            const { id, version, ...data } = current.find((p) => p.id === item.id)!;
            if (data.sort !== sort)
              store.sqlite
                .prepare('UPDATE products SET data=?,version=version+1 WHERE id=?')
                .run(JSON.stringify({ ...data, sort }), id);
          }
          store.audit(actor.username!, 'products.reordered', 'menu');
        })();
        notify('catalog');
        return { ok: true };
      },
    );
    app.post(`${prefix}/admin/media`, async (req) => {
      admin(req);
      const file = await req.file({ limits: { fileSize: 15 * 1024 * 1024, files: 1, fields: 1 } });
      requireThat(file, 400, 'IMAGE_REQUIRED', 'Choose an image.');
      const bytes = await file.toBuffer();
      let crop: ImageCrop | undefined;
      const field = file.fields.crop;
      if (field && !Array.isArray(field) && field.type === 'field') {
        try {
          crop = JSON.parse(String(field.value));
        } catch {
          throw new DomainError(400, 'INVALID_CROP', 'Choose a valid image crop.');
        }
        requireThat(
          crop && typeof crop === 'object',
          400,
          'INVALID_CROP',
          'Choose a valid image crop.',
        );
      }
      const result = await cropProductImage(bytes, crop);
      const name = `${randomUUID()}.webp`,
        original = `${randomUUID()}.${result.originalExtension}`;
      await writeFile(path.join(store.dir, 'media', original), bytes);
      await writeFile(path.join(store.dir, 'media', name), result.bytes);
      return { image: `/media/${name}`, imageSource: `/media/${original}` };
    });
    app.post(
      `${prefix}/admin/media/crop`,
      {
        schema: {
          body: Type.Object(
            {
              image: Type.String({ pattern: '^/media/[a-f0-9-]+\\.(png|jpg|webp)$' }),
              crop: CropSchema,
            },
            { additionalProperties: false },
          ),
        },
      },
      async (req) => {
        admin(req);
        const body = req.body as { image: string; crop: ImageCrop };
        const file = path.join(store.dir, 'media', path.basename(body.image));
        requireThat(existsSync(file), 404, 'IMAGE_NOT_FOUND', 'Image not found.');
        const result = await cropProductImage(readFileSync(file), body.crop),
          name = `${randomUUID()}.webp`;
        await writeFile(path.join(store.dir, 'media', name), result.bytes);
        return { image: `/media/${name}`, imageSource: body.image };
      },
    );
    app.post(`${prefix}/admin/logos`, async (req) => {
      admin(req);
      const file = await req.file({ limits: { fileSize: 2 * 1024 * 1024, files: 1, fields: 1 } });
      requireThat(file, 400, 'IMAGE_REQUIRED', 'Choose an image.');
      const bytes = await file.toBuffer();
      let result = sanitizeLogo(bytes);
      const field = file.fields.crop;
      if (field && !Array.isArray(field) && field.type === 'field') {
        let crop: unknown;
        try {
          crop = JSON.parse(String(field.value));
        } catch {
          /* Validated below. */
        }
        requireThat(
          Value.Check(CropSchema, crop) &&
            crop.x + crop.width <= 100.01 &&
            crop.y + crop.height <= 100.01,
          400,
          'INVALID_CROP',
          'Choose a valid image crop.',
        );
        result =
          result.extension === 'svg'
            ? { extension: 'svg', bytes: cropSvgLogo(result.bytes, crop) }
            : { extension: 'webp', bytes: (await cropProductImage(result.bytes, crop)).bytes };
      }
      const name = `${randomUUID()}.${result.extension}`;
      await writeFile(path.join(store.dir, 'media', name), result.bytes);
      return { image: `/media/${name}` };
    });
    app.get(`${prefix}/admin/users`, async (req) => {
      admin(req);
      return store.sqlite
        .prepare(
          'SELECT id,username,role,(pin_hash IS NOT NULL) AS pinEnabled FROM users ORDER BY username',
        )
        .all();
    });
    app.post(`${prefix}/admin/users`, { schema: { body: UserInputSchema } }, async (req) => {
      const p = admin(req),
        body = req.body as { username: string; password: string; role: Role };
      requireThat(
        !store.sqlite
          .prepare('SELECT id FROM users WHERE username_key=?')
          .get(normalizedUsername(body.username).key),
        409,
        'USERNAME_EXISTS',
        'This username is already in use.',
      );
      const id = randomUUID(),
        hashed = await passwordHash(body.password);
      store.sqlite
        .prepare(
          'INSERT INTO users (id,username,password_hash,role,username_key) VALUES (?,?,?,?,?)',
        )
        .run(
          id,
          normalizedUsername(body.username).username,
          hashed,
          body.role,
          normalizedUsername(body.username).key,
        );
      store.audit(p.username!, 'user.created', id);
      return { id, username: normalizedUsername(body.username).username, role: body.role };
    });
    app.delete(`${prefix}/admin/users/:id`, async (req) => {
      const p = admin(req);
      requireThat(
        p.userId !== param(req),
        409,
        'CANNOT_DELETE_SELF',
        'You cannot remove your own account.',
      );
      store.sqlite.prepare('DELETE FROM users WHERE id=?').run(param(req));
      store.audit(p.username!, 'user.deleted', param(req));
      return { ok: true };
    });
    app.post(
      `${prefix}/admin/users/:id/password`,
      {
        schema: {
          body: Type.Object(
            { password: CredentialsSchema.properties.password },
            { additionalProperties: false },
          ),
        },
      },
      async (req) => {
        const p = admin(req);
        requireThat(
          store.sqlite.prepare('SELECT id FROM users WHERE id=?').get(param(req)),
          404,
          'USER_NOT_FOUND',
          'User not found.',
        );
        const hashed = await passwordHash((req.body as { password: string }).password);
        store.sqlite.transaction(() => {
          store.sqlite
            .prepare('UPDATE users SET password_hash=? WHERE id=?')
            .run(hashed, param(req));
          store.sqlite.prepare('DELETE FROM sessions WHERE user_id=?').run(param(req));
          store.audit(p.username!, 'user.password_reset', param(req));
        })();
        return { ok: true };
      },
    );
    app.put(`${prefix}/admin/users/:id/pin`, { schema: { body: PinSchema } }, async (req) => {
      const p = admin(req),
        pin = (req.body as { pin: string }).pin,
        lookup = pinLookup(store, pin);
      requireThat(
        store.sqlite.prepare('SELECT id FROM users WHERE id=?').get(param(req)),
        404,
        'USER_NOT_FOUND',
        'User not found.',
      );
      requireThat(
        !store.sqlite
          .prepare('SELECT id FROM users WHERE pin_lookup=? AND id<>?')
          .get(lookup, param(req)),
        409,
        'PIN_IN_USE',
        'Choose another PIN.',
      );
      const hashed = await passwordHash(pin);
      store.sqlite
        .prepare('UPDATE users SET pin_hash=?,pin_lookup=? WHERE id=?')
        .run(hashed, lookup, param(req));
      store.audit(p.username!, 'user.pin_set', param(req));
      return { ok: true };
    });
    app.delete(`${prefix}/admin/users/:id/pin`, async (req) => {
      const p = admin(req);
      store.sqlite
        .prepare('UPDATE users SET pin_hash=NULL,pin_lookup=NULL WHERE id=?')
        .run(param(req));
      store.audit(p.username!, 'user.pin_removed', param(req));
      return { ok: true };
    });
    app.get(`${prefix}/admin/invitations`, async (req) => {
      admin(req);
      const rows = store.sqlite
        .prepare(
          'SELECT id,label,display_name AS displayName,pickup_prefix AS pickupPrefix,order_count AS orderCount,revoked,token_hash,created_at AS createdAt FROM invitations WHERE revoked=0 ORDER BY created_at DESC',
        )
        .all() as {
        id: string;
        label: string;
        revoked: number;
        token_hash: string;
        createdAt: string;
        displayName: string;
        pickupPrefix: string | null;
        orderCount: number;
      }[];
      return rows.map(({ token_hash, ...row }) => ({
        ...row,
        url:
          token_hash === digest(invitationToken(store, row.id))
            ? `${origin}/invite#${invitationToken(store, row.id)}`
            : null,
      }));
    });
    app.post(`${prefix}/admin/invitations/:id/link`, async (req) => {
      const p = admin(req),
        id = param(req);
      requireThat(
        store.sqlite.prepare('SELECT id FROM invitations WHERE id=? AND revoked=0').get(id),
        404,
        'INVALID_INVITATION',
        'This invitation is invalid or has been revoked.',
      );
      const token = invitationToken(store, id);
      store.sqlite.prepare('UPDATE invitations SET token_hash=? WHERE id=?').run(digest(token), id);
      store.audit(p.username!, 'invitation.link_renewed', id);
      return { url: `${origin}/invite#${token}` };
    });
    app.post(
      `${prefix}/admin/invitations`,
      {
        schema: {
          body: InvitationInputSchema,
        },
      },
      async (req) => {
        const p = admin(req),
          id = randomUUID(),
          code = invitationToken(store, id),
          input = req.body as { label: string; displayName?: string; pickupPrefix?: string | null };
        store.sqlite
          .prepare(
            'INSERT INTO invitations(id,label,token_hash,revoked,created_at,display_name,pickup_prefix) VALUES (?,?,?,0,?,?,?)',
          )
          .run(
            id,
            input.label,
            digest(code),
            new Date().toISOString(),
            input.displayName?.trim() ?? '',
            input.pickupPrefix ?? null,
          );
        store.audit(p.username!, 'invitation.created', id);
        return { id, code, url: `${origin}/invite#${code}` };
      },
    );
    app.put(
      `${prefix}/admin/invitations/:id`,
      { schema: { body: InvitationInputSchema } },
      async (req) => {
        const p = admin(req),
          input = req.body as { label: string; displayName?: string; pickupPrefix?: string | null };
        const result = store.sqlite
          .prepare(
            'UPDATE invitations SET label=?,display_name=?,pickup_prefix=? WHERE id=? AND revoked=0',
          )
          .run(
            input.label,
            input.displayName?.trim() ?? '',
            input.pickupPrefix ?? null,
            param(req),
          );
        requireThat(
          result.changes,
          404,
          'INVALID_INVITATION',
          'This invitation is invalid or has been revoked.',
        );
        store.audit(p.username!, 'invitation.updated', param(req));
        notify('settings');
        return { ok: true };
      },
    );
    app.delete(`${prefix}/admin/invitations/:id`, async (req) => {
      const p = admin(req);
      store.sqlite.prepare('UPDATE invitations SET revoked=1 WHERE id=?').run(param(req));
      store.audit(p.username!, 'invitation.revoked', param(req));
      notify('settings');
      return { ok: true };
    });
    app.post(`${prefix}/admin/displays`, async (req) => {
      requireThat(
        store.settings.pickupDisplayEnabled,
        403,
        'FEATURE_DISABLED',
        'Pickup display is disabled.',
      );
      const p = staff(req),
        code = secret();
      store.sqlite
        .prepare('INSERT INTO settings VALUES (?,?)')
        .run(`display:${digest(code)}`, String(Date.now() + 10 * 60000));
      store.audit(p.username!, 'display.pairing_created', 'display');
      return { url: `${origin}/operations/#/pair/${code}`, code };
    });
    app.post(
      `${prefix}/displays/redeem`,
      { schema: { body: codeSchema }, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
      async (req, reply) => {
        requireThat(
          store.settings.pickupDisplayEnabled,
          403,
          'FEATURE_DISABLED',
          'Pickup display is disabled.',
        );
        const key = `display:${digest((req.body as { code: string }).code)}`;
        store.sqlite.transaction(() => {
          const row = store.sqlite.prepare('SELECT value FROM settings WHERE key=?').get(key) as
            { value: string } | undefined;
          requireThat(
            row && Number(row.value) > Date.now(),
            403,
            'INVALID_CODE',
            'Pairing code expired.',
          );
          store.sqlite.prepare('DELETE FROM settings WHERE key=?').run(key);
          createSession(store, reply, secureCookie, 'display');
        })();
        return { kind: 'display' };
      },
    );
    app.delete(`${prefix}/admin/displays`, async (req) => {
      admin(req);
      store.sqlite.prepare("DELETE FROM sessions WHERE kind='display'").run();
      notify('settings');
      return { ok: true };
    });
    app.get(`${prefix}/admin/backup`, async (req, reply) => {
      admin(req);
      const filename = await backup(store);
      return reply
        .header('Content-Disposition', `attachment; filename="${path.basename(filename)}"`)
        .type('application/zip')
        .send(createReadStream(filename));
    });
    app.get(`${prefix}/admin/audit`, async (req) => {
      admin(req);
      return store.sqlite.prepare('SELECT * FROM audit ORDER BY id DESC LIMIT 200').all();
    });
    await app.register(fastifyStatic, {
      root: path.resolve(store.dir, 'media'),
      prefix: '/media/',
      decorateReply: false,
      immutable: true,
      maxAge: '1y',
    });
    if (options.serveAssets !== false) {
      const root = options.root ?? process.cwd();
      for (const [url, filename] of [
        ['/license.txt', 'LICENSE'],
        ['/notice.txt', 'NOTICE'],
      ]) {
        app.get(url, async (_req, reply) =>
          reply.type('text/plain; charset=utf-8').send(createReadStream(path.join(root, filename))),
        );
      }
      const webRoot = path.join(root, 'apps/web/dist'),
        operationsRoot = path.join(root, 'apps/operations/build/web');
      const indexPath = path.join(webRoot, 'index.html');
      const indexHtml = existsSync(indexPath) ? readFileSync(indexPath, 'utf8') : undefined;
      const sendSite = (req: FastifyRequest, reply: FastifyReply) => {
        if (
          pagePathname(req.url) === '/setup' &&
          store.sqlite.prepare('SELECT id FROM users LIMIT 1').get()
        )
          return reply
            .code(302)
            .header('Location', '/login')
            .header('Cache-Control', 'no-store')
            .send();
        return reply
          .type('text/html; charset=utf-8')
          .header('Cache-Control', 'no-store')
          .send(withSitePreview(indexHtml!, store.settings));
      };
      app.get('/source.zip', async (_req, reply) => {
        const archive = path.join(root, 'dist/source.zip');
        if (!existsSync(archive))
          return reply.code(503).send({
            error: 'Source archive is not built. Run npm run source.',
            code: 'SOURCE_NOT_BUILT',
          });
        return reply
          .type('application/zip')
          .header('Content-Disposition', 'attachment; filename="duckling-source.zip"')
          .send(createReadStream(archive));
      });
      if (existsSync(webRoot)) {
        if (indexHtml) for (const url of pageRoutes) app.get(url, sendSite);
        await app.register(fastifyStatic, {
          root: webRoot,
          prefix: '/',
          wildcard: false,
          globIgnore: ['**/index.html'],
        });
      }
      if (existsSync(operationsRoot))
        await app.register(fastifyStatic, {
          root: operationsRoot,
          prefix: '/operations/',
          decorateReply: false,
        });
      app.setNotFoundHandler((req, reply) => {
        if (
          req.method === 'GET' &&
          !req.url.startsWith('/api/') &&
          !req.url.startsWith('/media/')
        ) {
          if (pagePathname(req.url) === '/operations' && !existsSync(operationsRoot))
            return reply
              .code(503)
              .type('text/plain')
              .send(
                'Build the Flutter operations app: flutter build web --base-href /operations/ --no-web-resources-cdn',
              );
          if (indexHtml && isPageRequest(req.url, req.headers.accept))
            return sendSite(req, reply.code(isPageRoute(req.url) ? 200 : 404));
        }
        return reply.code(404).send({ error: 'Not found.', code: 'NOT_FOUND' });
      });
    }
    let scheduledBackup: Promise<void> | undefined;
    let stopping = false;
    const checkBackup = () => {
      if (
        stopping ||
        scheduledBackup ||
        !store.sqlite.prepare('SELECT id FROM users LIMIT 1').get()
      )
        return;
      const previous = store.sqlite
        .prepare('SELECT value FROM settings WHERE key=?')
        .get('last-backup') as { value: string } | undefined;
      if (previous && Date.now() - Date.parse(previous.value) < 86400000) return;
      scheduledBackup = backup(store)
        .then(() => {})
        .catch((error) => app.log.error(error))
        .finally(() => {
          scheduledBackup = undefined;
        });
    };
    const timer =
      options.scheduledBackups === false ? undefined : setInterval(checkBackup, 3600000);
    timer?.unref();
    // Time windows change without an admin write. Wake connected clients on minute boundaries.
    let currentMinute = Math.floor(Date.now() / 60000);
    const availabilityTimer = setInterval(() => {
      const minute = Math.floor(Date.now() / 60000);
      if (minute === currentMinute) return;
      currentMinute = minute;
      if (
        store.settings.acceptanceMode === 'schedule' ||
        store.settings.invitationAcceptance?.acceptanceMode === 'schedule' ||
        (store.settings.pricesEnabled && store.settings.promoCodesEnabled) ||
        store.categories().some((c) => c.availability?.length) ||
        store.products().some((p) => p.availability?.length)
      )
        notify('catalog');
    }, 1000);
    availabilityTimer.unref();
    const expireRequests = () => {
      for (const id of rejectExpiredOrders(store)) notify('orders', id);
    };
    expireRequests();
    const acceptanceTimer = setInterval(expireRequests, 5000);
    acceptanceTimer.unref();
    app.addHook('preClose', async () => {
      for (const socket of sockets.keys()) socket.terminate();
    });
    app.addHook('onClose', async () => {
      stopping = true;
      await updates.stop();
      if (timer) clearInterval(timer);
      clearInterval(availabilityTimer);
      clearInterval(acceptanceTimer);
      await scheduledBackup;
      store.close();
      await releaseLock();
    });
    await app.ready();
    updates.start();
    if (options.scheduledBackups !== false) checkBackup();
    return { app, store, notify };
  } catch (error) {
    failedStore?.close();
    await releaseLock();
    throw error;
  }
}
