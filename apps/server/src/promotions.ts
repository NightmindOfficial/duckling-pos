import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { Type } from '@sinclair/typebox';
import {
  CheckoutSchema,
  PromoInputSchema,
  priceBasket,
  promoCombinationMessage,
  selectAutomaticPromos,
  orderPromos,
  type Order,
  type OrderItem,
  type Checkout,
  type PromoInput,
  type Promo,
  type PromoSnapshot,
} from '@duckling/contracts';
import { admin, authenticated, type Principal } from './auth.js';
import type { Store } from './db.js';
import { requireThat } from './errors.js';
import { orderItems } from './orders.js';
import { discountAmount } from './pricing.js';

export const promoUses = (store: Store, id: string) =>
  (
    store.sqlite
      .prepare(
        "SELECT count(*) AS count FROM promo_redemptions r JOIN orders o ON o.id=r.order_id WHERE r.promo_id=? AND json_extract(o.data,'$.status') NOT IN ('cancelled','rejected')",
      )
      .get(id) as { count: number }
  ).count;

type SavedPromo = PromoInput & { currency: string };
const snapshot = (store: Store, id: string, p: SavedPromo): PromoSnapshot => ({
  categoryIds: p.categoryIds ?? [],
  ...(p.categoryIds?.length
    ? {
        eligibleProductIds: [
          ...new Set([
            ...p.productIds,
            ...store
              .products()
              .filter((product) => p.categoryIds!.includes(product.categoryId))
              .map((product) => product.id),
          ]),
        ],
      }
    : {}),
  id,
  automatic: p.automatic ?? false,
  showOnProducts: p.showOnProducts ?? false,
  code: p.code,
  description: p.description,
  type: p.type,
  value: p.value,
  minimum: p.minimum,
  maximumDiscount: p.maximumDiscount,
  productIds: p.productIds,
  serviceModes: p.serviceModes,
  combinable: p.combinable ?? true,
});
function unavailable(
  store: Store,
  id: string,
  p: SavedPromo,
  principal: Principal,
  mode?: string,
): [string, string] | undefined {
  const now = Date.now();
  if (!p.enabled) return ['PROMO_INACTIVE', 'This promo code is disabled.'];
  if (p.currency !== store.settings.currency)
    return ['PROMO_CURRENCY', 'This promo code uses a different currency.'];
  const date = (iso: string) =>
    new Intl.DateTimeFormat(store.settings.locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: store.settings.timezone,
    }).format(new Date(iso)) + ` (${store.settings.timezone})`;
  if (p.startsAt && Date.parse(p.startsAt) > now)
    return [
      'PROMO_NOT_STARTED',
      store.settings.locale === 'de'
        ? `Dieser Promo-Code gilt ab ${date(p.startsAt)}.`
        : `This promo code is valid from ${date(p.startsAt)}.`,
    ];
  if (p.endsAt && Date.parse(p.endsAt) <= now)
    return [
      'PROMO_EXPIRED',
      store.settings.locale === 'de'
        ? `Dieser Promo-Code ist seit ${date(p.endsAt)} abgelaufen.`
        : `This promo code expired on ${date(p.endsAt)}.`,
    ];
  if (
    p.invitationIds.length &&
    (!principal.invitationId || !p.invitationIds.includes(principal.invitationId))
  )
    return [
      'PROMO_INVITATION',
      'This promo code is only available through selected invitation links.',
    ];
  if (p.maximumUses !== null && promoUses(store, id) >= p.maximumUses)
    return ['PROMO_REDEEMED', 'This promo code has reached its redemption limit.'];
}
export function checkoutCodes(input: Pick<Checkout, 'promoCode' | 'promoCodes'>): string[] {
  const codes = (input.promoCodes ?? (input.promoCode?.trim() ? [input.promoCode] : [])).map((c) =>
    c.trim().toUpperCase(),
  );
  requireThat(
    new Set(codes).size === codes.length,
    400,
    'PROMO_DUPLICATE',
    'Each promo code can only be used once per order.',
  );
  return codes;
}
export function resolvePromos(
  store: Store,
  input: Pick<Checkout, 'promoCode' | 'promoCodes' | 'serviceMode'>,
  principal: Principal,
  items?: readonly OrderItem[],
): PromoSnapshot[] {
  const codes = checkoutCodes(input);
  if (!store.settings.pricesEnabled || !store.settings.promoCodesEnabled) {
    requireThat(!codes.length, 409, 'PROMO_DISABLED', 'Promo codes are not enabled.');
    return [];
  }
  const result = codes.flatMap((code) => {
    const row = store.sqlite
      .prepare('SELECT id,data,deleted FROM promotions WHERE code=?')
      .get(code) as { id: string; data: string; deleted: number } | undefined;
    requireThat(row, 409, 'PROMO_NOT_FOUND', 'This promo code does not exist.');
    const p = JSON.parse(row.data) as SavedPromo;
    if (p.automatic) return [];
    requireThat(!row.deleted, 409, 'PROMO_NOT_FOUND', 'This promo code does not exist.');
    const problem = unavailable(store, row.id, p, principal, input.serviceMode);
    requireThat(
      !problem,
      409,
      problem?.[0] ?? 'PROMO_UNAVAILABLE',
      problem?.[1] ?? 'This promo code is unavailable.',
    );
    return [snapshot(store, row.id, p)];
  });
  const offers = items ? promotionOffers(store, principal) : [];
  const selected = items
    ? selectAutomaticPromos(
        items,
        [
          ...result,
          ...offers
            .filter((p) => p.automatic && codes.includes(p.code))
            .sort((a, b) => codes.indexOf(a.code) - codes.indexOf(b.code)),
        ],
        offers,
        store.settings.orderMethodsEnabled ? (input.serviceMode ?? null) : undefined,
      )
    : result;
  requireThat(
    selected.length <= 20,
    409,
    'PROMO_LIMIT',
    'Use no more than 20 promo codes per order.',
  );
  const blocker =
    selected.length > 1 ? selected.find((p) => p.combinable === false)?.code : undefined;
  requireThat(
    !blocker,
    409,
    'PROMO_COMBINATION',
    promoCombinationMessage(blocker ?? '', store.settings.locale),
    { blockingCode: blocker },
  );
  return selected;
}
export const resolvePromo = (store: Store, code: string | undefined, principal: Principal) =>
  resolvePromos(store, { promoCode: code }, principal)[0];
export function promotionOffers(store: Store, principal: Principal) {
  if (
    !['staff', 'guest'].includes(principal.kind) ||
    !store.settings.pricesEnabled ||
    !store.settings.promoCodesEnabled
  )
    return [];
  const now = Date.now();
  return (
    store.sqlite.prepare('SELECT id,data FROM promotions WHERE deleted=0 ORDER BY code').all() as {
      id: string;
      data: string;
    }[]
  ).flatMap((row) => {
    const p = JSON.parse(row.data) as SavedPromo;
    if (
      !p.enabled ||
      (p.startsAt && Date.parse(p.startsAt) > now) ||
      (p.endsAt && Date.parse(p.endsAt) <= now)
    )
      return [];
    const problem = unavailable(store, row.id, p, principal);
    const staff = principal.kind === 'staff' && ['admin', 'barista'].includes(principal.role!);
    if (!staff && (!(p.showOnProducts || p.automatic) || problem)) return [];
    return [
      {
        ...snapshot(store, row.id, p),
        valid: !problem,
        ...(problem ? { reason: problem[1] } : {}),
      },
    ];
  });
}

export function registerPromotions(
  app: FastifyInstance,
  store: Store,
  prefix: string,
  notify: () => void,
) {
  app.get(`${prefix}/admin/promotions`, async (req) => {
    admin(req);
    return (
      store.sqlite.prepare('SELECT * FROM promotions WHERE deleted=0 ORDER BY code').all() as {
        id: string;
        data: string;
        version: number;
      }[]
    ).map(
      (row) =>
        ({
          ...JSON.parse(row.data),
          id: row.id,
          version: row.version,
          uses: promoUses(store, row.id),
        }) satisfies Promo,
    );
  });
  for (const method of ['POST', 'PUT'] as const)
    app.route({
      method,
      url: `${prefix}/admin/promotions${method === 'PUT' ? '/:id' : ''}`,
      schema: {
        body:
          method === 'POST'
            ? PromoInputSchema
            : Type.Object(
                { ...PromoInputSchema.properties, version: Type.Integer({ minimum: 1 }) },
                { additionalProperties: false },
              ),
      },
      handler: async (req) => {
        const actor = admin(req),
          body = req.body as PromoInput & { version?: number };
        const id = method === 'POST' ? randomUUID() : (req.params as { id: string }).id;
        requireThat(
          body.type !== 'percent' || body.value <= 10000,
          400,
          'INVALID_DISCOUNT',
          'A percentage discount cannot exceed 100%.',
        );
        requireThat(
          !body.startsAt || !body.endsAt || Date.parse(body.startsAt) < Date.parse(body.endsAt),
          400,
          'INVALID_PROMO_PERIOD',
          'The end must be after the start.',
        );
        requireThat(
          body.productIds.every((id) => store.products().some((p) => p.id === id && !p.archived)),
          400,
          'INVALID_PROMO_PRODUCTS',
          'Choose existing products.',
        );
        requireThat(
          (body.categoryIds ?? []).every((id) => store.categories().some((c) => c.id === id)),
          400,
          'INVALID_PROMO_CATEGORIES',
          'Choose existing categories.',
        );
        requireThat(
          body.invitationIds.every((id) =>
            store.sqlite.prepare('SELECT id FROM invitations WHERE id=? AND revoked=0').get(id),
          ),
          400,
          'INVALID_PROMO_INVITATIONS',
          'Choose active invitations.',
        );
        store.sqlite.transaction(() => {
          const current = store.sqlite
            .prepare('SELECT version FROM promotions WHERE id=? AND deleted=0')
            .get(id) as { version: number } | undefined;
          requireThat(
            method === 'POST' || current?.version === body.version,
            409,
            'PROMO_CHANGED',
            'This promo code changed. Reload and try again.',
          );
          body.code = body.code.toUpperCase();
          requireThat(
            !store.sqlite
              .prepare('SELECT id FROM promotions WHERE code=? AND id<>?')
              .get(body.code, id),
            409,
            'PROMO_CODE_EXISTS',
            'This code has already been used. Choose another code.',
          );
          const { version: _, ...data } = body;
          store.sqlite
            .prepare(
              'INSERT INTO promotions(id,code,data,version) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET code=excluded.code,data=excluded.data,version=excluded.version',
            )
            .run(
              id,
              body.code,
              JSON.stringify({ ...data, currency: store.settings.currency }),
              (current?.version ?? 0) + 1,
            );
          store.audit(actor.username!, 'promo.saved', id);
        })();
        notify();
        return { ok: true };
      },
    });
  app.delete(
    `${prefix}/admin/promotions/:id`,
    {
      schema: {
        body: Type.Object(
          { version: Type.Integer({ minimum: 1 }) },
          { additionalProperties: false },
        ),
      },
    },
    async (req) => {
      const actor = admin(req),
        id = (req.params as { id: string }).id;
      const result = store.sqlite
        .prepare(
          'UPDATE promotions SET deleted=1,version=version+1 WHERE id=? AND version=? AND deleted=0',
        )
        .run(id, (req.body as { version: number }).version);
      requireThat(
        result.changes,
        409,
        'PROMO_CHANGED',
        'This promo code changed. Reload and try again.',
      );
      store.audit(actor.username!, 'promo.deleted', id);
      notify();
      return { ok: true };
    },
  );
  app.post(`${prefix}/promotions/quote`, { schema: { body: CheckoutSchema } }, async (req) => {
    const principal = authenticated(req),
      input = req.body as Checkout;
    const pos = principal.kind === 'staff' && input.channel !== 'guest';
    requireThat(
      principal.kind === 'guest' ||
        (principal.kind === 'staff' && ['admin', 'barista'].includes(principal.role!)),
      403,
      'FORBIDDEN',
      'This action is not permitted.',
    );
    requireThat(
      !(input.discount || input.items.some((i) => i.discount)) ||
        (pos && store.settings.discountsEnabled && store.settings.pricesEnabled),
      403,
      'DISCOUNTS_DISABLED',
      'Discounts can only be granted by staff when enabled.',
    );
    if (input.discount) discountAmount(0, input.discount);
    const items = orderItems(store, input, store.settings.pricesEnabled, {
      pos,
      confirmed: input.productHoursConfirmed,
    });
    const promos = resolvePromos(store, input, principal, items);
    const result = priceBasket(
      items,
      promos,
      store.settings.orderMethodsEnabled &&
        store.settings.takeawayDiscountEnabled &&
        input.serviceMode === (store.settings.methodDiscountMode ?? 'takeaway')
        ? store.settings.takeawayDiscountPercent
        : 0,
      input.discount,
      store.settings.methodDiscountMode ?? 'takeaway',
      store.settings.orderMethodsEnabled ? (input.serviceMode ?? null) : undefined,
    );
    requireThat(
      result.promoValid,
      409,
      'PROMO_CART_CHANGED',
      result.problems[0]?.reason ?? 'This promo code does not apply to this basket.',
    );
    return {
      promos,
      promo: promos[0],
      total: result.total,
      discounts: result.discounts,
      problems: result.problems,
    };
  });
}

/** Only effective codes consume a use. Synchronization also covers pending edits and approved additions. */
export function syncPromoRedemptions(store: Store, order: Order, amounts: Record<string, number>) {
  const active = orderPromos(order).filter((p) => (amounts[p.code] ?? 0) > 0);
  const existing = store.sqlite
    .prepare('SELECT promo_id FROM promo_redemptions WHERE order_id=?')
    .all(order.id) as { promo_id: string }[];
  for (const row of existing)
    if (!active.some((p) => p.id === row.promo_id))
      store.sqlite
        .prepare('DELETE FROM promo_redemptions WHERE order_id=? AND promo_id=?')
        .run(order.id, row.promo_id);
  for (const offer of active) {
    if (existing.some((row) => row.promo_id === offer.id)) continue;
    const row = store.sqlite.prepare('SELECT data FROM promotions WHERE id=?').get(offer.id) as
      { data: string } | undefined;
    const saved = row ? (JSON.parse(row.data) as SavedPromo) : undefined;
    requireThat(
      saved && (saved.maximumUses === null || promoUses(store, offer.id) < saved.maximumUses),
      409,
      'PROMO_REDEEMED',
      'This promo code has reached its redemption limit.',
    );
    store.sqlite
      .prepare('INSERT INTO promo_redemptions(order_id,promo_id) VALUES (?,?)')
      .run(order.id, offer.id);
  }
}
