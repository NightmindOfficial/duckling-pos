import { AcceptanceSettings } from './acceptance-settings';
import { PromoManager } from './promo-manager';
import { FeaturePackages } from './feature-packages';
import { ImageCropper } from './image-cropper';
import type { Area } from 'react-easy-crop';
import { UpdateSettings, type AdminUpdates } from './updates';
import { useState, type ReactNode } from 'react';
import {
  Check,
  Plus,
  Trash2,
  Download,
  Monitor,
  Store,
  Palette,
  Clock,
  Receipt,
  Settings as SettingsIcon,
  Package,
  TicketPercent,
} from 'lucide-react';
import { contrastText } from '@duckling/contracts/defaults';
import { type Settings } from '@duckling/contracts';
import { api, errorMessage } from './lib';
import { ScheduleEditor } from './schedule';
import { PickupSettings } from './pickup-settings';
import { scheduleOverlaps } from '@duckling/contracts/schedule';
import { applyBranding } from './branding';
import { ErrorBox, Switch } from './components';
import { useLocale } from './i18n';
import { ReceiptContent, sampleOrder } from './receipt';
import { GuestCopySettings, TrackerAppearance } from './copy-settings';
import { InterfaceAppearance } from './appearance-settings';
import { GuestPlaceholderEditor } from './guest-placeholders';
import { PreparationReference } from './preparation-reference';

export function SettingsPanel({
  updates,
  settings,
  busy,
  saveError = '',
  save,
  pairing,
  revoke,
}: {
  updates: AdminUpdates;
  settings: Settings;
  busy: boolean;
  saveError?: string;
  save: (s: Settings) => Promise<boolean>;
  pairing: () => void;
  revoke: () => void;
}) {
  const { t, locale } = useLocale();
  const [croppingLogo, setCroppingLogo] = useState<{ file: File; key: 'logo' | 'smallLogo' }>();
  const [value, setValue] = useState(settings),
    [section, setSection] = useState(() =>
      new URLSearchParams(location.search).get('section') === 'Appearance'
        ? 'Appearance'
        : 'Business details',
    ),
    [appearanceTab, setAppearanceTab] = useState(() =>
      new URLSearchParams(location.search).get('appearance') === 'pos' ? 'POS interface' : 'Theme',
    ),
    [saved, setSaved] = useState(false),
    [error, setError] = useState(''),
    [uploading, setUploading] = useState(false);
  const field = <K extends keyof Settings>(key: K, v: Settings[K]) => {
    setValue((s) => ({ ...s, [key]: v }));
    setSaved(false);
  };
  const display = <K extends keyof Settings['display']>(key: K, v: Settings['display'][K]) =>
    field('display', { ...value.display, [key]: v });
  const receipt = <K extends keyof Settings['receipt']>(key: K, v: Settings['receipt'][K]) =>
    field('receipt', { ...value.receipt, [key]: v });
  const text = (
    label: string,
    key:
      | 'name'
      | 'subtitle'
      | 'address'
      | 'contact'
      | 'currency'
      | 'timezone'
      | 'linkPreviewTitle'
      | 'linkPreviewDescription',
    maxLength: number,
    multiline = false,
  ) => (
    <label>
      {t(label)}
      {multiline ? (
        <textarea
          rows={3}
          value={value[key] ?? ''}
          maxLength={maxLength}
          onChange={(e) => field(key, e.target.value)}
        />
      ) : (
        <input
          required={['name', 'currency', 'timezone'].includes(key)}
          value={value[key] ?? ''}
          maxLength={maxLength}
          onChange={(e) =>
            field(key, key === 'currency' ? e.target.value.toUpperCase() : e.target.value)
          }
        />
      )}
    </label>
  );
  const toggle = (label: string, checked: boolean, onChange: (value: boolean) => void) => (
    <label className="setting-toggle">
      <span>{t(label)}</span>
      <Switch label={t(label)} checked={checked} change={onChange} />
    </label>
  );
  const select = (
    label: string,
    current: string,
    choices: [string, string][],
    change: (v: string) => void,
  ) => (
    <label>
      {t(label)}
      <select value={current} onChange={(e) => change(e.target.value)}>
        {choices.map(([key, label]) => (
          <option value={key} key={key}>
            {t(label)}
          </option>
        ))}
      </select>
    </label>
  );
  async function upload(file: File, key: 'logo' | 'smallLogo', crop?: Area) {
    setUploading(true);
    setError('');
    try {
      const body = new FormData();
      if (crop) body.append('crop', JSON.stringify(crop));
      body.append('image', file);
      const response = await fetch('/api/v1/admin/logos', {
        method: 'POST',
        headers: { 'x-duckling-request': '1' },
        body,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      field(key, result.image);
      setCroppingLogo(undefined);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setUploading(false);
    }
  }
  const logo = (label: string, key: 'logo' | 'smallLogo') => (
    <div className="logo-upload">
      <label>
        {t(label)}
        <input
          type="file"
          accept="image/svg+xml,image/png,image/jpeg,image/webp,.svg"
          disabled={uploading}
          onChange={(e) => {
            if (e.target.files?.[0]) setCroppingLogo({ file: e.target.files[0], key });
            e.target.value = '';
          }}
        />
      </label>
      <div className="logo-stage">
        {value[key] ? (
          <img src={value[key]} alt={t(label)} />
        ) : (
          <span>{t('No logo selected')}</span>
        )}
      </div>
      {value[key] && (
        <div className="row-actions">
          <button
            type="button"
            className="text-button"
            disabled={uploading}
            onClick={() => {
              setError('');
              setUploading(true);
              void fetch(value[key])
                .then(async (response) => {
                  if (!response.ok) throw new Error(t('Image could not be loaded.'));
                  const blob = await response.blob();
                  setCroppingLogo({
                    file: new File([blob], value[key].split('/').pop()!, { type: blob.type }),
                    key,
                  });
                })
                .catch((e) => setError(errorMessage(e)))
                .finally(() => setUploading(false));
            }}
          >
            {t('Crop logo')}
          </button>
          <button type="button" className="text-button danger" onClick={() => field(key, '')}>
            {t('Remove')}
          </button>
        </div>
      )}
    </div>
  );
  const tabs = [
    ['Business details', Store],
    ['Appearance', Palette],
    ['Order acceptance', Clock],
    ['Preparation estimates', Clock],
    ['Pickup codes', Receipt],
    ['Receipts', Receipt],
    ['Feature packages', Package],
    ['System', SettingsIcon],
  ] as const;
  let content: ReactNode;
  if (section === 'Business details')
    content = (
      <>
        <p className="muted">
          {t(
            'Your identity appears across the shop, POS and receipts. Leave logos empty for a neutral setup.',
          )}
        </p>
        <div className="form-grid">
          {text('Business name', 'name', 80)}
          {text('Subtitle', 'subtitle', 160)}
          {text('Address', 'address', 500, true)}
          {text('Contact details', 'contact', 300, true)}
        </div>
        <div className="form-grid">
          {logo('Full logo', 'logo')}
          {logo('Small logo (optional)', 'smallLogo')}
        </div>
        <p className="hint">
          {t(
            'SVG, PNG, JPEG or WebP · up to 2 MB. The POS uses the small logo, falling back to the full logo.',
          )}
        </p>
        <section className="link-preview-settings">
          <h3>{t('Link preview')}</h3>
          <p className="hint">
            {t(
              'Choose the title and description shown when someone shares a link to your café. Empty fields use the business name and subtitle. Chat apps may cache older previews.',
            )}
          </p>
          <div className="form-grid">
            {text('Preview title', 'linkPreviewTitle', 120)}
            {text('Preview description', 'linkPreviewDescription', 300, true)}
          </div>
          <div className="link-preview-card" aria-label={t('Link preview example')}>
            <span>{t('Your café website')}</span>
            <strong>{value.linkPreviewTitle?.trim() || value.name}</strong>
            {(value.linkPreviewDescription?.trim() || value.subtitle) && (
              <p>{value.linkPreviewDescription?.trim() || value.subtitle}</p>
            )}
          </div>
        </section>
      </>
    );
  else if (section === 'Appearance')
    content = (
      <>
        <nav className="editor-tabs appearance-tabs" aria-label={t('Appearance sections')}>
          {[
            'Theme',
            'Guest ordering interface',
            'Placeholders',
            'Order tracker',
            'POS interface',
          ].map((tab) => (
            <button
              key={tab}
              type="button"
              className={appearanceTab === tab ? 'active' : ''}
              aria-pressed={appearanceTab === tab}
              onClick={() => setAppearanceTab(tab)}
            >
              {t(tab)}
            </button>
          ))}
        </nav>
        {appearanceTab === 'Theme' && (
          <>
            <label>
              {t('Theme colour')}
              <input
                type="color"
                value={value.accentColor}
                onChange={(e) => field('accentColor', e.target.value)}
              />
            </label>
            <div className="accent-palette">
              {['#204f40', '#694f78', '#315f7b', '#8a473c', '#70572d', '#343d69'].map((color) => (
                <button
                  type="button"
                  key={color}
                  aria-label={color}
                  aria-pressed={color === value.accentColor}
                  style={{ background: color }}
                  onClick={() => field('accentColor', color)}
                />
              ))}
            </div>
            <div
              className="theme-preview"
              style={{ background: value.accentColor, color: contrastText(value.accentColor) }}
            >
              <strong>{value.name}</strong>
              <span>{t('Your accent colour, with readable text.')}</span>
            </div>
          </>
        )}
        {['Guest ordering interface', 'POS interface'].includes(appearanceTab) && (
          <InterfaceAppearance
            area={appearanceTab === 'POS interface' ? 'pos' : 'guest'}
            value={value.appearance}
            change={(next) => field('appearance', next)}
          />
        )}
        {appearanceTab === 'Order tracker' && (
          <TrackerAppearance
            settings={value}
            change={(tracker) => field('appearance', { ...value.appearance, tracker })}
          />
        )}
        {appearanceTab === 'Guest ordering interface' && (
          <GuestCopySettings
            value={value.appearance.guest.copy}
            change={(copy) =>
              field('appearance', {
                ...value.appearance,
                guest: { ...value.appearance.guest, copy },
              })
            }
          />
        )}
        {appearanceTab === 'Placeholders' && (
          <GuestPlaceholderEditor
            countdown={value.appearance.guest.closedCategoryCountdown}
            changeCountdown={(next) =>
              field('appearance', {
                ...value.appearance,
                guest: { ...value.appearance.guest, closedCategoryCountdown: next },
              })
            }
            value={value.appearance.guest.placeholders}
            change={(next) =>
              field('appearance', {
                ...value.appearance,
                guest: { ...value.appearance.guest, placeholders: next },
              })
            }
          />
        )}
      </>
    );
  else if (section === 'Order acceptance')
    content = <AcceptanceSettings value={value} change={field} />;
  else if (section === 'Preparation estimates')
    content = (
      <>
        <label>
          {t('Target service time (minutes)')}
          <input
            type="number"
            min="0.1"
            max="120"
            step="0.1"
            value={value.serviceTargetSeconds / 60}
            onChange={(e) => field('serviceTargetSeconds', Math.round(Number(e.target.value) * 60))}
          />
        </label>
        <PreparationReference apply={(seconds) => field('serviceTargetSeconds', seconds)} />
        <p className="hint">
          {t(
            'The base time for a simple order. Estimates account for batch size, product variety, options, notes and other orders awaiting preparation. Repeated items share work.',
          )}
        </p>
        <p className="muted">
          {t(
            'An estimate is not a deadline or a guarantee. It is refreshed when preparation starts and does not change as other orders progress.',
          )}
        </p>
      </>
    );
  else if (section === 'Pickup codes')
    content = <PickupSettings value={value.pickup} onChange={(next) => field('pickup', next)} />;
  else if (section === 'Pickup display')
    content = (
      <>
        <div className="form-grid">
          {(['title', 'subtitle', 'footer'] as const).map((key) => (
            <label key={key}>
              {t(
                { title: 'Display title', subtitle: 'Display subtitle', footer: 'Display footer' }[
                  key
                ],
              )}
              <input
                maxLength={key === 'title' ? 120 : 200}
                value={value.display[key]}
                onChange={(e) => display(key, e.target.value)}
                placeholder={t(
                  {
                    title: 'Watch for your pickup code.',
                    subtitle: '',
                    footer: 'Enjoy your coffee.',
                  }[key],
                )}
              />
            </label>
          ))}
          {select(
            'Display layout',
            value.display.layout,
            [
              ['split', 'Preparation and ready'],
              ['ready', 'Ready orders only'],
            ],
            (v) => display('layout', v as Settings['display']['layout']),
          )}
          {select(
            'Background',
            value.display.background,
            [
              ['accent', 'Theme colour'],
              ['light', 'Light'],
            ],
            (v) => display('background', v as Settings['display']['background']),
          )}
          {(['columns', 'numberSize', 'animationSeconds'] as const).map((key) => (
            <label key={key}>
              {t(
                {
                  columns: 'Columns per panel',
                  numberSize: 'Order number size',
                  animationSeconds: 'Highlight duration (seconds)',
                }[key],
              )}
              <input
                type="number"
                min={key === 'columns' ? 1 : key === 'numberSize' ? 42 : 3}
                max={key === 'columns' ? 6 : key === 'numberSize' ? 120 : 20}
                value={value.display[key]}
                onChange={(e) => display(key, Number(e.target.value))}
              />
            </label>
          ))}
        </div>
        {toggle('Show business logo', value.display.showLogo, (v) => display('showLogo', v))}
        {toggle('Show clock', value.display.showClock, (v) => display('showClock', v))}
        <section className="appearance-section">
          <h3>{t('Outside opening hours')}</h3>
          {toggle(
            'Show a notice when guest ordering is closed',
            value.display.showClosedNotice,
            (v) => display('showClosedNotice', v),
          )}
          <p className="hint">
            {t(
              'The notice fills the display when there are no active orders. Otherwise it appears above the order panels. It also follows manual ordering pauses.',
            )}
          </p>
          {value.display.showClosedNotice && (
            <div className="form-grid">
              {(['closedTitle', 'closedTitleEn', 'closedText', 'closedTextEn'] as const).map(
                (key) => (
                  <label key={key}>
                    {t(
                      {
                        closedTitle: 'Closed heading (German)',
                        closedTitleEn: 'Closed heading (English)',
                        closedText: 'Closed text (German)',
                        closedTextEn: 'Closed text (English)',
                      }[key],
                    )}
                    <textarea
                      rows={key.includes('Title') ? 1 : 3}
                      maxLength={key.includes('Title') ? 160 : 400}
                      value={value.display[key]}
                      onChange={(e) => display(key, e.target.value)}
                      placeholder={t(
                        key.includes('Title')
                          ? 'The café is taking a break.'
                          : 'We are not accepting new orders right now.',
                      )}
                    />
                  </label>
                ),
              )}
            </div>
          )}
        </section>
        {toggle('Ambient display animation', value.display.ambientAnimation, (v) =>
          display('ambientAnimation', v),
        )}
        <section className="appearance-section">
          <h3>{t('Display languages')}</h3>
          {toggle('Rotate display languages', value.display.rotateLanguages, (v) =>
            display('rotateLanguages', v),
          )}
          <p className="hint">
            {t(
              'System text fades between the selected languages. Add English versions of your custom display text below; empty fields keep the original text.',
            )}
          </p>
          <div className="display-language-choices">
            {(['de', 'en'] as const).map((language) => (
              <label className="checkbox-row" key={language}>
                <input
                  type="checkbox"
                  checked={value.display.languages.includes(language)}
                  onChange={(e) => {
                    const next = e.target.checked
                      ? [...value.display.languages, language]
                      : value.display.languages.filter((item) => item !== language);
                    if (next.length) display('languages', next);
                  }}
                />
                {language === 'de' ? 'Deutsch' : 'English'}
              </label>
            ))}
          </div>
          <label>
            {t('Language interval (seconds)')}
            <input
              type="number"
              min={5}
              max={120}
              value={value.display.languageIntervalSeconds}
              onChange={(e) => display('languageIntervalSeconds', Number(e.target.value))}
            />
          </label>
          <div className="form-grid">
            {(['titleEn', 'subtitleEn', 'footerEn'] as const).map((key) => (
              <label key={key}>
                {t(
                  {
                    titleEn: 'Display title (English)',
                    subtitleEn: 'Display subtitle (English)',
                    footerEn: 'Display footer (English)',
                  }[key],
                )}
                <input
                  maxLength={key === 'titleEn' ? 120 : 200}
                  value={value.display[key]}
                  onChange={(e) => display(key, e.target.value)}
                />
              </label>
            ))}
          </div>
        </section>
        <div
          className="display-preview"
          style={{
            background: value.display.background === 'accent' ? value.accentColor : '#faf8f2',
            color:
              value.display.background === 'accent' ? contrastText(value.accentColor) : '#213c33',
          }}
        >
          <strong>{value.display.title || t('Watch for your pickup code.')}</strong>
          <p>{value.display.subtitle}</p>
          <div>
            {value.display.layout === 'split' && (
              <span>
                {t('In preparation')}
                <b>041</b>
              </span>
            )}
            <span>
              {t('Ready for pickup')}
              <b>042</b>
            </span>
          </div>
          <p>{value.display.footer || t('Enjoy your coffee.')}</p>
        </div>
        <div className="pairing-actions">
          <p>{t('Pairing link expires in 10 minutes and works once.')}</p>
          <button type="button" className="secondary" onClick={pairing} disabled={busy}>
            {t('Create pairing link')}
          </button>
          <button
            type="button"
            className="text-button danger"
            disabled={busy}
            onClick={() => {
              if (confirm(t('Revoke all displays') + '?')) revoke();
            }}
          >
            {t('Revoke all displays')}
          </button>
        </div>
      </>
    );
  else if (section === 'Receipts')
    content = (
      <div className="receipt-settings">
        <div>
          <div className="form-grid">
            {select(
              'Receipt logo',
              value.receipt.logo,
              [
                ['full', 'Full logo'],
                ['small', 'Small logo'],
                ['none', 'No logo'],
              ],
              (v) => receipt('logo', v as Settings['receipt']['logo']),
            )}
            {select(
              'Paper width',
              value.receipt.paperWidth,
              [
                ['58', '58 mm'],
                ['80', '80 mm'],
                ['a4', 'A4'],
              ],
              (v) => receipt('paperWidth', v as Settings['receipt']['paperWidth']),
            )}
            {select(
              'Header alignment',
              value.receipt.alignment,
              [
                ['left', 'Left'],
                ['center', 'Centre'],
              ],
              (v) => receipt('alignment', v as Settings['receipt']['alignment']),
            )}
            {select(
              'Dividers',
              value.receipt.divider,
              [
                ['dashed', 'Dashed'],
                ['solid', 'Solid'],
                ['none', 'None'],
              ],
              (v) => receipt('divider', v as Settings['receipt']['divider']),
            )}
            <label>
              {t('Logo width (px)')}
              <input
                type="number"
                min={40}
                max={280}
                value={value.receipt.logoWidth}
                onChange={(e) => receipt('logoWidth', Number(e.target.value))}
              />
            </label>
            <label>
              {t('Font size (px)')}
              <input
                type="number"
                min={10}
                max={20}
                value={value.receipt.fontSize}
                onChange={(e) => receipt('fontSize', Number(e.target.value))}
              />
            </label>
          </div>
          {(['title', 'header', 'footer'] as const).map((key) => (
            <label key={key}>
              {t({ title: 'Receipt title', header: 'Header text', footer: 'Footer text' }[key])}
              <textarea
                rows={key === 'title' ? 1 : 3}
                maxLength={key === 'title' ? 100 : 500}
                value={value.receipt[key]}
                onChange={(e) => receipt(key, e.target.value)}
              />
            </label>
          ))}
          {Object.entries({
            showName: 'Show business name',
            showSubtitle: 'Show subtitle',
            showAddress: 'Show address',
            showContact: 'Show contact details',
            showDate: 'Show date and time',
            showPickupCode: 'Show pickup code',
            showOrderNumber: 'Show order number',
            showStatus: 'Show order status',
            showOptions: 'Show options',
            showItemNotes: 'Show item notes',
            showOrderNote: 'Show order note',
            showPrices: 'Show prices on receipts',
            showSource: 'Show order source',
            showTrackingLink: 'Show tracking link',
            compact: 'Compact spacing',
          }).map(([key, label]) => (
            <div key={key}>
              {toggle(label, value.receipt[key as keyof Settings['receipt']] as boolean, (v) =>
                receipt(key as keyof Settings['receipt'], v),
              )}
            </div>
          ))}
        </div>
        <aside className="receipt-preview">
          <span className="eyebrow">{t('Live preview')}</span>
          <ReceiptContent settings={value} order={sampleOrder(value)} token="preview" />
        </aside>
      </div>
    );
  else if (section === 'Feature packages')
    content = (
      <FeaturePackages
        value={value}
        change={field}
        configureDisplay={() => setSection('Pickup display')}
        configurePromos={() => setSection('Promo codes')}
      />
    );
  else if (section === 'Promo codes') content = null;
  else
    content = (
      <>
        <div className="form-grid">
          {text('Timezone', 'timezone', 80)}
          {select(
            'Default language',
            value.locale,
            [
              ['de', 'Deutsch'],
              ['en', 'English'],
            ],
            (v) => field('locale', v as 'de' | 'en'),
          )}
        </div>
        <UpdateSettings updates={updates} />
        <section className="backup-panel">
          <h3>
            <Download size={19} /> {t('Backup & recovery')}
          </h3>
          <p>{t('Restore with the server stopped. See the operations guide.')}</p>
          <button
            type="button"
            className="secondary"
            onClick={() =>
              void api
                .request('/session')
                .then(async () => {
                  const response = await fetch('/api/v1/admin/backup');
                  if (!response.ok) throw new Error(t('Backup failed.'));
                  const url = URL.createObjectURL(await response.blob());
                  const link = document.createElement('a');
                  link.href = url;
                  link.download = `backup-${new Date().toISOString().slice(0, 10)}.zip`;
                  link.click();
                  setTimeout(() => URL.revokeObjectURL(url), 1000);
                })
                .catch((e) => setError(errorMessage(e)))
            }
          >
            {t('Download backup')}
          </button>
        </section>
      </>
    );
  function saveSettings(form?: HTMLFormElement) {
    setSaved(false);
    if (!(form?.reportValidity() ?? true)) {
      setError(t('Please check the highlighted fields.'));
      return;
    }
    if (
      scheduleOverlaps(value.acceptanceSchedule) ||
      value.acceptanceSchedule.some((slot) => slot.start === slot.end) ||
      (value.invitationAcceptance &&
        (scheduleOverlaps(value.invitationAcceptance.acceptanceSchedule) ||
          value.invitationAcceptance.acceptanceSchedule.some((slot) => slot.start === slot.end)))
    ) {
      setSection('Order acceptance');
      setError(
        t(
          'Opening hours overlap or have identical start and end times. Please correct the periods in Order acceptance.',
        ),
      );
      return;
    }
    if (
      !Number.isInteger(value.serviceTargetSeconds) ||
      value.serviceTargetSeconds < 5 ||
      value.serviceTargetSeconds > 7200
    ) {
      setSection('Preparation estimates');
      setError(t('Choose a service time between 0.1 and 120 minutes.'));
      return;
    }
    setError('');
    void save(value).then((ok) => {
      setSaved(ok);
      if (ok) applyBranding(value);
    });
  }
  return (
    <>
      <div className="page-title">
        <div>
          <h1>{t('Settings')}</h1>
        </div>
      </div>
      <div className="settings-layout">
        <nav className="settings-nav" aria-label={t('Settings')}>
          <h3>{t('Core functions')}</h3>
          {tabs.map(([key, Icon]) => (
            <button
              type="button"
              key={key}
              className={section === key ? 'active' : ''}
              onClick={() => setSection(key)}
            >
              <Icon size={18} />
              {t(key)}
            </button>
          ))}
          {(value.pickupDisplayEnabled || (value.pricesEnabled && value.promoCodesEnabled)) && (
            <>
              <h3>{t('Feature packages')}</h3>
              {value.pickupDisplayEnabled && (
                <button
                  type="button"
                  className={section === 'Pickup display' ? 'active' : ''}
                  onClick={() => setSection('Pickup display')}
                >
                  <Monitor size={18} />
                  {t('Pickup display')}
                </button>
              )}
              {value.pricesEnabled && value.promoCodesEnabled && (
                <button
                  type="button"
                  className={section === 'Promo codes' ? 'active' : ''}
                  onClick={() => setSection('Promo codes')}
                >
                  <TicketPercent size={18} />
                  {t('Promo codes')}
                </button>
              )}
            </>
          )}
        </nav>
        {section === 'Promo codes' && value.pricesEnabled && value.promoCodesEnabled ? (
          <section className="panel settings-form">
            <h2>{t('Promo codes')}</h2>
            <PromoManager currency={settings.currency} />
          </section>
        ) : (
          <form
            key={section}
            className={`panel settings-form ${section === 'Order acceptance' ? 'acceptance-settings' : ''}`}
            id="venue-settings"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              saveSettings(e.currentTarget);
            }}
          >
            <h2>{t(section)}</h2>
            <ErrorBox message={error} />
            {content}
          </form>
        )}
      </div>
      {croppingLogo && (
        <ImageCropper
          file={croppingLogo.file}
          busy={uploading}
          error={error}
          close={() => setCroppingLogo(undefined)}
          original={() => void upload(croppingLogo.file, croppingLogo.key)}
          save={(crop) => void upload(croppingLogo.file, croppingLogo.key, crop)}
        />
      )}
      <div className="settings-save" role="region" aria-label={t('Save settings')}>
        <button
          type="button"
          className="primary"
          disabled={busy || uploading}
          onClick={() => {
            const form = document.getElementById('venue-settings') as HTMLFormElement | null;
            if (form) form.requestSubmit();
            else saveSettings();
          }}
        >
          {saved && <Check size={17} />} {t(saved ? 'Saved' : 'Save settings')}
        </button>
        <span role="status">
          {uploading
            ? t('Uploading logo…')
            : busy
              ? t('Saving settings…')
              : saved
                ? t('Your settings are saved.')
                : t('Changes apply to all settings tabs.')}
        </span>
        <div className="settings-save-error">
          <ErrorBox message={saveError || error} />
        </div>
      </div>
    </>
  );
}
