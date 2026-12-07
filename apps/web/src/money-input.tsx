import { useEffect, useRef, useState } from 'react';
import { currencyScale } from './lib';
import { useLocale } from './i18n';

/** Keep the editing text separate from minor units so '-' and '1,' remain typeable. */
export function MoneyInput({
  value,
  change,
  currency,
  allowNegative = false,
  label,
  maximum = 100000,
}: {
  value: number;
  change: (value: number) => void;
  currency: string;
  allowNegative?: boolean;
  label: string;
  maximum?: number;
}) {
  const { locale, t } = useLocale();
  const scale = currencyScale(currency),
    digits = Math.log10(scale);
  const format = (amount: number) =>
    new Intl.NumberFormat(locale, {
      useGrouping: false,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(amount / scale);
  const [text, setText] = useState(() => format(value));
  const emitted = useRef(value),
    input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (value !== emitted.current) {
      emitted.current = value;
      setText(format(value));
    }
  }, [value, locale, currency]);
  const update = (next: string) => {
    if (!(allowNegative ? /^-?\d*(?:[.,]\d*)?$/ : /^\d*(?:[.,]\d*)?$/).test(next)) return;
    const fraction = next.split(/[.,]/)[1];
    if (fraction !== undefined && (digits === 0 || fraction.length > digits)) return;
    const number = Number(next.replace(',', '.'));
    if (Number.isFinite(number) && Math.abs(Math.round(number * scale)) > maximum) return;
    setText(next);
    if (next === '' || next === '-' || next === '.' || next === ',') return;
    if (Number.isFinite(number)) {
      emitted.current = Math.round(number * scale);
      change(emitted.current);
    }
  };
  return (
    <div className="money-input">
      {allowNegative && (
        <button
          type="button"
          className={`price-sign ${text.startsWith('-') ? 'negative' : ''}`}
          aria-label={t('Change price sign')}
          title={t('Change price sign')}
          onClick={() => {
            update(text.startsWith('-') ? text.slice(1) : '-' + text);
            input.current?.focus();
          }}
        >
          ±
        </button>
      )}
      <input
        ref={input}
        type="text"
        inputMode="decimal"
        aria-label={label}
        autoComplete="off"
        value={text}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => update(event.target.value)}
        onBlur={() => {
          const number = Number(text.replace(',', '.'));
          const amount = Number.isFinite(number) ? Math.round(number * scale) : 0;
          emitted.current = amount;
          change(amount);
          setText(format(amount));
        }}
      />
      <span aria-hidden="true">{currency}</span>
    </div>
  );
}
