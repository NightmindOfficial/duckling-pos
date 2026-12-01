import type { Product, ProductTag } from '@duckling/contracts';
import {
  canMatchProductTags,
  possibleProductTags,
  productTagDefinitions,
} from '@duckling/contracts';
import { tagIcons } from './food-information';
import { useLocale } from './i18n';
export function matchesProduct(
  product: Product,
  category: string,
  search: string,
  tags: ProductTag[],
  locale = 'de',
) {
  return (
    !product.archived &&
    (category === 'all' || product.categoryId === category) &&
    `${product.name} ${product.description}`
      .toLocaleLowerCase(locale)
      .includes(search.trim().toLocaleLowerCase(locale)) &&
    canMatchProductTags(product, tags)
  );
}
export function ProductFilters({
  products,
  value,
  change,
}: {
  products: Product[];
  value: ProductTag[];
  change: (value: ProductTag[]) => void;
}) {
  const { t, locale } = useLocale();
  const choices = productTagDefinitions.filter(
    (tag) =>
      products.some(
        (p) => !p.archived && (p.tags?.includes(tag.id) || possibleProductTags(p).includes(tag.id)),
      ) || value.includes(tag.id),
  );
  if (!choices.length) return null;
  return (
    <details className="product-filters" aria-label={t('Product properties')}>
      <summary>
        {t('Filter by properties')}
        {!!value.length && <span className="filter-count">{value.length}</span>}
      </summary>
      <div>
        {choices.map((tag) => {
          const Icon = tagIcons[tag.id];
          return (
            <button
              type="button"
              className={`food-tag food-tag-${tag.id} ${value.includes(tag.id) ? 'selected' : ''}`}
              aria-pressed={value.includes(tag.id)}
              key={tag.id}
              onClick={() =>
                change(
                  value.includes(tag.id) ? value.filter((id) => id !== tag.id) : [...value, tag.id],
                )
              }
            >
              <Icon size={16} />
              {locale === 'en' ? tag.en : tag.de}
            </button>
          );
        })}
        {!!value.length && (
          <button type="button" className="text-button" onClick={() => change([])}>
            {t('Clear property filters')}
          </button>
        )}
      </div>
      {value.length > 1 && <small>{t('Products must match all selected properties.')}</small>}
    </details>
  );
}
