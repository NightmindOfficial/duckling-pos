import type { Settings } from '@duckling/contracts';
import { defaultSettings } from '@duckling/contracts/defaults';
import { useLocale } from './i18n';
import { SignaturePicks } from './menu-products';

export function InterfaceAppearance({
  value,
  change,
  area,
}: {
  value: Settings['appearance'];
  change: (value: Settings['appearance']) => void;
  area: 'guest' | 'pos';
}) {
  const { t } = useLocale();
  const field = (area: 'guest' | 'pos', key: string, next: unknown) =>
    change({ ...value, [area]: { ...value[area], [key]: next } });
  const toggle = (area: 'guest' | 'pos', key: string, label: string) => (
    <label className="setting-toggle" key={key}>
      <span>{t(label)}</span>
      <input
        type="checkbox"
        checked={Boolean((value[area] as Record<string, unknown>)[key])}
        onChange={(e) => field(area, key, e.target.checked)}
      />
    </label>
  );
  const select = (
    area: 'guest' | 'pos',
    key: string,
    label: string,
    choices: [string, string][],
  ) => (
    <label key={key}>
      {t(label)}
      <select
        value={String((value[area] as Record<string, unknown>)[key])}
        onChange={(e) => field(area, key, e.target.value)}
      >
        {choices.map(([id, name]) => (
          <option key={id} value={id}>
            {t(name)}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <div className="interface-appearance">
      {[area].map((area) => (
        <section className="appearance-section" key={area}>
          <header>
            <div>
              <h3>{t(area === 'guest' ? 'Guest ordering interface' : 'POS interface')}</h3>
              <p className="hint">
                {t(
                  area === 'guest'
                    ? 'Layout and presentation of the guest menu, on desktop and mobile.'
                    : 'Product grid and navigation for staff. Touch targets stay accessible.',
                )}
              </p>
            </div>
            <button
              type="button"
              className="text-button"
              onClick={() =>
                change({
                  ...value,
                  [area]: {
                    ...defaultSettings.appearance[area],
                    ...(area === 'guest' ? { placeholders: value.guest.placeholders } : {}),
                  },
                })
              }
            >
              {t('Reset appearance')}
            </button>
          </header>
          {area === 'guest' && (
            <>
              {toggle(area, 'showHero', 'Show welcome section')}
              <label>
                {t('Welcome heading')}
                <input
                  maxLength={160}
                  value={value.guest.heroTitle}
                  placeholder={t('A little pause. A good cup.')}
                  onChange={(e) => field(area, 'heroTitle', e.target.value)}
                />
              </label>
              <label>
                {t('Welcome text')}
                <textarea
                  maxLength={300}
                  rows={2}
                  value={value.guest.heroText}
                  onChange={(e) => field(area, 'heroText', e.target.value)}
                />
              </label>
            </>
          )}
          <div className="form-grid">
            {area === 'guest' &&
              select(area, 'layout', 'Product layout', [
                ['grid', 'Grid'],
                ['list', 'List'],
              ])}
            <label>
              {t('Columns on large screens')}
              <select
                value={value[area].columns}
                onChange={(e) => field(area, 'columns', Number(e.target.value))}
              >
                {(area === 'guest' ? [2, 3, 4] : [2, 3, 4, 5, 6]).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            {select(area, 'density', 'Spacing', [
              ['comfortable', 'Comfortable'],
              ['compact', 'Compact'],
            ])}
            <label>
              {t('Text size')}
              <select
                value={value[area].textScale}
                onChange={(e) => field(area, 'textScale', Number(e.target.value))}
              >
                {[90, 100, 110, 120].map((n) => (
                  <option key={n} value={n}>
                    {n}%
                  </option>
                ))}
              </select>
            </label>
            {area === 'guest' &&
              select(area, 'cardStyle', 'Product card style', [
                ['outlined', 'Outlined'],
                ['elevated', 'Soft shadow'],
              ])}
            {area === 'guest' &&
              select(area, 'background', 'Page background', [
                ['warm', 'Warm white'],
                ['white', 'White'],
                ['tinted', 'Theme tint'],
              ])}
            {area === 'guest' &&
              select(area, 'imageShape', 'Image shape', [
                ['landscape', 'Landscape'],
                ['square', 'Square'],
              ])}
            {area === 'pos' &&
              select(area, 'navigation', 'Navigation style', [
                ['expanded', 'Labels and icons'],
                ['compact', 'Compact icons'],
              ])}
          </div>
          {toggle(area, 'showImages', 'Show product images')}
          {toggle(area, 'showDescriptions', 'Show product descriptions')}
          {toggle(area, 'showSearch', 'Show search')}
          {toggle(area, 'showCategoryFilter', 'Show category filters')}
          {area === 'guest' && toggle(area, 'showProductCount', 'Show product count')}
          {area === 'pos' && toggle(area, 'showPrices', 'Show prices on product cards')}
          {area === 'pos' && toggle(area, 'categoryColors', 'Use category colours')}
          {area === 'pos' && toggle(area, 'showClock', 'Show clock in staff header')}
          <div
            className={`appearance-preview preview-${value[area].density}`}
            aria-label={t('Layout preview')}
          >
            <strong>
              {t('Layout preview')} · {value[area].columns} {t('Columns')}
            </strong>
            <div style={{ gridTemplateColumns: `repeat(${value[area].columns}, minmax(0,1fr))` }}>
              {Array.from({ length: value[area].columns }, (_, i) => (
                <article key={i}>
                  {value[area].showImages && <div className="preview-product-gradient" />}
                  <span>
                    {t('Product')} {i + 1}
                  </span>
                  {value[area].showDescriptions && <small>{t('Description')}</small>}
                </article>
              ))}
            </div>
          </div>
          {area === 'guest' && (
            <SignatureAppearance
              value={value.guest.signature}
              change={(signature) => change({ ...value, guest: { ...value.guest, signature } })}
            />
          )}
        </section>
      ))}
    </div>
  );
}

function SignatureAppearance({
  value,
  change,
}: {
  value: Settings['appearance']['guest']['signature'];
  change: (value: Settings['appearance']['guest']['signature']) => void;
}) {
  const { t } = useLocale();
  const field = <K extends keyof typeof value>(key: K, next: (typeof value)[K]) =>
    change({ ...value, [key]: next });
  return (
    <section className="signature-settings">
      <header className="panel-heading">
        <div>
          <h3>Signature Picks</h3>
          <p className="hint">
            {t(
              'A compact spotlight at the start of the menu. Products also stay in their categories.',
            )}
          </p>
        </div>
        <button
          type="button"
          className="text-button"
          onClick={() => change({ ...defaultSettings.appearance.guest.signature })}
        >
          {t('Reset appearance')}
        </button>
      </header>
      <label className="setting-toggle">
        <span>{t('Show Signature Picks')}</span>
        <input
          type="checkbox"
          checked={value.enabled}
          onChange={(e) => field('enabled', e.target.checked)}
        />
      </label>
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
              rows={key.startsWith('title') ? 1 : 2}
              maxLength={key.startsWith('title') ? 160 : 400}
              value={value[key]}
              onChange={(e) => field(key, e.target.value)}
            />
          </label>
        ))}
        <label>
          {t('Spotlight colour')}
          <input
            type="color"
            value={value.color}
            onChange={(e) => field('color', e.target.value)}
          />
        </label>
        <label>
          {t('Spotlight style')}
          <select
            aria-label={t('Spotlight style')}
            value={value.style}
            onChange={(e) => field('style', e.target.value as typeof value.style)}
          >
            <option value="soft">{t('Soft background')}</option>
            <option value="outlined">{t('Outlined')}</option>
            <option value="minimal">{t('Minimal')}</option>
          </select>
        </label>
        <label>
          {t('Spotlight layout')}
          <select
            aria-label={t('Spotlight layout')}
            value={value.layout}
            onChange={(e) => field('layout', e.target.value as typeof value.layout)}
          >
            <option value="row">{t('Horizontal scrolling')}</option>
            <option value="grid">{t('Grid')}</option>
          </select>
        </label>
        <label>
          {t('Spotlight card size')}
          <select
            aria-label={t('Spotlight card size')}
            value={value.cardSize}
            onChange={(e) => field('cardSize', e.target.value as typeof value.cardSize)}
          >
            <option value="compact">{t('Compact')}</option>
            <option value="regular">{t('Regular')}</option>
          </select>
        </label>
        <label>
          {t('Maximum featured products')}
          <input
            type="number"
            min={1}
            max={12}
            value={value.maxItems}
            onChange={(e) => field('maxItems', Number(e.target.value))}
          />
        </label>
      </div>
      {(['showImages', 'showDescriptions', 'showHighlights', 'showIcon'] as const).map((key) => (
        <label className="setting-toggle" key={key}>
          <span>
            {t(
              {
                showImages: 'Show spotlight images',
                showDescriptions: 'Show spotlight descriptions',
                showHighlights: 'Show highlight badges',
                showIcon: 'Show spotlight symbol',
              }[key],
            )}
          </span>
          <input
            type="checkbox"
            checked={value[key]}
            onChange={(e) => field(key, e.target.checked)}
          />
        </label>
      ))}
      <div className="signature-preview" aria-label={t('Spotlight preview')}>
        <SignaturePicks
          catalog={{
            settings: {
              ...defaultSettings,
              appearance: {
                ...defaultSettings.appearance,
                guest: { ...defaultSettings.appearance.guest, signature: value },
              },
            },
            categories: [],
            products: [
              {
                id: 'preview',
                version: 1,
                name: t('Product'),
                description: t('Description'),
                categoryId: 'preview',
                price: 450,
                available: true,
                archived: false,
                image: '',
                color: '#e4ebd9',
                sort: 0,
                groups: [],
                signature: true,
                highlights: ['new'],
                tags: ['vegan'],
              },
            ],
          }}
          category="all"
          search=""
          locked={false}
          choose={() => {}}
        />
      </div>
    </section>
  );
}
