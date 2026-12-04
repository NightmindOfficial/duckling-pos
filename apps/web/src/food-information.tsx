import {
  possibleProductTags,
  productTagDefinitions,
  legacyProductTagDefinitions,
  type FoodTag,
  type Product,
  type ProductTag,
} from '@duckling/contracts';
import { useLocale } from './i18n';
import {
  Coffee,
  WheatOff,
  MilkOff,
  Wine,
  WineOff,
  FlaskConical,
  Leaf,
  Sprout,
  Flame,
  BadgeCheck,
} from 'lucide-react';
export const tagIcons = {
  'caffeine-free': Coffee,
  'gluten-free': WheatOff,
  'lactose-free': MilkOff,
  'contains-alcohol': Wine,
  'alcohol-free': WineOff,
  quinine: FlaskConical,
  vegetarian: Leaf,
  vegan: Sprout,
  spicy: Flame,
  organic: BadgeCheck,
};

export function FoodLegend({ products }: { products: Product[] }) {
  const { t } = useLocale();
  const tags = [
    ...new Set(
      products.flatMap((product) => [...(product.tags ?? []), ...possibleProductTags(product)]),
    ),
  ];
  if (!tags.length) return null;
  return (
    <aside className="food-legend" aria-label={t('Product property legend')}>
      <FoodTags tags={tags} />
      <small>{t('Dashed icons: this property is possible with an option.')}</small>
    </aside>
  );
}

export function ProductFoodTags({ product }: { product: Product }) {
  const possibleTags = possibleProductTags(product);
  return <FoodTags tags={[...(product.tags ?? []), ...possibleTags]} possibleTags={possibleTags} />;
}

export function FoodTags({
  tags = [],
  possible = false,
  possibleTags = [],
}: {
  tags?: FoodTag[];
  possible?: boolean;
  possibleTags?: FoodTag[];
}) {
  const { locale, t } = useLocale();
  if (!tags.length) return null;
  return (
    <div className="food-tags product-detail-tags">
      {tags.map((id) => {
        const isPossible = possible || possibleTags.includes(id);
        const entry = [...productTagDefinitions, ...legacyProductTagDefinitions].find(
          (entry) => entry.id === id,
        );
        const Icon = tagIcons[id];
        return (
          entry && (
            <span
              className={`food-tag food-tag-${id}${isPossible ? ' food-tag-possible' : ''}`}
              key={id}
              title={`${locale === 'en' ? entry.en : entry.de}${isPossible ? ` ${t('possible')}` : ''}`}
              aria-label={`${locale === 'en' ? entry.en : entry.de}${isPossible ? ` ${t('possible')}` : ''}`}
            >
              <Icon size={13} aria-hidden="true" />
              <span className="food-tag-copy">
                {locale === 'en' ? entry.en : entry.de}
                {isPossible && ` ${t('possible')}`}
              </span>
            </span>
          )
        );
      })}
    </div>
  );
}
export function FoodInformationEditor({
  value,
  onChange,
}: {
  value: { tags?: ProductTag[] };
  onChange: (value: { tags: ProductTag[] }) => void;
}) {
  const { t } = useLocale();
  return (
    <div className="product-tag-editor">
      <p className="hint">{t('Select the tags that apply to this product or option.')}</p>
      <div className="tag-choice-grid">
        {productTagDefinitions.map((entry) => (
          <label
            className={`tag-choice ${value.tags?.includes(entry.id) ? 'selected' : ''}`}
            key={entry.id}
          >
            <input
              type="checkbox"
              checked={value.tags?.includes(entry.id) ?? false}
              onChange={(e) =>
                onChange({
                  tags: e.target.checked
                    ? [...(value.tags ?? []), entry.id]
                    : (value.tags ?? []).filter((id) => id !== entry.id),
                })
              }
            />
            <FoodTags tags={[entry.id]} />
          </label>
        ))}
      </div>
    </div>
  );
}
