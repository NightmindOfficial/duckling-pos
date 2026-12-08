import { useResource, api } from './lib';
import { useLocale } from './i18n';
export function PreparationReference({ apply }: { apply: (seconds: number) => void }) {
  const { t, locale } = useLocale();
  const resource = useResource(() =>
    api.request<{ seconds: number | null; samples: number }>('/admin/preparation-reference'),
  );
  const { seconds, samples } = resource.data ?? { seconds: null, samples: 0 };
  return (
    <section className="preparation-reference">
      <strong>{t('Measured average preparation time')}</strong>
      <p>
        {seconds === null
          ? t('No completed preparation times recorded yet.')
          : `${(seconds / 60).toLocaleString(locale, { maximumFractionDigits: 1 })} ${t('minutes')} · ${samples} ${t('Orders')}`}
      </p>
      <p className="hint">
        {t(
          'From preparation start to ready, across all recorded orders. Complex orders and workload also affect this average.',
        )}
      </p>
      <button
        className="secondary"
        type="button"
        disabled={seconds === null}
        onClick={() => seconds !== null && apply(Math.min(7200, Math.max(5, Math.round(seconds))))}
      >
        {t('Use as target service time')}
      </button>
    </section>
  );
}
