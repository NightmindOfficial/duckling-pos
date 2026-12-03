import { normalizeProductQuantityLimits, type ProductInput } from '@duckling/contracts';
import { Switch } from './components';
import { useLocale } from './i18n';

type Limits = NonNullable<ProductInput['quantityLimits']>;
export const defaultQuantityLimits: Limits = {
  maximum: null,
  perServiceMode: false,
  dineIn: null,
  takeaway: null,
};

export function ProductQuantitySettings({
  value: storedValue = defaultQuantityLimits,
  methodsEnabled,
  serviceModes,
  change,
}: {
  value?: Limits;
  methodsEnabled: boolean;
  serviceModes?: ProductInput['serviceModes'];
  change: (value: Limits) => void;
}) {
  const { t } = useLocale();
  const value = normalizeProductQuantityLimits(
    { quantityLimits: storedValue, serviceModes },
    methodsEnabled,
  ).quantityLimits;
  const row = (key: 'maximum' | 'dineIn' | 'takeaway', label: string) => (
    <div className="product-limit-row" key={key}>
      <label className="setting-toggle">
        <span>{t(label)}</span>
        <Switch
          label={t(label)}
          checked={value[key] !== null}
          change={(enabled) => change({ ...value, [key]: enabled ? 1 : null })}
        />
      </label>
      {value[key] !== null ? (
        <label className="product-limit-number">
          {t('Maximum quantity')}
          <input
            type="number"
            min={1}
            max={1000}
            step={1}
            value={value[key]}
            aria-label={`${t('Maximum quantity')} · ${t(label)}`}
            onChange={(e) =>
              change({ ...value, [key]: e.target.value === '' ? 0 : Number(e.target.value) })
            }
          />
        </label>
      ) : (
        <span className="muted">{t('No quantity limit')}</span>
      )}
    </div>
  );
  return (
    <section className="product-quantity-settings" aria-label={t('Quantity limits')}>
      <h3>{t('Quantity limits')}</h3>
      <p>{t('Count all configurations and later additions together, per product and order.')}</p>
      {row('maximum', 'General limit')}
      {methodsEnabled && serviceModes?.length !== 1 && (
        <>
          <label className="setting-toggle">
            <span>{t('Separate limits by order method')}</span>
            <Switch
              label={t('Separate limits by order method')}
              checked={value.perServiceMode}
              change={(perServiceMode) => change({ ...value, perServiceMode })}
            />
          </label>
          {value.perServiceMode && (
            <>
              <p className="muted">
                {t(
                  'Method limits replace the general limit. A disabled method limit means unlimited. The general limit applies when the order methods package is off.',
                )}
              </p>
              {(!serviceModes?.length || serviceModes.includes('dine-in')) &&
                row('dineIn', 'For here')}
              {(!serviceModes?.length || serviceModes.includes('takeaway')) &&
                row('takeaway', 'To take away')}
            </>
          )}
        </>
      )}
    </section>
  );
}
