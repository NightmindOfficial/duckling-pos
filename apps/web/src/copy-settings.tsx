import type { OrderStatus, Settings } from '@duckling/contracts';
import { defaultSettings } from '@duckling/contracts/defaults';
import { Switch } from './components';
import { useLocale } from './i18n';
import { customCopy } from './custom-copy';
import { TrackerAnimation } from './tracker-animation';
import { sampleOrder } from './receipt';
import { useState } from 'react';

export function CopyFields({
  value,
  fields,
  change,
}: {
  value: object;
  fields: [string, string][];
  change: (key: string, value: string) => void;
}) {
  const { t } = useLocale();
  return (
    <div className="copy-settings">
      {fields.map(([key, label]) => (
        <fieldset key={key}>
          <legend>{t(label)}</legend>
          <div className="form-grid">
            {['de', 'en'].map((lang) => {
              const field = `${key}${lang === 'en' ? 'En' : ''}`;
              return (
                <label key={lang}>
                  {lang === 'de' ? 'Deutsch' : 'English'}
                  <textarea
                    rows={2}
                    maxLength={
                      key === 'title' || key.includes('Title') || key.startsWith('greeting')
                        ? 160
                        : key === 'text' || key === 'reviewText'
                          ? 400
                          : 300
                    }
                    value={(value as Record<string, string>)[field] ?? ''}
                    onChange={(event) => change(field, event.target.value)}
                  />
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
export function GuestCopySettings({
  value,
  change,
}: {
  value: Settings['appearance']['guest']['copy'];
  change: (value: Settings['appearance']['guest']['copy']) => void;
}) {
  const { t } = useLocale();
  return (
    <section className="appearance-section">
      <h3>{t('Menu and checkout copy')}</h3>
      <p className="hint">
        {t(
          'Use {name} in greetings for the invitation display name. Empty text hides the element.',
        )}
      </p>
      <CopyFields
        value={value}
        fields={[
          ['menuTitle', 'Menu heading'],
          ['greetingMorning', 'Morning greeting'],
          ['greetingAfternoon', 'Afternoon greeting'],
          ['greetingEvening', 'Evening greeting'],
          ['cartHint', 'Saved basket hint'],
          ['reviewTitle', 'Review heading'],
          ['reviewText', 'Review text'],
        ]}
        change={(key, text) => change({ ...value, [key]: text })}
      />
    </section>
  );
}
export function TrackerAppearance({
  settings,
  change,
}: {
  settings: Settings;
  change: (value: Settings['appearance']['tracker']) => void;
}) {
  const { t, locale } = useLocale(),
    value = settings.appearance.tracker;
  const [status, setStatus] = useState<OrderStatus>('preparing');
  const field = (key: string, next: unknown) => change({ ...value, [key]: next });
  const states: OrderStatus[] = [
    'pending',
    'accepted',
    'preparing',
    'ready',
    'completed',
    'rejected',
    'cancelled',
  ];
  const labels = [
    'Awaiting acceptance',
    'Accepted',
    'In preparation',
    'Ready for pickup',
    'Collected',
    'Declined',
    'Cancelled',
  ];
  const example = {
    ...sampleOrder(settings),
    status,
    preparationSeconds: 180,
    preparationStartedAt: new Date().toISOString(),
  };
  return (
    <section className="appearance-section">
      <header>
        <h3>{t('Order tracker')}</h3>
        <button
          type="button"
          className="text-button"
          onClick={() => change(defaultSettings.appearance.tracker)}
        >
          {t('Reset appearance')}
        </button>
      </header>
      <p className="hint">
        {t(
          'Status colours retain their meaning: green for ready/collected and red for cancelled/declined. Editing and sound controls stay available.',
        )}
      </p>
      <div className="form-grid">
        <label>
          {t('Page background')}
          <select value={value.background} onChange={(e) => field('background', e.target.value)}>
            <option value="warm">{t('Warm white')}</option>
            <option value="white">{t('White')}</option>
            <option value="tinted">{t('Theme tint')}</option>
          </select>
        </label>
        <label>
          {t('Card style')}
          <select value={value.cardStyle} onChange={(e) => field('cardStyle', e.target.value)}>
            <option value="outlined">{t('Outlined')}</option>
            <option value="elevated">{t('Soft shadow')}</option>
          </select>
        </label>
        <label>
          {t('Text size')}
          <select
            value={value.textScale}
            onChange={(e) => field('textScale', Number(e.target.value))}
          >
            {[90, 100, 110, 120].map((n) => (
              <option key={n} value={n}>
                {n}%
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('Animation size')}
          <input
            type="range"
            min={120}
            max={240}
            step={4}
            value={value.animationSize}
            onChange={(e) => field('animationSize', Number(e.target.value))}
          />
          <output>{value.animationSize} px</output>
        </label>
      </div>
      {(
        [
          ['showAnimation', 'Show status animation'],
          ['showProgress', 'Show progress ring'],
          ['showEstimate', 'Show approximate preparation time'],
          ['showTimeline', 'Show status steps'],
          ['showDetails', 'Show order details'],
          ['showHistory', 'Show status history'],
          ['showOrderNumber', 'Show order number'],
          ['showReceipt', 'Show receipt button'],
          ['showNewOrder', 'Show new order button'],
        ] as const
      ).map(([key, label]) => (
        <label className="setting-toggle" key={key}>
          <span>{t(label)}</span>
          <Switch label={t(label)} checked={value[key]} change={(enabled) => field(key, enabled)} />
        </label>
      ))}
      <div className={`tracker-settings-preview tracking-${status}`}>
        <label>
          {t('Preview status')}
          <select value={status} onChange={(e) => setStatus(e.target.value as OrderStatus)}>
            {states.map((s, i) => (
              <option value={s} key={s}>
                {t(labels[i]!)}
              </option>
            ))}
          </select>
        </label>
        <TrackerAnimation
          order={example}
          status={status}
          showAnimation={value.showAnimation}
          showProgress={value.showProgress}
          showEstimate={value.showEstimate}
          size={value.animationSize}
        />
        <h3>{customCopy(value.copy[status], 'title', locale)}</h3>
        <p>{customCopy(value.copy[status], 'text', locale)}</p>
      </div>
      <h3>{t('Status texts')}</h3>
      {states.map((s, i) => (
        <details className="tracker-copy-section" key={s}>
          <summary>{t(labels[i]!)}</summary>
          <CopyFields
            value={value.copy[s]}
            fields={[
              ['title', 'Heading'],
              ['text', 'Description'],
            ]}
            change={(key, text) =>
              field('copy', { ...value.copy, [s]: { ...value.copy[s], [key]: text } })
            }
          />
        </details>
      ))}
      <CopyFields
        value={value}
        fields={[
          ['keepPageText', 'Tracking hint'],
          ['detailsTitle', 'Order details heading'],
          ['receiptLabel', 'Receipt button'],
          ['newOrderLabel', 'New order button'],
          ['editLabel', 'Edit order button'],
          ['addLabel', 'Add more button'],
        ]}
        change={field}
      />
    </section>
  );
}
