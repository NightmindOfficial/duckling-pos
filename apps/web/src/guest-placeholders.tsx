import { defaultSettings } from '@duckling/contracts/defaults';
import { useState } from 'react';
import type { ReactNode } from 'react';
import {
  Coffee,
  ShoppingBag,
  Mail,
  Clock,
  Search,
  Compass,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Settings } from '@duckling/contracts';
import { useLocale } from './i18n';

type Placeholders = Settings['appearance']['guest']['placeholders'];
type Placeholder = NonNullable<Placeholders[keyof Placeholders]>;
type NotFoundValue = NonNullable<Placeholders['notFound']>;
export const defaultNotFound = defaultSettings.appearance.guest.placeholders.notFound!;
const icons: Record<string, typeof Coffee> = {
  coffee: Coffee,
  bag: ShoppingBag,
  invitation: Mail,
  clock: Clock,
  menu: Search,
  compass: Compass,
  sparkles: Sparkles,
};
export function NotFoundPlaceholder({
  value,
  preview = false,
}: {
  value: NotFoundValue;
  preview?: boolean;
}) {
  const { locale } = useLocale();
  const Icon = value.icon === 'none' ? undefined : icons[value.icon];
  const title = locale === 'en' ? value.titleEn || value.title : value.title;
  const text = locale === 'en' ? value.textEn || value.text : value.text;
  const action = locale === 'en' ? value.actionLabelEn || value.actionLabel : value.actionLabel;
  return (
    <section
      className={`not-found-content not-found-${value.alignment} not-found-${value.style} not-found-${value.animation}`}
    >
      <div className="not-found-art" aria-hidden="true">
        <i className="lost-orbit" />
        <i className="lost-dot dot-one" />
        <i className="lost-dot dot-two" />
        <i className="lost-dot dot-three" />
        {value.showCode && <span>404</span>}
        {Icon && <Icon className="lost-symbol" size={72} strokeWidth={1.5} />}
      </div>
      {title && <h1>{title}</h1>}
      {text && <p>{text}</p>}
      {action &&
        (preview ? (
          <button className="primary" type="button">
            {action}
            <ArrowRight size={19} />
          </button>
        ) : (
          <Link className="primary" to="/">
            {action}
            <ArrowRight size={19} />
          </Link>
        ))}
    </section>
  );
}
export function GuestPlaceholder({
  value,
  compact = false,
  className = '',
  children,
}: {
  value: Placeholder;
  compact?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const { locale } = useLocale();
  const Icon = value.icon === 'none' ? undefined : icons[value.icon];
  const title = locale === 'en' ? value.titleEn || value.title : value.title;
  const text = locale === 'en' ? value.textEn || value.text : value.text;
  return (
    <div
      className={`guest-placeholder placeholder-${value.style} placeholder-${value.alignment} ${compact ? 'placeholder-compact' : ''} ${className}`}
      role="status"
    >
      {Icon && (
        <div className="placeholder-icon">
          <Icon size={compact ? 20 : 30} aria-hidden="true" />
        </div>
      )}
      <div>
        {title && <h3>{title}</h3>}
        {!compact && text && <p>{text}</p>}
        {children}
      </div>
    </div>
  );
}
export function GuestPlaceholderEditor({
  value,
  change,
  countdown,
  changeCountdown,
}: {
  value: Placeholders;
  change: (value: Placeholders) => void;
  countdown: boolean;
  changeCountdown: (value: boolean) => void;
}) {
  const { t } = useLocale();
  const [selected, setSelected] = useState<keyof Placeholders>('emptyCart');
  const labels = {
    notFound: '404 page',
    emptyCart: 'Empty basket',
    invitation: 'Invitation required',
    invalidInvitation: 'Invalid invitation',
    emptyMenu: 'No matching products',
    closed: 'Guest ordering paused',
    closedCategory: 'Closed category',
  };
  const notFound = value.notFound ?? defaultNotFound;
  const current = value[selected] ?? defaultNotFound;
  const field = <K extends keyof Placeholder>(key: K, next: Placeholder[K]) =>
    change({ ...value, [selected]: { ...current, [key]: next } });
  return (
    <section className="appearance-section">
      <h3>{t('Placeholders')}</h3>
      <label>
        {t('Placeholder')}
        <select
          aria-label={t('Placeholder')}
          value={selected}
          onChange={(e) => setSelected(e.target.value as keyof Placeholders)}
        >
          {Object.entries(labels).map(([id, label]) => (
            <option value={id} key={id}>
              {t(label)}
            </option>
          ))}
        </select>
      </label>
      <p className="hint">
        {t('Leave a text empty to hide it. English text falls back to the German text when empty.')}
      </p>
      <div className="form-grid">
        {(['title', 'titleEn', 'text', 'textEn'] as const).map((key) => (
          <label key={key}>
            {t(
              {
                title: 'Heading (German)',
                titleEn: 'Heading (English)',
                text: 'Text (German)',
                textEn: 'Text (English)',
              }[key],
            )}
            <textarea
              aria-label={t(
                {
                  title: 'Heading (German)',
                  titleEn: 'Heading (English)',
                  text: 'Text (German)',
                  textEn: 'Text (English)',
                }[key],
              )}
              rows={key.startsWith('title') ? 1 : 3}
              maxLength={key.startsWith('title') ? 160 : 400}
              value={current[key]}
              onChange={(e) => field(key, e.target.value)}
            />
          </label>
        ))}
        <label>
          {t('Symbol')}
          <select
            aria-label={t('Symbol')}
            value={current.icon}
            onChange={(e) => field('icon', e.target.value as Placeholder['icon'])}
          >
            {Object.entries({
              coffee: 'Coffee',
              bag: 'Basket',
              invitation: 'Invitation',
              clock: 'Clock',
              menu: 'Search',
              compass: 'Compass',
              sparkles: 'Sparkles',
              none: 'None',
            }).map(([id, label]) => (
              <option value={id} key={id}>
                {t(label)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('Style')}
          <select
            aria-label={t('Style')}
            value={current.style}
            onChange={(e) => field('style', e.target.value as Placeholder['style'])}
          >
            {Object.entries({
              soft: 'Soft background',
              outlined: 'Outlined',
              minimal: 'Minimal',
            }).map(([id, label]) => (
              <option value={id} key={id}>
                {t(label)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('Alignment')}
          <select
            aria-label={t('Alignment')}
            value={current.alignment}
            onChange={(e) => field('alignment', e.target.value as Placeholder['alignment'])}
          >
            <option value="center">{t('Centre')}</option>
            <option value="left">{t('Left')}</option>
          </select>
        </label>
      </div>
      {selected === 'notFound' && (
        <div className="form-grid">
          <label>
            {t('Animation')}
            <select
              aria-label={t('Animation')}
              value={notFound.animation}
              onChange={(e) =>
                change({
                  ...value,
                  notFound: {
                    ...notFound,
                    animation: e.target.value as NotFoundValue['animation'],
                  },
                })
              }
            >
              {Object.entries({
                orbit: 'Orbit',
                search: 'Searching',
                float: 'Floating',
                none: 'None',
              }).map(([id, label]) => (
                <option key={id} value={id}>
                  {t(label)}
                </option>
              ))}
            </select>
          </label>
          <label className="setting-toggle">
            <span>{t('Show 404 code')}</span>
            <input
              type="checkbox"
              role="switch"
              checked={notFound.showCode}
              onChange={(e) =>
                change({ ...value, notFound: { ...notFound, showCode: e.target.checked } })
              }
            />
          </label>
          {(['actionLabel', 'actionLabelEn'] as const).map((key) => (
            <label key={key}>
              {t(key === 'actionLabel' ? 'Button label (German)' : 'Button label (English)')}
              <input
                maxLength={80}
                value={notFound[key]}
                onChange={(e) =>
                  change({ ...value, notFound: { ...notFound, [key]: e.target.value } })
                }
              />
            </label>
          ))}
        </div>
      )}
      <div className="placeholder-preview">
        {selected === 'notFound' ? (
          <NotFoundPlaceholder value={notFound} preview />
        ) : (
          <GuestPlaceholder
            value={current}
            className={selected === 'closed' ? 'ordering-paused-placeholder' : ''}
          />
        )}
      </div>
      {selected === 'closedCategory' && (
        <label className="setting-toggle">
          <span>{t('Show opening countdown')}</span>
          <input
            type="checkbox"
            checked={countdown}
            onChange={(e) => changeCountdown(e.target.checked)}
          />
        </label>
      )}
    </section>
  );
}
