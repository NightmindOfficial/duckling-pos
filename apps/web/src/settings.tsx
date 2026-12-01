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
} from 'lucide-react';
import { contrastText } from '@duckling/contracts/defaults';
import { featurePackages, type Settings } from '@duckling/contracts';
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

export function SettingsPanel({
  settings,
  busy,
  saveError = '',
  save,
  pairing,
  revoke,
}: {
  settings: Settings;
  busy: boolean;
  saveError?: string;
  save: (s: Settings) => Promise<boolean>;
  pairing: () => void;
  revoke: () => void;
}) {
  const { t, locale } = useLocale();
  const [value, setValue] = useState(settings),
    [section, setSection] = useState('Business details'),
    [appearanceTab, setAppearanceTab] = useState('Theme'),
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
    key: 'name' | 'subtitle' | 'address' | 'contact' | 'currency' | 'timezone',
    maxLength: number,
    multiline = false,
  ) => (
    <label>
      {t(label)}
      {multiline ? (
        <textarea
          rows={3}
          value={value[key]}
          maxLength={maxLength}
          onChange={(e) => field(key, e.target.value)}
        />
      ) : (
        <input
          required={['name', 'currency', 'timezone'].includes(key)}
          value={value[key]}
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
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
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
  async function upload(file: File, key: 'logo' | 'smallLogo') {
    setUploading(true);
    setError('');
    try {
      const body = new FormData();
      body.append('image', file);
      const response = await fetch('/api/v1/admin/logos', {
        method: 'POST',
        headers: { 'x-duckling-request': '1' },
        body,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      field(key, result.image);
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
            if (e.target.files?.[0]) void upload(e.target.files[0], key);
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
        <button type="button" className="text-button danger" onClick={() => field(key, '')}>
          {t('Remove')}
        </button>
      )}
    </div>
  );
  const tabs = [
    ['Business details', Store],
    ['Appearance', Palette],
    ['Order acceptance', Clock],
    ['Preparation estimates', Clock],
    ['Pickup codes', Receipt],
    ['Pickup display', Monitor],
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
      </>
    );
  else if (section === 'Appearance')
    content = (
      <>
        <nav className="editor-tabs appearance-tabs" aria-label={t('Appearance sections')}>
          {[
            'Theme',
            'Guest ordering interface',
            'Guest placeholders',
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
        {appearanceTab === 'Guest placeholders' && (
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
    content = (
      <>
        <label className="setting-toggle">
          <span>{t('Accept new guest orders')}</span>
          <Switch
            label={t('Accept new guest orders')}
            checked={value.isOpen}
            change={(enabled) => field('isOpen', enabled)}
          />
        </label>
        {select(
          'Acceptance mode',
          value.acceptanceMode,
          [
            ['manual', 'Manually accept'],
            ['always', 'Always automatically accept'],
            ['schedule', 'Automatically accept on schedule'],
          ],
          (v) => field('acceptanceMode', v as Settings['acceptanceMode']),
        )}
        {value.acceptanceMode === 'schedule' && (
          <>
            <p className="hint">
              {t(
                'Times use the business timezone. Overnight periods continue into the following day. Guests can view this schedule in the shop footer.',
              )}
            </p>
            <ScheduleEditor
              value={value.acceptanceSchedule}
              onChange={(slots) => field('acceptanceSchedule', slots)}
            />
            {select(
              'Outside the schedule',
              value.outsideSchedule,
              [
                ['manual', 'Accept manually'],
                ['closed', 'Close guest ordering'],
                ['automatic', 'Automatically accept'],
              ],
              (v) => field('outsideSchedule', v as Settings['outsideSchedule']),
            )}
          </>
        )}
        {toggle('Separate queue and preparation', value.detailedPreparation, (v) =>
          field('detailedPreparation', v),
        )}
        <p className="hint">
          {t(
            'When disabled, accepted orders go straight to preparation and can be marked ready with one tap.',
          )}
        </p>
      </>
    );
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
      <div className="feature-packages">
        <p className="muted">
          {t('Enable only the workflows your café needs. More packages can be added here later.')}
        </p>
        {featurePackages.map((pack) => (
          <section className="feature-package" key={pack.id}>
            <label className="setting-toggle">
              <span>{t(pack.name)}</span>
              <Switch
                label={t(pack.name)}
                checked={value[pack.setting]}
                change={(enabled) => field(pack.setting, enabled)}
              />
            </label>
            <p>{t(pack.description)}</p>
            <span className="feature-state">{t(value[pack.setting] ? 'Enabled' : 'Disabled')}</span>
            {pack.id === 'order-methods' && (
              <>
                <label className="setting-toggle">
                  <span>{t('Automatic takeaway discount')}</span>
                  <Switch
                    label={t('Automatic takeaway discount')}
                    checked={value.takeawayDiscountEnabled}
                    disabled={!value.pricesEnabled || !value.orderMethodsEnabled}
                    change={(enabled) => field('takeawayDiscountEnabled', enabled)}
                  />
                </label>
                <label>
                  {t('Takeaway discount')} (%)
                  <input
                    type="number"
                    min={0.01}
                    max={100}
                    step={0.01}
                    disabled={
                      !value.pricesEnabled ||
                      !value.orderMethodsEnabled ||
                      !value.takeawayDiscountEnabled
                    }
                    value={value.takeawayDiscountPercent / 100}
                    onChange={(e) =>
                      field('takeawayDiscountPercent', Math.round(Number(e.target.value) * 100))
                    }
                  />
                </label>
                {!value.pricesEnabled && (
                  <p className="hint">{t('Requires the Prices package.')}</p>
                )}
              </>
            )}
            {pack.id === 'prices' && (
              <>
                <div className="form-grid">{text('Currency', 'currency', 3)}</div>
                <label className="setting-toggle">
                  <span>{t('POS discounts')}</span>
                  <Switch
                    label={t('POS discounts')}
                    checked={value.discountsEnabled}
                    disabled={!value.pricesEnabled}
                    change={(enabled) => field('discountsEnabled', enabled)}
                  />
                </label>
                <p className="hint">
                  {t(
                    'Grant optional percentage or fixed discounts on orders or individual basket positions.',
                  )}
                </p>
                <section className="coming-soon">
                  <strong>{t('Taxes')}</strong>
                  <span>{t('Coming soon')}</span>
                  <p>{t('More tax settings within the Prices package.')}</p>
                </section>
              </>
            )}
          </section>
        ))}
        <section className="feature-package coming-soon">
          <strong>{t('Receipt printing')}</strong>
          <span>{t('Coming soon')}</span>
          <p>{t('Connect physical receipt printers.')}</p>
          <Switch label={t('Receipt printing')} checked={false} disabled change={() => {}} />
        </section>
      </div>
    );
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
  return (
    <>
      <div className="page-title">
        <div>
          <h1>{t('Settings')}</h1>
        </div>
      </div>
      <div className="settings-layout">
        <nav className="settings-nav" aria-label={t('Settings')}>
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
        </nav>
        <form
          className="panel settings-form"
          id="venue-settings"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setSaved(false);
            if (!e.currentTarget.reportValidity()) {
              setError(t('Please check the highlighted fields.'));
              return;
            }
            if (
              scheduleOverlaps(value.acceptanceSchedule) ||
              value.acceptanceSchedule.some((slot) => slot.start === slot.end)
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
          }}
        >
          <h2>{t(section)}</h2>
          <ErrorBox message={error} />
          {content}
        </form>
      </div>
      <div className="settings-save" role="region" aria-label={t('Save settings')}>
        <button form="venue-settings" className="primary" disabled={busy || uploading}>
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
