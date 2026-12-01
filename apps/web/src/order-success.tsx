import { useEffect, useRef } from 'react';
import { ArrowRight } from 'lucide-react';
import type { Order } from '@duckling/contracts';
import { useBranding } from './branding';
import { useLocale } from './i18n';
import { pickupLabel } from './lib';

export function OrderSuccess({
  order,
  continueToTracking,
}: {
  order: Order;
  continueToTracking: () => void;
}) {
  const { t } = useLocale(),
    branding = useBranding();
  const action = useRef(continueToTracking),
    button = useRef<HTMLButtonElement>(null);
  action.current = continueToTracking;
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    button.current?.focus({ preventScroll: true });
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = setTimeout(() => action.current(), reduced ? 700 : 2500);
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') action.current();
    };
    document.addEventListener('keydown', escape);
    return () => {
      clearTimeout(timer);
      document.body.style.overflow = before;
      document.removeEventListener('keydown', escape);
    };
  }, []);
  return (
    <main
      className="order-success"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-success-title"
      aria-describedby="order-success-code"
    >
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
      <div className="success-composition">
        <div className="success-halo" aria-hidden="true" />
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
          <g className="success-steam" stroke="currentColor" strokeWidth="4" strokeLinecap="round">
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
      </div>
      <div className="success-copy">
        <p className="success-overline">{t('Order sent')}</p>
        <h1 id="order-success-title">{t('Good things are brewing.')}</h1>
        <p>{t('Your order is on its way to the team.')}</p>
        <strong className="success-code" id="order-success-code">
          {pickupLabel(order)}
        </strong>
      </div>
      <button ref={button} className="success-continue" onClick={continueToTracking}>
        {t('Continue to live status')}
        <ArrowRight size={20} />
      </button>
    </main>
  );
}
