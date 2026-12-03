import { useEffect, useRef } from 'react';
import { lockBodyScroll } from './scroll-lock';
import { ArrowRight } from 'lucide-react';
import type { Order, Settings } from '@duckling/contracts';
import { useBranding } from './branding';
import { useLocale } from './i18n';
import { pickupLabel } from './lib';
import { customCopy } from './custom-copy';
import { contrastText } from '@duckling/contracts/defaults';

export function OrderSuccess({
  order,
  continueToTracking,
  appearance,
  leaving = false,
}: {
  order: Order;
  appearance?: Settings['appearance']['tracker']['success'];
  leaving?: boolean;
  continueToTracking: () => void;
}) {
  const { t, locale } = useLocale(),
    branding = useBranding();
  const value = appearance ?? branding.appearance.tracker.success;
  const action = useRef(continueToTracking),
    button = useRef<HTMLButtonElement>(null);
  action.current = continueToTracking;
  useEffect(() => {
    const unlock = lockBodyScroll();
    const previousFocus = document.activeElement;
    button.current?.focus({ preventScroll: true });
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = setTimeout(() => action.current(), reduced ? 700 : value.durationSeconds * 1000);
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') action.current();
      if (event.key === 'Tab') {
        event.preventDefault();
        button.current?.focus();
      }
    };
    document.addEventListener('keydown', escape);
    return () => {
      clearTimeout(timer);
      unlock();
      document.removeEventListener('keydown', escape);
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected)
        previousFocus.focus({ preventScroll: true });
    };
  }, [value.durationSeconds]);
  return (
    <main
      className={`order-success success-${value.variant} success-bg-${value.background} ${leaving ? 'success-leaving' : ''}`}
      style={
        value.background === 'theme' ? { color: contrastText(branding.accentColor) } : undefined
      }
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-success-title"
      aria-describedby={value.showPickupCode ? 'order-success-code' : undefined}
    >
      {value.showLogo && (
        <div className="success-brand">
          {branding.smallLogo ? (
            <>
              <img src={branding.smallLogo} alt="" />
              <span>{branding.name}</span>
            </>
          ) : branding.logo ? (
            <img className="success-full-logo" src={branding.logo} alt={branding.name} />
          ) : (
            <span>{branding.name}</span>
          )}
        </div>
      )}
      <div className="success-composition">
        <div className="success-halo" aria-hidden="true" />
        {value.variant === 'coffee' ? (
          <svg className="success-cup" viewBox="0 0 240 240" fill="none" aria-hidden="true">
            <defs>
              <clipPath id="success-cup-mask">
                <path d="M56 98h124l-10 65c-5 30-92 30-98 0z" />
              </clipPath>
            </defs>
            <g clipPath="url(#success-cup-mask)">
              <g className="success-coffee-fill">
                <path d="M48 124q36-16 70 0t70 0v80H48z" fill="currentColor" opacity=".22" />
              </g>
            </g>
            <path
              className="success-cup-outline"
              pathLength="1"
              d="M56 98h124l-10 65c-5 30-92 30-98 0zM180 110h12c30 0 27 47-18 47M58 197h128"
              stroke="currentColor"
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <g
              className="success-steam"
              stroke="currentColor"
              strokeWidth="4"
              strokeLinecap="round"
            >
              <path d="M92 80c-14-18 13-21 0-40" />
              <path d="M118 74c-14-18 13-21 0-40" />
              <path d="M144 80c-14-18 13-21 0-40" />
            </g>
            <g className="success-bean bean-one">
              <ellipse cx="34" cy="61" rx="8" ry="13" fill="currentColor" />
              <path d="m36 49-4 23" stroke="var(--success-background)" strokeWidth="2" />
            </g>
            <g className="success-bean bean-two">
              <ellipse cx="202" cy="55" rx="8" ry="13" fill="currentColor" />
              <path d="m204 43-4 23" stroke="var(--success-background)" strokeWidth="2" />
            </g>
            <g className="success-bean bean-three">
              <ellipse cx="198" cy="187" rx="8" ry="13" fill="currentColor" />
              <path d="m200 175-4 23" stroke="var(--success-background)" strokeWidth="2" />
            </g>
            <circle className="success-check-disc" cx="166" cy="168" r="29" fill="currentColor" />
            <path
              className="success-check"
              pathLength="1"
              d="m153 168 9 9 18-21"
              stroke="var(--success-background)"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        ) : value.variant === 'ticket' ? (
          <svg className="success-ticket" viewBox="0 0 240 240" fill="none" aria-hidden="true">
            <g className="success-ticket-paper">
              <path
                d="M65 35h110v162l-11-8-11 8-11-8-11 8-11-8-11 8-11-8-11 8-11-8-11 8z"
                stroke="currentColor"
                strokeWidth="5"
                fill="currentColor"
                fillOpacity=".08"
              />
              <path
                d="M88 66h64M88 84h45M88 103h64"
                stroke="currentColor"
                opacity=".5"
                strokeWidth="5"
                strokeLinecap="round"
              />
            </g>
            <g className="success-ticket-stamp">
              <circle
                cx="144"
                cy="148"
                r="34"
                fill="var(--success-background)"
                stroke="currentColor"
                strokeWidth="5"
              />
              <path
                d="m128 148 11 11 22-25"
                stroke="currentColor"
                strokeWidth="6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          </svg>
        ) : (
          <svg className="success-celebration" viewBox="0 0 240 240" fill="none" aria-hidden="true">
            <circle
              className="success-burst-ring"
              cx="120"
              cy="120"
              r="76"
              stroke="currentColor"
              strokeWidth="2"
              strokeDasharray="3 15"
              opacity=".5"
            />
            <g
              className="success-burst-rays"
              stroke="currentColor"
              strokeWidth="5"
              strokeLinecap="round"
            >
              <path d="M120 18v15M120 207v15M18 120h15M207 120h15M48 48l11 11M181 181l11 11M48 192l11-11M181 59l11-11" />
            </g>
            <circle
              className="success-burst-disc"
              cx="120"
              cy="120"
              r="53"
              fill="currentColor"
              fillOpacity=".12"
            />
            <path
              className="success-check"
              pathLength="1"
              d="m92 120 20 20 39-44"
              stroke="currentColor"
              strokeWidth="9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </div>
      <div className="success-copy">
        <p className="success-overline">{t('Order sent')}</p>
        <h1 id="order-success-title">{customCopy(value, 'title', locale)}</h1>
        <p>{customCopy(value, 'text', locale)}</p>
        {value.showPickupCode && (
          <strong className="success-code" id="order-success-code">
            {pickupLabel(order)}
          </strong>
        )}
      </div>
      <button ref={button} className="success-continue" onClick={continueToTracking}>
        {customCopy(value, 'continueLabel', locale)}
        <ArrowRight size={20} />
      </button>
    </main>
  );
}
