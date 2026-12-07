import type { Product, ProductTag } from './index.js';

export type ServiceMode = 'dine-in' | 'takeaway';
export const permitsServiceMode = (value: { serviceModes?: ServiceMode[] }, mode?: ServiceMode) =>
  !mode || !value.serviceModes?.length || value.serviceModes.includes(mode);

/** A product restriction is inherited by every option, including legacy configurations. */
export const permitsOptionServiceMode = (
  product: Product,
  option: Product['groups'][number]['options'][number],
  mode?: ServiceMode,
) =>
  permitsServiceMode(product, mode) &&
  (product.serviceModes?.length === 1 || permitsServiceMode(option, mode));

export function configurationServiceModes(
  product: Product,
  optionIds: readonly string[],
): ServiceMode[] {
  return (['dine-in', 'takeaway'] as ServiceMode[]).filter(
    (mode) =>
      permitsServiceMode(product, mode) &&
      product.groups
        .flatMap((group) => group.options)
        .filter((option) => optionIds.includes(option.id))
        .every((option) => permitsOptionServiceMode(product, option, mode)),
  );
}

/** Properties are possible only if a valid selection can satisfy them together. */
export function canMatchProductTags(
  product: Product,
  tags: ProductTag[],
  mode?: ServiceMode,
): boolean {
  if (!tags.length) return true;
  if (!permitsServiceMode(product, mode)) return false;
  const mask = (values: ProductTag[] = []) =>
    tags.reduce((bits, tag, i) => (values.includes(tag) ? bits | (1 << i) : bits), 0);
  const target = (1 << tags.length) - 1;
  let possible = new Set([mask(product.tags)]);
  for (const group of product.groups) {
    let choices = new Set([0]); // count occupies the high bits
    for (const option of group.options.filter(
      (o) => o.available !== false && permitsOptionServiceMode(product, o, mode),
    )) {
      const next = new Set(choices);
      for (const choice of choices) {
        const count = choice >> tags.length;
        if (count < group.max)
          next.add(((count + 1) << tags.length) | ((choice & target) | mask(option.tags)));
      }
      choices = next;
    }
    const masks = [...choices]
      .filter((choice) => choice >> tags.length >= group.min)
      .map((choice) => choice & target);
    possible = new Set([...possible].flatMap((a) => masks.map((b) => a | b)));
    if (!possible.size) return false;
  }
  return possible.has(target);
}
const possibleTagCache = new WeakMap<Product, ProductTag[]>();
export function possibleProductTags(product: Product): ProductTag[] {
  const cached = possibleTagCache.get(product);
  if (cached) return cached;
  const options = new Set(product.groups.flatMap((g) => g.options.flatMap((o) => o.tags ?? [])));
  const result = [...options].filter(
    (tag) => !product.tags?.includes(tag) && canMatchProductTags(product, [tag]),
  );
  possibleTagCache.set(product, result);
  return result;
}

export const orderReasonDefinitions = [
  {
    id: 'test-order',
    de: 'Testbestellung',
    en: 'Test order',
    statuses: ['cancelled'],
  },
  {
    id: 'cannot-prepare',
    de: 'Produkt kann nicht zubereitet werden',
    en: 'Product cannot be prepared',
    statuses: ['cancelled', 'rejected'],
  },
  {
    id: 'customer-request',
    de: 'Bestellung wurde auf Kundenwunsch storniert',
    en: 'Cancelled at the customer’s request',
    statuses: ['cancelled'],
  },
  {
    id: 'mistake',
    de: 'Fehler bei der Bestellung',
    en: 'Order entered incorrectly',
    statuses: ['cancelled'],
  },
  {
    id: 'closed',
    de: 'Außerhalb der Öffnungszeiten',
    en: 'Outside opening hours',
    statuses: ['cancelled', 'rejected'],
  },
  {
    id: 'not-collected',
    de: 'Bestellung wurde nicht abgeholt',
    en: 'Order was not collected',
    statuses: ['cancelled'],
    readyOnly: true,
  },
  {
    id: 'too-many',
    de: 'Zu viele Bestellanfragen',
    en: 'Too many order requests',
    statuses: ['rejected'],
  },
  {
    id: 'link-blocked',
    de: 'Bestell-Link gesperrt',
    en: 'Ordering link blocked',
    statuses: ['rejected'],
  },
] as const;
