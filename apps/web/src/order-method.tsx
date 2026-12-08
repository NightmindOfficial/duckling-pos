import { useId } from 'react';
import { Check, Coffee, ShoppingBag } from 'lucide-react';
import { useLocale } from './i18n';
import type { ServiceMode } from '@duckling/contracts';
export function ServiceModeBadge({ modes }: { modes?: ServiceMode[] }) {
  const { t } = useLocale();
  if (modes?.length !== 1) return null;
  const takeaway = modes[0] === 'takeaway',
    Icon = takeaway ? ShoppingBag : Coffee;
  return (
    <span className="service-mode-badge">
      <Icon size={15} aria-hidden="true" />
      {t(takeaway ? 'Takeaway only' : 'For here only')}
    </span>
  );
}
export function OrderMethod({
  value,
  change,
  disabled = false,
  available = ['dine-in', 'takeaway'],
}: {
  value?: 'dine-in' | 'takeaway';
  change: (value: 'dine-in' | 'takeaway') => void;
  disabled?: boolean;
  available?: ServiceMode[];
}) {
  const { t } = useLocale();
  const name = useId();
  return (
    <fieldset className="order-method" disabled={disabled}>
      <legend>{t('Order method')}</legend>
      <div>
        {(['dine-in', 'takeaway'] as const).map((id) => {
          const Icon = id === 'dine-in' ? Coffee : ShoppingBag;
          return (
            <label
              className={`${value === id ? 'selected' : ''} ${!available.includes(id) ? 'method-disabled' : ''}`}
              key={id}
            >
              <input
                type="radio"
                name={name}
                value={id}
                checked={value === id}
                disabled={!available.includes(id)}
                onChange={() => change(id)}
                required
              />
              <span className="method-option-icon">
                <Icon size={24} aria-hidden="true" />
              </span>
              <span className="method-option-label">
                {t(id === 'dine-in' ? 'For here' : 'To take away')}
              </span>
              <Check className="method-option-check" size={17} aria-hidden="true" />
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
