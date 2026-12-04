import type { Order } from '@duckling/contracts';
import { money } from './lib';
import { useLocale } from './i18n';
export function DiscountLines({ order }: { order: Order }) {
  const { t, locale } = useLocale();
  const rows = [
    ...order.items.flatMap((item) =>
      item.discount
        ? [
            {
              ...item.discount,
              description: [item.name, item.discount.description || t('Discount')].join(' · '),
            },
          ]
        : [],
    ),
    ...(order.discounts ?? []),
  ];
  return (
    <>
      {rows
        .filter((row) => row.amount > 0)
        .map((row, i) => (
          <div className="discount-line" key={i}>
            <span>
              {row.source === 'takeaway'
                ? t('Takeaway discount')
                : row.description || t('Order discount')}
              {row.type === 'percent' && <small> ({row.value / 100} %)</small>}
            </span>
            <strong>− {money(row.amount, order.currency, locale)}</strong>
          </div>
        ))}
    </>
  );
}
