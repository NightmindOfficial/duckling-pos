import { useId, useState } from 'react';
import {
  promoProblemText,
  promoCombinationMessage,
  type Catalog,
  type PromoProblem,
  type Checkout,
  type PromoSnapshot,
} from '@duckling/contracts';
import { ApiError } from '@duckling/contracts/client';
import { api, errorMessage } from './lib';
import { ErrorBox } from './components';
import { useLocale } from './i18n';

export function PromoCodeField({
  input,
  codes,
  promos,
  catalog,
  subtotal,
  problems,
  change,
  disabled = false,
}: {
  input: Checkout;
  codes: string[];
  promos: PromoSnapshot[];
  catalog: Catalog;
  subtotal: number;
  problems: PromoProblem[];
  change: (codes: string[], promos: PromoSnapshot[]) => void;
  disabled?: boolean;
}) {
  const { t, locale } = useLocale(),
    id = useId();
  const [text, setText] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  return (
    <section className="promo-code-field">
      <label htmlFor={id}>{t('Promo code')}</label>
      <div>
        <input
          id={id}
          value={text}
          maxLength={40}
          disabled={disabled || busy}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          placeholder={t('Enter code')}
          onChange={(e) => setText(e.target.value.toUpperCase())}
        />
        <button
          type="button"
          className="secondary"
          disabled={
            disabled || busy || !text.trim() || codes.includes(text.trim()) || codes.length >= 20
          }
          onClick={async () => {
            setBusy(true);
            setError('');
            try {
              const result = await api.request<{ promos: PromoSnapshot[] }>('/promotions/quote', {
                method: 'POST',
                body: JSON.stringify({
                  ...input,
                  promoCode: undefined,
                  promoCodes: [...codes, text.trim()],
                }),
              });
              change(
                result.promos.map((p) => p.code),
                result.promos,
              );
              setText('');
            } catch (e) {
              setError(
                e instanceof ApiError &&
                  e.code === 'PROMO_COMBINATION' &&
                  typeof e.details?.blockingCode === 'string'
                  ? promoCombinationMessage(e.details.blockingCode, locale) +
                      ' ' +
                      t('Your existing codes stay selected.')
                  : errorMessage(e),
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          {t(busy ? 'Checking…' : 'Apply')}
        </button>
      </div>
      {codes.map((code) => {
        const offer = promos.find((p) => p.code === code),
          problem = problems.find((p) => p.code === code);
        const minimumPending =
          !!offer &&
          !['free', 'products'].includes(problem?.kind ?? '') &&
          subtotal < offer.minimum;
        const minimumText =
          offer && minimumPending
            ? promoProblemText(
                {
                  code,
                  kind: 'minimum',
                  reason: '',
                  minimum: offer.minimum,
                  missing: offer.minimum - subtotal,
                },
                catalog.settings.currency,
                locale,
              )
            : '';
        const warning = [
          minimumText,
          problem && problem.kind !== 'minimum'
            ? problem.kind === 'combination'
              ? promoProblemText(problem, catalog.settings.currency, locale)
              : t(problem.reason)
            : '',
        ]
          .filter(Boolean)
          .join(' ');
        return (
          <article
            className={`promo-applied ${problem ? 'promo-waiting' : 'promo-active'}`}
            key={code}
          >
            <div className="promo-applied-heading">
              <span>
                <strong>{code}</strong>
                {offer?.automatic && (
                  <small className="promo-auto-label">{t('Automatically applied')}</small>
                )}
              </span>
              {!offer?.automatic && (
                <button
                  type="button"
                  className="text-button"
                  disabled={disabled || busy}
                  onClick={() => {
                    const retained = promos.filter((p) => p.code !== code);
                    change(
                      codes.filter((c) => c !== code),
                      retained,
                    );
                    setError('');
                  }}
                >
                  {t('Remove')}
                </button>
              )}
            </div>
            {(problem || minimumPending) && (
              <div className="promo-condition" role="status">
                <p>{warning}</p>
                {minimumPending && (
                  <div
                    className="promo-progress"
                    role="progressbar"
                    aria-label={`${code}: ${t('Minimum order value')}`}
                    aria-valuenow={Math.min(subtotal, offer?.minimum ?? 0)}
                    aria-valuemin={0}
                    aria-valuemax={offer?.minimum || 1}
                    aria-valuetext={warning}
                  >
                    <span
                      style={{
                        width: `${Math.min(100, (subtotal / (offer?.minimum || 1)) * 100)}%`,
                      }}
                    />
                  </div>
                )}
                {problem?.kind === 'products' && (
                  <p>
                    {[
                      ...(offer?.categoryIds ?? []).map(
                        (id) => catalog.categories.find((c) => c.id === id)?.name,
                      ),
                      ...(offer?.productIds ?? [])
                        .map((id) => catalog.products.find((p) => p.id === id)?.name)
                        .filter(Boolean),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
                {problem?.kind === 'method' && (
                  <small>
                    {t('The code stays selected and has no effect for the other order method.')}
                  </small>
                )}
              </div>
            )}
          </article>
        );
      })}
      {codes.length > 1 && (
        <p className="hint">
          {t('Codes apply in the displayed order. Automatic codes stay selected.')}
        </p>
      )}
      <ErrorBox message={error} />
    </section>
  );
}
