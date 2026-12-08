import { SortableStack, SortableItem, SortHandle } from './sortable-stack';
import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  validAvailability,
  normalizeProductQuantityLimits,
  type Category,
  type Product,
  type ProductInput,
  type OptionGroup,
} from '@duckling/contracts';
import { errorMessage, productPrice } from './lib';
import { MoneyInput } from './money-input';
import { DrinkArt, ErrorBox, Modal, Switch } from './components';
import { useLocale } from './i18n';
import { useBranding } from './branding';
import { AvailabilityEditor } from './availability-editor';
import { FoodInformationEditor } from './food-information';
import { ImageCropper } from './image-cropper';
import { ProductBadges } from './menu-products';
import { ServiceModeEditor } from './service-mode-editor';
import { ProductQuantitySettings } from './product-quantity-settings';
import type { Area } from 'react-easy-crop';

export function ProductEditor({
  product,
  categories,
  currency,
  onClose,
  remove,
  save,
  initialSort = 0,
}: {
  product?: Product;
  categories: Category[];
  currency: string;
  onClose: () => void;
  remove?: () => void;
  save: (product: ProductInput, id?: string) => Promise<void>;
  initialSort?: number;
}) {
  const { t, locale } = useLocale();
  const { timezone, orderMethodsEnabled } = useBranding();
  const [value, setValue] = useState<ProductInput>(() => {
    if (product) {
      const { id: _, version: __, orderable: ___, categoryUnavailable: ____, ...data } = product;
      return normalizeProductQuantityLimits(data, orderMethodsEnabled);
    }
    return {
      name: '',
      description: '',
      categoryId: categories[0]?.id ?? '',
      price: 0,
      available: true,
      archived: false,
      image: '',
      color: '#d9b995',
      sort: initialSort,
      groups: [],
    };
  });
  const [tab, setTab] = useState<'details' | 'options' | 'restrictions' | 'food' | 'highlights'>(
      'details',
    ),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const [cropping, setCropping] = useState<{ file?: File; source?: string }>();
  const tabsRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const nav = tabsRef.current;
    if (!nav) return;
    const revealActiveTab = () => {
      const active = nav.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (!active) return;
      const outer = nav.getBoundingClientRect();
      const inner = active.getBoundingClientRect();
      if (inner.left < outer.left) nav.scrollLeft += inner.left - outer.left;
      else if (inner.right > outer.right) nav.scrollLeft += inner.right - outer.right;
    };
    revealActiveTab();
    const observer = new ResizeObserver(revealActiveTab);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [tab]);
  const field = <K extends keyof ProductInput>(key: K, next: ProductInput[K]) =>
    setValue((previous) =>
      normalizeProductQuantityLimits(
        {
          ...previous,
          [key]: next,
          ...(key === 'serviceModes' && Array.isArray(next) && next.length === 1
            ? {
                groups: previous.groups.map((group) => ({
                  ...group,
                  options: group.options.map(({ serviceModes: _, ...option }) => option),
                })),
              }
            : {}),
        },
        orderMethodsEnabled,
      ),
    );
  const groupField = (index: number, patch: Partial<OptionGroup>) =>
    field(
      'groups',
      value.groups.map((group, i) => (i === index ? { ...group, ...patch } : group)),
    );
  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (
      value.quantityLimits &&
      [
        value.quantityLimits.maximum,
        value.quantityLimits.dineIn,
        value.quantityLimits.takeaway,
      ].some((v) => v !== null && (!Number.isInteger(v) || v < 1 || v > 1000))
    ) {
      setTab('restrictions');
      setError(t('Quantity limits must be whole numbers between 1 and 1000.'));
      return;
    }
    if (!validAvailability(value.availability)) {
      setTab('restrictions');
      setError(t('Availability periods overlap or have identical start and end times.'));
      return;
    }
    if (
      !value.name.trim() ||
      !value.categoryId ||
      !Number.isInteger(value.price) ||
      value.price < 0 ||
      value.price > 100000
    ) {
      setTab('details');
      setError(t('Enter a product name, category and valid price.'));
      return;
    }
    if (
      value.groups.some(
        (g) =>
          !g.name.trim() ||
          g.options.some(
            (o) =>
              !o.name.trim() || !Number.isInteger(o.price) || o.price < -100000 || o.price > 100000,
          ) ||
          !Number.isInteger(g.min) ||
          g.min < 0 ||
          !Number.isInteger(g.max) ||
          g.max < 1 ||
          g.min > g.max ||
          g.min > g.options.length ||
          g.max > 20 ||
          g.options.filter((o) => o.defaultActive).length > g.max,
      )
    ) {
      setTab('options');
      setError(t('Check option names, prices, selection limits and defaults.'));
      return;
    }
    setBusy(true);
    try {
      await save(
        normalizeProductQuantityLimits({ ...value, name: value.name.trim() }, orderMethodsEnabled),
        product?.id,
      );
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function upload(crop: Area) {
    setBusy(true);
    setError('');
    try {
      const body = new FormData();
      body.append('crop', JSON.stringify(crop));
      if (cropping?.file) body.append('image', cropping.file);
      const response = await fetch('/api/v1/admin/media', {
        method: 'POST',
        headers: { 'x-duckling-request': '1' },
        body,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setValue((previous) => ({ ...previous, image: data.image, imageSource: data.imageSource }));
      setCropping(undefined);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function applyCrop(crop: Area) {
    if (cropping?.file) return upload(crop);
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/v1/admin/media/crop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-duckling-request': '1' },
        body: JSON.stringify({ image: cropping?.source, crop }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setValue((previous) => ({
        ...previous,
        image: result.image,
        imageSource: result.imageSource,
      }));
      setCropping(undefined);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Modal
        title={t(product ? 'Edit product' : 'New product')}
        onClose={onClose}
        className="product-editor-modal"
      >
        <form noValidate onSubmit={submit}>
          <nav className="editor-tabs" ref={tabsRef} aria-label={t('Product editor')}>
            <button
              type="button"
              className={tab === 'details' ? 'active' : ''}
              aria-pressed={tab === 'details'}
              onClick={() => setTab('details')}
            >
              {t('Product details')}
            </button>
            <button
              type="button"
              className={tab === 'options' ? 'active' : ''}
              aria-pressed={tab === 'options'}
              onClick={() => setTab('options')}
            >
              {t('Options')} <span>{value.groups.length}</span>
            </button>
            <button
              type="button"
              className={tab === 'highlights' ? 'active' : ''}
              aria-pressed={tab === 'highlights'}
              onClick={() => setTab('highlights')}
            >
              {t('Product highlights')}
            </button>
            <button
              type="button"
              className={tab === 'restrictions' ? 'active' : ''}
              aria-pressed={tab === 'restrictions'}
              onClick={() => setTab('restrictions')}
            >
              {t('Order restrictions')}
            </button>
            <button
              type="button"
              className={tab === 'food' ? 'active' : ''}
              aria-pressed={tab === 'food'}
              onClick={() => setTab('food')}
            >
              {t('Product tags')}
            </button>
          </nav>
          <ErrorBox message={error} />
          <div className="editor-body">
            {tab === 'details' ? (
              <>
                <div className="form-grid">
                  <label>
                    {t('Name')}
                    <input
                      autoFocus
                      required
                      maxLength={120}
                      value={value.name}
                      onChange={(e) => field('name', e.target.value)}
                    />
                  </label>
                  <label>
                    {t('Category')}
                    <select
                      value={value.categoryId}
                      onChange={(e) => field('categoryId', e.target.value)}
                    >
                      {categories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label>
                  {t('Description')}
                  <textarea
                    rows={3}
                    maxLength={1000}
                    value={value.description}
                    onChange={(e) => field('description', e.target.value)}
                    placeholder={t('A short description for the guest menu')}
                  />
                </label>
                <div className="form-grid">
                  <label>
                    {t('Price')} ({currency})
                    <MoneyInput
                      label={`${t('Price')} (${currency})`}
                      currency={currency}
                      value={value.price}
                      change={(next) => field('price', next)}
                    />
                  </label>
                  <label>
                    {t('Colour')}
                    <input
                      type="color"
                      value={value.color}
                      onChange={(e) => field('color', e.target.value)}
                    />
                  </label>
                </div>
                <section className="product-media-editor">
                  <div className="product-thumbnail" style={{ background: value.color }}>
                    <DrinkArt
                      name={value.name}
                      color={value.color}
                      categoryColor={
                        categories.find((category) => category.id === value.categoryId)?.color
                      }
                      image={value.image}
                    />
                  </div>
                  <div>
                    <label>
                      {t('Upload image')}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        disabled={busy}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            if (file.size > 15 * 1024 * 1024)
                              setError(t('Choose an image up to 15 MB.'));
                            else {
                              setError('');
                              setCropping({ file });
                            }
                          }
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <p className="hint">PNG, JPEG, WebP · 15 MB</p>
                    {value.image && (
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => {
                          setError('');
                          setCropping({ source: value.imageSource || value.image });
                        }}
                      >
                        {t('Adjust image focus')}
                      </button>
                    )}
                    {value.image && (
                      <button
                        type="button"
                        className="text-button danger"
                        onClick={() =>
                          setValue((previous) => ({ ...previous, image: '', imageSource: '' }))
                        }
                      >
                        {t('Remove image')}
                      </button>
                    )}
                  </div>
                </section>
                <div className="product-state-editor">
                  <label className="setting-toggle">
                    <span>{t('Available')}</span>
                    <input
                      type="checkbox"
                      checked={value.available}
                      onChange={(e) => field('available', e.target.checked)}
                    />
                  </label>
                  <label className="setting-toggle">
                    <span>{t('Archived')}</span>
                    <input
                      type="checkbox"
                      checked={value.archived}
                      onChange={(e) => field('archived', e.target.checked)}
                    />
                  </label>
                  <label className="setting-toggle signature-setting">
                    <span>Signature Picks</span>
                    <input
                      type="checkbox"
                      checked={value.signature ?? false}
                      onChange={(e) => field('signature', e.target.checked)}
                    />
                  </label>

                  <p className="hint">
                    {t('Archived products stay in order history and are hidden from the menu.')}
                  </p>
                </div>
              </>
            ) : tab === 'highlights' ? (
              <fieldset className="highlight-editor">
                <legend>{t('Product highlights')}</legend>
                {(['new', 'bestseller', 'limited'] as const).map((highlight) => (
                  <label className="highlight-switch-row" key={highlight}>
                    <ProductBadges product={{ highlights: [highlight] }} />
                    <Switch
                      label={t(
                        { new: 'New', bestseller: 'Bestseller', limited: 'Limited' }[highlight],
                      )}
                      checked={value.highlights?.includes(highlight) ?? false}
                      change={(enabled) =>
                        field(
                          'highlights',
                          enabled
                            ? [...(value.highlights ?? []), highlight]
                            : value.highlights?.filter((item) => item !== highlight),
                        )
                      }
                    />
                  </label>
                ))}
              </fieldset>
            ) : tab === 'restrictions' ? (
              <>
                {orderMethodsEnabled && (
                  <ServiceModeEditor
                    value={value.serviceModes}
                    change={(next) => field('serviceModes', next)}
                  />
                )}
                <ProductQuantitySettings
                  value={value.quantityLimits}
                  methodsEnabled={orderMethodsEnabled}
                  serviceModes={value.serviceModes}
                  change={(next) => field('quantityLimits', next)}
                />
                <h3>{t('Ordering periods')}</h3>
                <AvailabilityEditor
                  timezone={timezone}
                  value={value.availability}
                  onChange={(next) => field('availability', next)}
                />
              </>
            ) : tab === 'food' ? (
              <>
                <FoodInformationEditor
                  value={value}
                  onChange={(next) =>
                    setValue((previous) => ({
                      ...previous,
                      tags: next.tags,
                    }))
                  }
                />
              </>
            ) : (
              <>
                <div className="panel-heading">
                  <div>
                    <h3>{t('Option groups')}</h3>
                    <p className="hint">
                      {t('Group choices such as size, milk or extras. Defaults are optional.')}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="secondary"
                    disabled={value.groups.length >= 10}
                    onClick={() =>
                      field('groups', [
                        ...value.groups,
                        { id: crypto.randomUUID(), name: '', min: 0, max: 1, options: [] },
                      ])
                    }
                  >
                    <Plus size={16} />
                    {t('Add group')}
                  </button>
                </div>
                {!value.groups.length && (
                  <p className="editor-empty">
                    {t('No options needed? This product is ready to save.')}
                  </p>
                )}
                <SortableStack
                  ids={value.groups.map((group) => group.id)}
                  change={(ids) =>
                    field(
                      'groups',
                      ids.map((id) => value.groups.find((group) => group.id === id)!),
                    )
                  }
                >
                  {value.groups.map((group, index) => (
                    <SortableItem key={group.id} id={group.id}>
                      <fieldset className="group-editor" key={group.id}>
                        <legend>{group.name || `${t('Option group')} ${index + 1}`}</legend>
                        <SortHandle label={`${t('Move option group')}: ${group.name}`} />
                        <div className="group-heading">
                          <label>
                            {t('Option group')}
                            <input
                              required
                              maxLength={80}
                              value={group.name}
                              onChange={(e) => groupField(index, { name: e.target.value })}
                            />
                          </label>
                          <label>
                            {t('Minimum')}
                            <input
                              type="number"
                              min={0}
                              max={group.max}
                              value={group.min}
                              onChange={(e) => groupField(index, { min: Number(e.target.value) })}
                            />
                          </label>
                          <label>
                            {t('Maximum')}
                            <input
                              type="number"
                              min={1}
                              max={20}
                              value={group.max}
                              onChange={(e) => groupField(index, { max: Number(e.target.value) })}
                            />
                          </label>
                          <button
                            type="button"
                            className="icon-button danger"
                            aria-label={t('Remove group')}
                            onClick={() =>
                              field(
                                'groups',
                                value.groups.filter((_, i) => i !== index),
                              )
                            }
                          >
                            <Trash2 size={17} />
                          </button>
                        </div>
                        <p className="hint">
                          {t(
                            group.min === 0
                              ? 'Guests may skip this group.'
                              : 'Guests must choose at least the minimum number of options.',
                          )}
                        </p>
                        <div className="option-rows">
                          <SortableStack
                            ids={group.options.map((option) => option.id)}
                            change={(ids) =>
                              groupField(index, {
                                options: ids.map((id) =>
                                  group.options.find((option) => option.id === id)!,
                                ),
                              })
                            }
                          >
                            {group.options.map((option, i) => {
                              const change = (patch: Partial<typeof option>) =>
                                groupField(index, {
                                  options: group.options.map((item, j) =>
                                    j === i ? { ...item, ...patch } : item,
                                  ),
                                });
                              return (
                                <SortableItem key={option.id} id={option.id}>
                                  <div
                                    className={`option-management-row ${option.available === false ? 'unavailable' : ''}`}
                                    key={option.id}
                                  >
                                    <SortHandle label={`${t('Move option')}: ${option.name}`} />
                                    <label>
                                      {t('Option name')}
                                      <input
                                        required
                                        maxLength={80}
                                        value={option.name}
                                        onChange={(e) => change({ name: e.target.value })}
                                      />
                                    </label>
                                    <label>
                                      {t('Extra price')} ({currency})
                                      <MoneyInput
                                        label={`${t('Extra price')} (${currency})`}
                                        currency={currency}
                                        value={option.price}
                                        allowNegative
                                        change={(price) => change({ price })}
                                      />
                                    </label>
                                    <label className="option-check">
                                      <Switch
                                        label={t('Default active')}
                                        checked={option.defaultActive ?? false}
                                        change={(enabled) => change({ defaultActive: enabled })}
                                      />
                                      {t('Default active')}
                                    </label>
                                    <label className="option-check">
                                      <Switch
                                        label={t('Available')}
                                        checked={option.available !== false}
                                        change={(enabled) => change({ available: enabled })}
                                      />
                                      {t('Available')}
                                    </label>
                                    <button
                                      type="button"
                                      className="icon-button danger"
                                      aria-label={t('Remove option')}
                                      onClick={() =>
                                        groupField(index, {
                                          options: group.options.filter((_, j) => j !== i),
                                        })
                                      }
                                    >
                                      <Trash2 size={16} />
                                    </button>
                                    {orderMethodsEnabled && value.serviceModes?.length !== 1 && (
                                      <ServiceModeEditor
                                        value={option.serviceModes}
                                        change={(next) => change({ serviceModes: next })}
                                      />
                                    )}
                                    <details className="option-food-editor">
                                      <summary>
                                        {t('Product tags')} · {option.tags?.length ?? 0}
                                      </summary>
                                      <FoodInformationEditor
                                        value={option}
                                        onChange={(next) => change({ tags: next.tags })}
                                      />
                                    </details>
                                  </div>
                                </SortableItem>
                              );
                            })}
                          </SortableStack>
                        </div>
                        <button
                          type="button"
                          className="text-button"
                          disabled={group.options.length >= 20}
                          onClick={() =>
                            groupField(index, {
                              options: [
                                ...group.options,
                                {
                                  id: crypto.randomUUID(),
                                  name: '',
                                  price: 0,
                                  available: true,
                                  defaultActive: false,
                                },
                              ],
                            })
                          }
                        >
                          <Plus size={15} />
                          {t('Add option')}
                        </button>
                      </fieldset>
                    </SortableItem>
                  ))}
                </SortableStack>
              </>
            )}
          </div>
          <footer className="editor-footer">
            {remove && (
              <button type="button" className="text-button danger" disabled={busy} onClick={remove}>
                {t('Delete product')}
              </button>
            )}
            <div>
              <strong>{value.name || t('New product')}</strong>
              <small>
                {productPrice(value.price, currency, locale)} ·{' '}
                {t(value.archived ? 'Archived' : value.available ? 'Available' : 'Not available')}
              </small>
            </div>
            <button type="button" className="secondary" onClick={onClose}>
              {t('Cancel')}
            </button>
            <button className="primary" disabled={busy}>
              {t(busy ? 'Loading…' : 'Save')}
            </button>
          </footer>
        </form>
      </Modal>
      {cropping && (
        <ImageCropper
          {...cropping}
          busy={busy}
          error={error}
          save={(crop) => void applyCrop(crop)}
          close={() => setCropping(undefined)}
        />
      )}
    </>
  );
}
