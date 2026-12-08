import { productPrice } from './lib';
import { useEffect, useId, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { ImageFoodTags } from './image-food-tags';
import { ProductFoodTags } from './food-information';
import { matchesProduct } from './product-filters';
import type { ProductTag } from '@duckling/contracts';
import { Clock, Plus, Sparkles, TrendingUp, Hourglass, TicketPercent } from 'lucide-react';
import {
  nextAvailableAt,
  promoMatchesProduct,
  type Product,
  type Catalog,
  type Availability,
} from '@duckling/contracts';
import { contrastText } from '@duckling/contracts/defaults';
import { DrinkArt, Modal } from './components';
import { daysLabel } from './schedule';
import { useLocale } from './i18n';

export function ProductBadges({ product }: { product: Pick<Product, 'highlights'> }) {
  const { t } = useLocale();
  return product.highlights?.length ? (
    <div className="product-badges">
      {product.highlights.map((kind) => {
        const Icon = { new: Sparkles, bestseller: TrendingUp, limited: Hourglass }[kind];
        return (
          <span className={`product-badge badge-${kind}`} key={kind}>
            <Icon size={12} />
            {t({ new: 'New', bestseller: 'Bestseller', limited: 'Limited' }[kind])}
          </span>
        );
      })}
    </div>
  ) : null;
}
export function GuestProductCard({
  product,
  catalog,
  locked,
  choose,
  featured = false,
}: {
  product: Product;
  catalog: Catalog;
  locked: boolean;
  choose: (product: Product) => void;
  featured?: boolean;
}) {
  const { t, locale } = useLocale(),
    appearance = catalog.settings.appearance.guest;
  const available = product.available && !product.categoryUnavailable;
  const timed = available && product.orderable === false;
  const cardId = useId();
  const showImages = featured ? appearance.signature.showImages : appearance.showImages;
  const showDescriptions = featured
    ? appearance.signature.showDescriptions
    : appearance.showDescriptions;
  return (
    <button
      type="button"
      aria-labelledby={`${cardId}-name`}
      aria-describedby={`${cardId}-info${showImages ? ` ${cardId}-visual` : ''}`}
      className={`product-card ${featured ? 'signature-product-card' : ''} ${!available ? 'sold-out' : ''} ${timed ? 'time-unavailable' : ''}`}
      disabled={!available || locked}
      onClick={() => choose(product)}
    >
      {showImages && (
        <div className="product-visual" id={`${cardId}-visual`}>
          <div className="product-image-content">
            <DrinkArt
              name={product.name}
              color={product.color}
              categoryColor={
                catalog.categories.find((category) => category.id === product.categoryId)?.color
              }
              image={product.image}
            />
            {
              <div className="product-image-tags">
                <ImageFoodTags product={product} />
              </div>
            }
          </div>
          <div className="product-image-footer">
            {(!featured || appearance.signature.showHighlights) && (
              <ProductBadges product={product} />
            )}
            <span className={`product-add ${!available || timed ? 'product-state' : ''}`}>
              {timed ? (
                <>
                  <Clock size={16} />
                  {t('Ordering periods')}
                </>
              ) : available ? (
                <Plus size={20} />
              ) : (
                t('Not available')
              )}
            </span>
          </div>
        </div>
      )}
      <div className="product-info" id={`${cardId}-info`}>
        {!showImages && (!featured || appearance.signature.showHighlights) && (
          <ProductBadges product={product} />
        )}
        {!showImages && <ProductFoodTags product={product} />}
        <div>
          <h3 id={`${cardId}-name`}>{product.name}</h3>
          {catalog.settings.pricesEnabled && (
            <strong>{productPrice(product.price, catalog.settings.currency, locale)}</strong>
          )}
        </div>
        {catalog.promotions?.some(
          (p) =>
            p.showOnProducts &&
            p.valid &&
            !p.categoryIds?.includes(product.categoryId) &&
            promoMatchesProduct(p, product),
        ) && (
          <span className="guest-promo-badge">
            <TicketPercent size={15} />
            {t('Promo')}
          </span>
        )}
        {showDescriptions && <p>{product.description}</p>}
        {!showImages && (!available || timed) && (
          <span className="unavailable-label">
            {t(timed ? 'Outside ordering periods' : 'Not available')}
          </span>
        )}
      </div>
    </button>
  );
}
export function CategoryPromoBadge({
  catalog,
  categoryId,
}: {
  catalog: Catalog;
  categoryId: string;
}) {
  const { t } = useLocale();
  const offers = (catalog.promotions ?? []).filter(
    (p) => p.showOnProducts && p.valid && p.categoryIds?.includes(categoryId),
  );
  return offers.length ? (
    <span
      className="guest-promo-badge category-promo-badge"
      title={offers.map((p) => p.code).join(' · ')}
    >
      <TicketPercent size={15} />
      {t('Promo')}
    </span>
  ) : null;
}
export function SignaturePicks({
  catalog,
  category,
  search,
  locked,
  choose,
  tags = [],
}: {
  catalog: Catalog;
  category: string;
  search: string;
  locked: boolean;
  choose: (product: Product) => void;
  tags?: ProductTag[];
}) {
  const { locale } = useLocale();
  const value = catalog.settings.appearance.guest.signature;
  const products = catalog.products
    .filter(
      (p) =>
        p.signature &&
        p.available &&
        p.orderable !== false &&
        matchesProduct(p, category, search, tags, locale),
    )
    .sort((a, b) => a.sort - b.sort)
    .slice(0, value.maxItems);
  if (!value.enabled || !products.length) return null;
  const title = locale === 'en' ? value.titleEn || value.title : value.title;
  const text = locale === 'en' ? value.textEn || value.text : value.text;
  return (
    <section
      className={`signature-picks signature-${value.style} signature-layout-${value.layout} signature-${value.cardSize}`}
      style={{ '--signature-color': value.color } as CSSProperties}
      aria-label={title || 'Signature Picks'}
    >
      {(title || text || value.showIcon) && (
        <header>
          {value.showIcon && (
            <span className="signature-sparkle" aria-hidden="true">
              ✦
            </span>
          )}
          <div>
            {title && <h2>{title}</h2>}
            {text && <p>{text}</p>}
          </div>
        </header>
      )}
      <div className="signature-grid">
        {products.map((product) => (
          <GuestProductCard
            key={product.id}
            product={product}
            catalog={catalog}
            locked={locked}
            featured
            choose={choose}
          />
        ))}
      </div>
    </section>
  );
}
export function AvailabilityPeriods({
  value,
  timezone,
}: {
  value: Availability;
  timezone: string;
}) {
  const { locale, t } = useLocale();
  return (
    <div className="availability-periods">
      {value.map((slot, i) => (
        <div key={i}>
          <strong>{daysLabel(slot.days, locale)}</strong>
          <span>
            {slot.start}–{slot.end}
          </span>
          {slot.end < slot.start && <small>{t('Ends on the following day.')}</small>}
        </div>
      ))}
      <p className="hint">
        {t('Timezone')}: {timezone}
      </p>
    </div>
  );
}
export function OpeningCountdown({
  periods,
  additional,
  timezone,
}: {
  periods: Availability;
  additional?: Availability;
  timezone: string;
}) {
  const { t, locale } = useLocale(),
    [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const next = useMemo(
    () => nextAvailableAt(periods, timezone, new Date(now), additional),
    [periods, additional, timezone, Math.floor(now / 60000)],
  );
  if (!next) return <p>{t('These ordering periods do not overlap. Please ask the team.')}</p>;
  const seconds = Math.max(0, Math.ceil((next.getTime() - now) / 1000));
  if (!seconds) return <p>{t('Ordering opens now.')}</p>;
  const hours = Math.floor(seconds / 3600),
    minutes = Math.floor(seconds / 60) % 60;
  return (
    <p className="opening-countdown" aria-live="off">
      <span>{t('Opens in')}</span>
      <strong>
        {String(hours).padStart(2, '0')}:{String(minutes).padStart(2, '0')}:
        {String(seconds % 60).padStart(2, '0')}
      </strong>
      <small>
        {new Intl.DateTimeFormat(locale, {
          weekday: 'short',
          hour: '2-digit',
          minute: '2-digit',
          timeZone: timezone,
        }).format(next)}
      </small>
    </p>
  );
}
export function ProductAvailabilityDialog({
  product,
  catalog,
  close,
}: {
  product: Product;
  catalog: Catalog;
  close: () => void;
}) {
  const { t } = useLocale(),
    category = catalog.categories.find((category) => category.id === product.categoryId);
  return (
    <Modal title={product.name} onClose={close} className="availability-modal">
      <div className="availability-clock">
        <Clock size={30} />
      </div>
      <h3>{t('Available at these times')}</h3>
      <OpeningCountdown
        periods={product.availability ?? []}
        additional={category?.availability}
        timezone={catalog.settings.timezone}
      />
      {!!category?.availability?.length && (
        <section>
          <h4>{category.name}</h4>
          <AvailabilityPeriods value={category.availability} timezone={catalog.settings.timezone} />
        </section>
      )}
      {!!product.availability?.length && (
        <section>
          <h4>{product.name}</h4>
          <AvailabilityPeriods value={product.availability} timezone={catalog.settings.timezone} />
        </section>
      )}
      <button type="button" className="primary full" onClick={close}>
        {t('Got it')}
      </button>
    </Modal>
  );
}

/** Category colours retain readable text as their hover/selected shades intensify. */
export function categoryButtonStyle(color: string): CSSProperties {
  const channels = color
    .slice(1)
    .match(/../g)!
    .map((channel) => parseInt(channel, 16));
  return Object.fromEntries(
    [
      ['', 1],
      ['-hover', 0.92],
      ['-active', 0.86],
      ['-active-hover', 0.82],
    ].flatMap(([state, factor]) => {
      const shade =
        '#' +
        channels
          .map((channel) =>
            Math.round(channel * Number(factor))
              .toString(16)
              .padStart(2, '0'),
          )
          .join('');
      return [
        [`--category${state}-bg`, shade],
        [`--category${state}-ink`, contrastText(shade)],
      ];
    }),
  ) as CSSProperties;
}
