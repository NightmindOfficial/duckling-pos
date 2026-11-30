import { useEffect, useRef, useState, type ReactNode } from 'react';
import { X, Globe, ArrowUpRight, Coffee } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLocale } from './i18n';
import { statusKeys } from './lib';
import { VERSION } from '@duckling/contracts/version';
import { useBranding } from './branding';
import { daysLabel } from './schedule';

export function Duck({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <path
        d="M31 22c0 9-6 13-14 12C7 33 4 26 6 19c3 4 6 5 9 4-3-3-4-6-3-10 1-6 9-8 13-3 2 3 1 7 0 10l6 2Z"
        fill="currentColor"
      />
      <path d="m25 12 9 4-9 3" fill="#dcb454" />
      <circle cx="21" cy="12" r="1.5" fill="#faf7ef" />
    </svg>
  );
}
export function Brand({ small = false }: { small?: boolean }) {
  const settings = useBranding();
  const logo = small ? settings.smallLogo || settings.logo : settings.logo;
  return (
    <Link className={`brand ${logo && !small ? 'brand-with-full-logo' : ''}`} to="/">
      {logo ? (
        <img className="brand-logo" src={logo} alt={settings.name} />
      ) : (
        <Coffee size={34} aria-hidden="true" />
      )}
      {(!logo || small) && (
        <span>
          {settings.name}
          {!small && settings.subtitle && <small>{settings.subtitle}</small>}
        </span>
      )}
    </Link>
  );
}
export function Language() {
  const { locale, setLocale } = useLocale();
  return (
    <button
      className="language"
      onClick={() => setLocale(locale === 'de' ? 'en' : 'de')}
      aria-label="Switch language"
    >
      <Globe size={16} />
      {locale.toUpperCase()}
    </button>
  );
}
export function Connection({ live }: { live: boolean }) {
  const { t } = useLocale();
  return (
    <span className={`connection ${live ? 'online' : ''}`} role="status">
      <i />
      {t(live ? 'Live' : 'Reconnecting…')}
    </span>
  );
}
export function Status({ status }: { status: string }) {
  const { t } = useLocale();
  const settings = useBranding();
  return (
    <span className={`status status-${status}`}>
      {t(
        status === 'accepted' && !settings.detailedPreparation
          ? 'In preparation'
          : (statusKeys[status] ?? status),
      )}
    </span>
  );
}
export function ErrorBox({ message, children }: { message: string; children?: ReactNode }) {
  const { t } = useLocale();
  return message ? (
    <div className="error-box" role="alert">
      {t(message)}
      {children}
    </div>
  ) : null;
}
export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const close = useRef(onClose),
    panel = useRef<HTMLElement>(null);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const esc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close.current();
    };
    document.addEventListener('keydown', esc);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', esc);
      document.body.style.overflow = overflow;
      before?.focus();
    };
  }, []);
  return (
    <div
      className="modal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        ref={panel}
        tabIndex={-1}
        onKeyDown={(event) => {
          if (event.key !== 'Tab') return;
          const items = event.currentTarget.querySelectorAll<HTMLElement>(
            'button:not(:disabled),input,select,textarea,a[href]',
          );
          const first = items[0],
            last = items[items.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }}
      >
        <header>
          <h2>{title}</h2>
          <button className="icon-button" onClick={onClose} aria-label="Close">
            <X />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
export function DrinkArt({ name, color, image }: { name: string; color: string; image?: string }) {
  if (image) return <img className="product-photo" src={image} alt="" />;
  const pastry = /croissant/i.test(name),
    matcha = /matcha/i.test(name),
    espresso = /espresso|americano/i.test(name);
  return (
    <div className="drink-art" style={{ backgroundColor: color }} aria-hidden="true">
      <svg viewBox="0 0 240 180">
        <ellipse cx="123" cy="150" rx="66" ry="10" fill="#483326" opacity=".1" />
        {pastry ? (
          <g transform="translate(30 45) rotate(-8 90 50)">
            <path
              d="M15 60C10 25 48 9 90 12c43 2 80 30 75 58l-31-15c-21 15-44 19-69 1L35 76Z"
              fill="#ae702c"
            />
            <path
              d="m64 15 18 44m16-45 4 49m23-39-6 34M41 27l20 29m88-12-17 16"
              stroke="#f4cc83"
              strokeWidth="13"
              strokeLinecap="round"
            />
          </g>
        ) : (
          <>
            <ellipse cx="112" cy="141" rx="64" ry="11" fill="#ece9df" />
            <path
              d="M155 65h12c33 0 31 49-4 49h-12"
              fill="none"
              stroke="#f8f6ec"
              strokeWidth="13"
            />
            <path d="m58 60 8 65c2 15 79 15 82 0l9-65Z" fill="#f8f6ec" />
            <ellipse cx="107" cy="60" rx="50" ry="13" fill="#e9e4d9" />
            <ellipse
              cx="107"
              cy="61"
              rx="42"
              ry="9"
              fill={matcha ? '#748e51' : espresso ? '#553729' : '#b88252'}
            />
            {!espresso && (
              <path
                d="M92 59c-6-9 12-9 15-2 3-7 21-7 15 2l-15 7Z"
                fill={matcha ? '#dce6bf' : '#fff0d7'}
              />
            )}
            <path
              d="M87 36c-10-13 12-14 4-27m28 27c-10-13 12-14 4-27"
              stroke="#fff9ed"
              strokeWidth="3"
              strokeLinecap="round"
              opacity=".5"
            />
          </>
        )}
      </svg>
    </div>
  );
}
export function Empty({ title, description }: { title: string; description?: string }) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Coffee size={30} />
      </div>
      <h3>{title}</h3>
      {description && <p>{description}</p>}
    </div>
  );
}
export function Footer({ sourceUrl }: { sourceUrl?: string }) {
  const { t, locale } = useLocale();
  const settings = useBranding(),
    [opening, setOpening] = useState(false);
  return (
    <>
      <footer className="footer">
        <span>
          {t('Made for little cafés.')} · v{VERSION}
        </span>
        {settings.acceptanceMode === 'schedule' ? (
          <button className="opening-hours-link" onClick={() => setOpening(true)}>
            {t('Opening hours')}
          </button>
        ) : (
          <span />
        )}
        <div className="footer-links">
          <a href={sourceUrl || '/source.zip'} target="_blank" rel="noreferrer">
            {t('Source code')} · AGPL-3.0 <ArrowUpRight size={14} />
          </a>
          <Link to="/login">{t('Staff sign in')}</Link>
        </div>
      </footer>
      {opening && (
        <Modal title={t('Opening hours')} onClose={() => setOpening(false)}>
          <p className="hint">
            {t('Timezone')}: {settings.timezone}
          </p>
          {settings.acceptanceSchedule.map((slot, index) => (
            <div className="opening-hours-row" key={index}>
              <strong>{daysLabel(slot.days, locale)}</strong>
              <span>
                {slot.start}–{slot.end}
                {slot.end < slot.start ? ' +1' : ''}
              </span>
              <small>
                {t(
                  slot.mode === 'automatic'
                    ? 'Confirmed automatically'
                    : slot.mode === 'manual'
                      ? 'Confirmed by the team'
                      : 'Closed',
                )}
              </small>
            </div>
          ))}
          {!settings.acceptanceSchedule.length && <p>{t('No scheduled periods yet.')}</p>}
          <p className="hint">
            {t(
              settings.outsideSchedule === 'closed'
                ? 'Outside these times, guest ordering is closed.'
                : settings.outsideSchedule === 'manual'
                  ? 'Outside these times, the team accepts orders manually.'
                  : 'Outside these times, orders are confirmed automatically.',
            )}
          </p>
          {!settings.isOpen && <p className="note-callout">{t('The café is taking a break.')}</p>}
        </Modal>
      )}
    </>
  );
}
