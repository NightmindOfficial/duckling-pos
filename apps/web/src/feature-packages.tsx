import { Monitor, ShoppingBag, Coins, Printer, Percent, TicketPercent, Scale } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { featurePackages, type Settings } from '@duckling/contracts';
import { Switch } from './components';
import { useLocale } from './i18n';

function Subpackage({
  icon: Icon,
  title,
  enabled,
  disabled,
  toggle,
  children,
}: {
  icon: LucideIcon;
  title: string;
  enabled: boolean;
  disabled?: boolean;
  toggle: (next: boolean) => void;
  children?: ReactNode;
}) {
  const { t } = useLocale();
  return (
    <section
      className={`subpackage ${enabled && !disabled ? 'is-enabled' : ''}`}
      aria-label={t(title)}
    >
      <header>
        <span className="subpackage-icon">
          <Icon size={20} />
        </span>
        <strong>{t(title)}</strong>
        <Switch label={t(title)} checked={enabled} disabled={disabled} change={toggle} />
      </header>
      <div className="subpackage-body">{children}</div>
    </section>
  );
}
export function FeaturePackages({
  value,
  change,
  configureDisplay,
  configurePromos,
}: {
  value: Settings;
  change: <K extends keyof Settings>(key: K, next: Settings[K]) => void;
  configureDisplay: () => void;
  configurePromos: () => void;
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
                <Icon size={23} />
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
              <div className="feature-package-options">
                <Subpackage
                  icon={Percent}
                  title="Automatic order-method discount"
                  enabled={value.takeawayDiscountEnabled}
                  disabled={!enabled || !value.pricesEnabled}
                  toggle={(next) => change('takeawayDiscountEnabled', next)}
                >
                  <p>{t('Automatically discount orders for one selected order method.')}</p>
                  {value.takeawayDiscountEnabled && (
                    <div className="feature-package-fields">
                      <label>
                        {t('Discounted order method')}
                        <select
                          value={value.methodDiscountMode ?? 'takeaway'}
                          disabled={!enabled || !value.pricesEnabled}
                          onChange={(e) =>
                            change('methodDiscountMode', e.target.value as 'dine-in' | 'takeaway')
                          }
                        >
                          <option value="takeaway">{t('To take away')}</option>
                          <option value="dine-in">{t('For here')}</option>
                        </select>
                      </label>
                      <label>
                        {t('Order-method discount')} (%)
                        <input
                          type="number"
                          min={0.01}
                          max={100}
                          step={0.01}
                          disabled={!enabled || !value.pricesEnabled}
                          value={value.takeawayDiscountPercent / 100}
                          onChange={(e) =>
                            change(
                              'takeawayDiscountPercent',
                              Math.round(Number(e.target.value) * 100),
                            )
                          }
                        />
                      </label>
                    </div>
                  )}
                  {!value.pricesEnabled && (
                    <p className="hint">{t('Requires the Prices package.')}</p>
                  )}
                </Subpackage>
              </div>
            )}
            {pack.id === 'prices' && (
              <div className="feature-package-options">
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
                <div className="subpackages">
                  <Subpackage
                    icon={Percent}
                    title="POS discounts"
                    enabled={value.discountsEnabled}
                    disabled={!enabled}
                    toggle={(next) => change('discountsEnabled', next)}
                  >
                    <p>
                      {t(
                        'Grant optional percentage or fixed discounts on orders or individual basket positions.',
                      )}
                    </p>
                  </Subpackage>
                  <Subpackage
                    icon={TicketPercent}
                    title="Promo codes"
                    enabled={value.promoCodesEnabled ?? false}
                    disabled={!enabled}
                    toggle={(next) => change('promoCodesEnabled', next)}
                  >
                    <p>
                      {t(
                        'Offer codes with limits, validity periods and product or invitation restrictions.',
                      )}
                    </p>
                    {enabled && value.promoCodesEnabled && (
                      <button type="button" className="secondary" onClick={configurePromos}>
                        {t('Manage promo codes')}
                      </button>
                    )}
                  </Subpackage>
                  <section className="subpackage is-coming-soon">
                    <header>
                      <span className="subpackage-icon">
                        <Scale size={20} />
                      </span>
                      <strong>{t('Taxes')}</strong>
                      <span className="feature-state">{t('Coming soon')}</span>
                    </header>
                    <div className="subpackage-body">
                      <p>{t('More tax settings within the Prices package.')}</p>
                    </div>
                  </section>
                </div>
              </div>
            )}
          </section>
        );
      })}
      <section className="feature-package is-coming-soon" aria-label={t('Receipt printing')}>
        <header className="feature-package-header">
          <span className="feature-package-icon">
            <Printer size={23} />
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
