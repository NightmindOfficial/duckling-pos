import type { Settings } from '@duckling/contracts';
import { useLocale } from './i18n';

export function PickupSettings({
  value,
  onChange,
}: {
  value: Settings['pickup'];
  onChange: (value: Settings['pickup']) => void;
}) {
  const { t } = useLocale();
  const field = <K extends keyof Settings['pickup']>(key: K, next: Settings['pickup'][K]) =>
    onChange({ ...value, [key]: next });
  function prefix(label: string, key: 'posPrefix' | 'guestPrefix') {
    return (
      <fieldset className="prefix-setting">
        <legend>{t(label)}</legend>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={value[key] !== null}
            onChange={(e) => field(key, e.target.checked ? '' : null)}
          />
          {t('Use a specific prefix')}
        </label>
        <input
          aria-label={t(label)}
          maxLength={12}
          disabled={value[key] === null || value.mode === 'phrases'}
          value={value[key] ?? value.defaultPrefix}
          onChange={(e) => field(key, e.target.value)}
        />
        <small className="hint">
          {t(value[key] === null ? 'Inherits the default prefix.' : 'Leave empty for no prefix.')}
        </small>
      </fieldset>
    );
  }
  return (
    <>
      <p className="muted">
        {t('Pickup codes are reusable. Every order also keeps a unique permanent order number.')}
      </p>
      <label>
        {t('Pickup code mode')}
        <select
          value={value.mode}
          onChange={(e) => field('mode', e.target.value as Settings['pickup']['mode'])}
        >
          <option value="numbers">{t('Numbers')}</option>
          <option value="phrases">{t('Phrases')}</option>
        </select>
      </label>
      {value.mode === 'numbers' ? (
        <>
          <div className="form-grid">
            <label>
              {t('Number of digits')}
              <select
                value={value.digits}
                onChange={(e) => field('digits', Number(e.target.value))}
              >
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('Reset numbers')}
              <select value={value.reset} onChange={(e) => field('reset', e.target.value)}>
                {[
                  ['never', 'Never'],
                  ['hourly', 'Hourly'],
                  ['daily', 'Daily'],
                  ['weekly', 'Weekly'],
                ].map(([key, label]) => (
                  <option key={key} value={key}>
                    {t(label)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="hint">
            {t(
              'Resets follow the business timezone; weeks start on Monday. Numbers wrap to zero and skip codes still in use.',
            )}
          </p>
          <label>
            {t('Default prefix')}
            <input
              maxLength={12}
              value={value.defaultPrefix}
              onChange={(e) => field('defaultPrefix', e.target.value)}
            />
          </label>
          <div className="form-grid">
            {prefix('POS prefix', 'posPrefix')}
            {prefix('Guest invitation prefix', 'guestPrefix')}
          </div>
          <p className="hint">
            {t(
              'An invitation-specific prefix overrides the guest prefix, which overrides the global default.',
            )}
          </p>
          <a href="/admin?tab=Invitations" target="_blank" rel="noopener noreferrer">
            {t('Edit invitation prefixes')}
          </a>
          <div className="numbering-preview">
            <span>{t('Example pickup code')}</span>
            <strong>
              {value.defaultPrefix}
              {'0'.repeat(value.digits)}
            </strong>
          </div>
        </>
      ) : (
        <>
          <div className="form-grid">
            <label>
              {t('Phrase list')}
              <select
                value={value.phraseList}
                onChange={(e) => field('phraseList', e.target.value as 'cities')}
              >
                <option value="cities">{t('Cities')} · 250</option>
              </select>
            </label>
            <label>
              {t('Phrase language')}
              <select
                value={value.phraseLocale}
                onChange={(e) => field('phraseLocale', e.target.value as 'de' | 'en')}
              >
                <option value="de">Deutsch</option>
                <option value="en">English</option>
              </select>
            </label>
          </div>
          <p className="hint">
            {t(
              'Prefixes are disabled for phrases. Each phrase is used once per round, in random order, and never assigned to two active orders.',
            )}
          </p>
          <div className="numbering-preview">
            <span>{t('Example pickup code')}</span>
            <strong>{value.phraseLocale === 'de' ? 'Wien' : 'Vienna'}</strong>
          </div>
        </>
      )}
    </>
  );
}
