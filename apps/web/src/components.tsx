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
export function Copyright() {
  return (
    <a className="copyright" href="https://nightmind.dev" target="_blank" rel="noreferrer">
      © {new Date().getFullYear()} nightmind.dev
    </a>
  );
}
export function Switch({
  checked,
  change,
  label,
  disabled = false,
}: {
  checked: boolean;
  change: (value: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <input
      type="checkbox"
      role="switch"
      className="switch-input"
      aria-label={label}
      checked={checked}
      disabled={disabled}
      onChange={(e) => change(e.target.checked)}
    />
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
  className = '',
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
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
        className={`modal ${className}`}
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
const blendColour = (from: string, to: string, amount: number) =>
  '#' +
  [1, 3, 5]
    .map((offset) =>
      Math.round(
        parseInt(from.slice(offset, offset + 2), 16) * (1 - amount) +
          parseInt(to.slice(offset, offset + 2), 16) * amount,
      )
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');

export function DrinkArt({
  color,
  categoryColor,
  image,
}: {
  name: string;
  color: string;
  categoryColor?: string;
  image?: string;
}) {
  const settings = useBranding();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [image]);
  const category = categoryColor ?? color;
  const from = blendColour(blendColour(category, settings.accentColor, 0.16), '#ffffff', 0.12);
  const to = blendColour(blendColour(category, settings.accentColor, 0.48), '#ffffff', 0.22);
  if (image && !failed)
    return <img className="product-photo" src={image} alt="" onError={() => setFailed(true)} />;
  return (
    <div
      className="drink-art product-placeholder"
      aria-hidden="true"
      style={{ background: `linear-gradient(135deg, ${from}, ${to})` }}
    >
      {settings.smallLogo && <img src={settings.smallLogo} alt="" />}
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
        <span>v{VERSION}</span>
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
      <div className="footer-copyright">
        <Copyright />
      </div>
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
