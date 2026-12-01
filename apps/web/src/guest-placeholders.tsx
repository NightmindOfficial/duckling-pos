import { useState } from 'react';
import type { ReactNode } from 'react';
import { Coffee, ShoppingBag, Mail, Clock, Search } from 'lucide-react';
import type { Settings } from '@duckling/contracts';
import { useLocale } from './i18n';

type Placeholders = Settings['appearance']['guest']['placeholders'];
type Placeholder = Placeholders[keyof Placeholders];
const icons: Record<string, typeof Coffee> = {
  coffee: Coffee,
  bag: ShoppingBag,
  invitation: Mail,
  clock: Clock,
  menu: Search,
};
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
    emptyCart: 'Empty basket',
    invitation: 'Invitation required',
    invalidInvitation: 'Invalid invitation',
    emptyMenu: 'No matching products',
    closed: 'Guest ordering paused',
    closedCategory: 'Closed category',
  };
  const current = value[selected];
  const field = <K extends keyof Placeholder>(key: K, next: Placeholder[K]) =>
    change({ ...value, [selected]: { ...current, [key]: next } });
  return (
    <section className="appearance-section">
      <h3>{t('Guest placeholders')}</h3>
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
      <div className="placeholder-preview">
        <GuestPlaceholder
          value={current}
          className={selected === 'closed' ? 'ordering-paused-placeholder' : ''}
        />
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
