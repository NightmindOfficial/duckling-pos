import { Monitor, ShoppingBag, Coins, Printer } from 'lucide-react';
import { featurePackages, type Settings } from '@duckling/contracts';
import { Switch } from './components';
import { useLocale } from './i18n';

export function FeaturePackages({
  value,
  change,
  configureDisplay,
}: {
  value: Settings;
  change: <K extends keyof Settings>(key: K, next: Settings[K]) => void;
  configureDisplay: () => void;
}) {
  const { t } = useLocale();
  const icons = { 'pickup-display': Monitor, 'order-methods': ShoppingBag, prices: Coins };
  return (
    <div className="feature-packages">
      <p className="feature-packages-intro">
        {t('Enable only the workflows your café needs. More packages can be added here later.')}
      </p>
      {featurePackages.map((pack) => {
        const Icon = icons[pack.id],
          enabled = value[pack.setting];
        return (
          <section
            className={`feature-package ${enabled ? 'is-enabled' : 'is-disabled'}`}
            key={pack.id}
            aria-label={t(pack.name)}
          >
            <header className="feature-package-header">
              <span className="feature-package-icon">
                <Icon size={23} aria-hidden="true" />
              </span>
              <div>
                <h3>{t(pack.name)}</h3>
                <span className="feature-state">{t(enabled ? 'Enabled' : 'Disabled')}</span>
              </div>
              <Switch
                label={t(pack.name)}
                checked={enabled}
                change={(next) => change(pack.setting, next)}
              />
            </header>
            <p className="feature-package-description">{t(pack.description)}</p>
            {pack.id === 'pickup-display' && (
              <div className="feature-package-options">
                {enabled ? (
                  <button type="button" className="secondary" onClick={configureDisplay}>
                    {t('Configure pickup display')}
                  </button>
                ) : (
                  <p className="hint">
                    {t('Enable this package to configure the pickup display.')}
                  </p>
                )}
              </div>
            )}
            {pack.id === 'order-methods' && (
              <fieldset className="feature-package-options" disabled={!enabled}>
                <label className="setting-toggle">
                  <span>{t('Automatic takeaway discount')}</span>
                  <Switch
                    label={t('Automatic takeaway discount')}
                    checked={value.takeawayDiscountEnabled}
                    disabled={!value.pricesEnabled || !enabled}
                    change={(next) => change('takeawayDiscountEnabled', next)}
                  />
                </label>
                <div className="feature-package-fields">
                  <label>
                    {t('Takeaway discount')} (%)
                    <input
                      type="number"
                      min={0.01}
                      max={100}
                      step={0.01}
                      disabled={!value.pricesEnabled || !enabled || !value.takeawayDiscountEnabled}
                      value={value.takeawayDiscountPercent / 100}
                      onChange={(e) =>
                        change('takeawayDiscountPercent', Math.round(Number(e.target.value) * 100))
                      }
                    />
                  </label>
                </div>
                {!value.pricesEnabled && (
                  <p className="hint">{t('Requires the Prices package.')}</p>
                )}
              </fieldset>
            )}
            {pack.id === 'prices' && (
              <fieldset className="feature-package-options">
                <div className="feature-package-fields">
                  <label>
                    {t('Currency')}
                    <input
                      required
                      maxLength={3}
                      pattern="[A-Z]{3}"
                      value={value.currency}
                      onChange={(e) => change('currency', e.target.value.toUpperCase())}
                    />
                  </label>
                </div>
                <label className="setting-toggle">
                  <span>{t('POS discounts')}</span>
                  <Switch
                    label={t('POS discounts')}
                    checked={value.discountsEnabled}
                    disabled={!enabled}
                    change={(next) => change('discountsEnabled', next)}
                  />
                </label>
                <p className="hint">
                  {t(
                    'Grant optional percentage or fixed discounts on orders or individual basket positions.',
                  )}
                </p>
                <div className="package-coming-soon">
                  <div>
                    <strong>{t('Taxes')}</strong>
                    <span>{t('Coming soon')}</span>
                  </div>
                  <p>{t('More tax settings within the Prices package.')}</p>
                </div>
              </fieldset>
            )}
          </section>
        );
      })}
      <section className="feature-package is-coming-soon" aria-label={t('Receipt printing')}>
        <header className="feature-package-header">
          <span className="feature-package-icon">
            <Printer size={23} aria-hidden="true" />
          </span>
          <div>
            <h3>{t('Receipt printing')}</h3>
            <span className="feature-state">{t('Coming soon')}</span>
          </div>
          <Switch label={t('Receipt printing')} checked={false} disabled change={() => {}} />
        </header>
        <p className="feature-package-description">{t('Connect physical receipt printers.')}</p>
      </section>
    </div>
  );
}
