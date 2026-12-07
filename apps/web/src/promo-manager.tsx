import { useState } from 'react';
import { Plus, Pencil, Trash2, ArrowLeft, TicketPercent } from 'lucide-react';
import type { Promo, PromoInput } from '@duckling/contracts';
import { ErrorBox, Switch } from './components';
import { MoneyInput } from './money-input';
import { api, errorMessage, money, useResource } from './lib';
import { useLocale } from './i18n';

const emptyPromo = (): PromoInput => ({
  showOnProducts: false,
  automatic: false,
  categoryIds: [],
  code: '',
  description: '',
  type: 'percent',
  value: 1000,
  minimum: 0,
  maximumDiscount: null,
  maximumUses: null,
  startsAt: null,
  endsAt: null,
  productIds: [],
  invitationIds: [],
  enabled: true,
  combinable: true,
  serviceModes: ['dine-in', 'takeaway'],
});
const localDate = (iso: string | null) => {
  if (!iso) return '';
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
export function PromoManager({ currency: initialCurrency }: { currency: string }) {
  const { t, locale } = useLocale();
  const resource = useResource(async () => {
    const [promos, catalog, invitations] = await Promise.all([
      api.request<Promo[]>('/admin/promotions'),
      api.catalog(),
      api.request<{ id: string; label: string }[]>('/admin/invitations'),
    ]);
    return { promos, catalog, invitations };
  });
  const currency = resource.data?.catalog.settings.currency ?? initialCurrency;
  const [editing, setEditing] = useState<Promo | 'new'>(),
    [value, setValue] = useState<PromoInput>(emptyPromo),
    [page, setPage] = useState('Discount'),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [deleting, setDeleting] = useState<Promo>();
  const [productsOnly, setProductsOnly] = useState(false),
    [invitesOnly, setInvitesOnly] = useState(false);
  function edit(promo: Promo | 'new') {
    setEditing(promo);
    setValue(
      promo === 'new'
        ? emptyPromo()
        : {
            showOnProducts: promo.showOnProducts ?? false,
            automatic: promo.automatic ?? false,
            combinable: promo.combinable ?? true,
            serviceModes: promo.serviceModes ?? ['dine-in', 'takeaway'],
            code: promo.code,
            description: promo.description,
            type: promo.type,
            value: promo.value,
            minimum: promo.minimum,
            maximumDiscount: promo.maximumDiscount,
            maximumUses: promo.maximumUses,
            startsAt: promo.startsAt,
            endsAt: promo.endsAt,
            categoryIds: (promo.categoryIds ?? []).filter((id) =>
              resource.data?.catalog.categories.some((c) => c.id === id),
            ),
            productIds: promo.productIds.filter((id) =>
              resource.data?.catalog.products.some((p) => p.id === id && !p.archived),
            ),
            invitationIds: promo.invitationIds.filter((id) =>
              resource.data?.invitations.some((i) => i.id === id),
            ),
            enabled: promo.enabled,
          },
    );
    setProductsOnly(promo !== 'new' && !!(promo.productIds.length || promo.categoryIds?.length));
    setInvitesOnly(promo !== 'new' && !!promo.invitationIds.length);
    setPage('Discount');
    setError('');
  }
  const field = <K extends keyof PromoInput>(key: K, next: PromoInput[K]) =>
    setValue((current) => ({ ...current, [key]: next }));
  const selection = (
    key: 'productIds' | 'categoryIds' | 'invitationIds',
    id: string,
    checked: boolean,
  ) =>
    field(key, checked ? [...(value[key] ?? []), id] : (value[key] ?? []).filter((v) => v !== id));
  async function save() {
    if (
      (productsOnly && !value.productIds.length && !value.categoryIds?.length) ||
      (invitesOnly && !value.invitationIds.length)
    ) {
      setError(
        t(
          'Choose at least one product or category, and an invitation for each restricted selection.',
        ),
      );
      setPage('Eligibility');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api.request(`/admin/promotions${editing === 'new' ? '' : '/' + editing!.id}`, {
        method: editing === 'new' ? 'POST' : 'PUT',
        body: JSON.stringify({
          ...value,
          productIds: productsOnly ? value.productIds : [],
          categoryIds: productsOnly ? (value.categoryIds ?? []) : [],
          invitationIds: invitesOnly ? value.invitationIds : [],
          ...(editing !== 'new' ? { version: editing!.version } : {}),
        }),
      });
      setEditing(undefined);
      await resource.reload();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="promo-management" aria-label={t('Promo code management')}>
      {editing && <h3>{t(editing === 'new' ? 'New promo code' : 'Edit promo code')}</h3>}
      <ErrorBox message={error || resource.error} />
      {editing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            e.stopPropagation();
            void save();
          }}
        >
          <button
            className="text-button"
            type="button"
            disabled={busy}
            onClick={() => setEditing(undefined)}
          >
            <ArrowLeft size={17} />
            {t('All promo codes')}
          </button>
          <div className="editor-tabs" role="tablist" aria-label={t('Promo code settings')}>
            {['Discount', 'Conditions', 'Eligibility'].map((tab) => (
              <button
                type="button"
                role="tab"
                key={tab}
                aria-selected={page === tab}
                className={page === tab ? 'active' : ''}
                onClick={() => setPage(tab)}
              >
                {t(tab)}
              </button>
            ))}
          </div>
          <div className="promo-editor-fields">
            {page === 'Discount' && (
              <>
                <label>
                  {t('Code')}
                  <input
                    autoFocus
                    required
                    pattern="[A-Za-z0-9_-]{2,40}"
                    maxLength={40}
                    value={value.code}
                    onChange={(e) => field('code', e.target.value.toUpperCase())}
                  />
                </label>
                <label>
                  {t('Description (optional)')}
                  <input
                    maxLength={160}
                    value={value.description}
                    onChange={(e) => field('description', e.target.value)}
                  />
                </label>
                <label className="setting-toggle">
                  <span>{t('Enabled')}</span>
                  <Switch
                    label={t('Enabled')}
                    checked={value.enabled}
                    change={(enabled) => field('enabled', enabled)}
                  />
                </label>
                <label>
                  {t('Discount type')}
                  <select
                    value={value.type}
                    onChange={(e) => {
                      field('type', e.target.value as PromoInput['type']);
                      field('value', e.target.value === 'percent' ? 1000 : 100);
                    }}
                  >
                    <option value="percent">{t('Percentage')}</option>
                    <option value="amount">{t('Fixed amount')}</option>
                  </select>
                </label>
                <label>
                  {t('Discount')}
                  {value.type === 'percent' ? (
                    <input
                      aria-label={t('Percentage')}
                      type="number"
                      min="0.01"
                      max="100"
                      step="0.01"
                      required
                      value={value.value / 100}
                      onChange={(e) => field('value', Math.round(Number(e.target.value) * 100))}
                    />
                  ) : (
                    <MoneyInput
                      label={t('Discount amount')}
                      value={value.value}
                      change={(next) => field('value', next)}
                      currency={currency}
                      maximum={10000000}
                    />
                  )}
                </label>
                {(['showOnProducts', 'automatic'] as const).map((key) => (
                  <div key={key}>
                    <label className="setting-toggle">
                      <span>
                        {t(
                          key === 'automatic'
                            ? 'Apply automatically'
                            : 'Show on guest product cards',
                        )}
                      </span>
                      <Switch
                        label={t(
                          key === 'automatic'
                            ? 'Apply automatically'
                            : 'Show on guest product cards',
                        )}
                        checked={value[key] ?? false}
                        change={(next) => field(key, next)}
                      />
                    </label>
                    <p className="hint">
                      {t(
                        key === 'automatic'
                          ? 'Added when all conditions are met. Customers cannot remove automatic codes.'
                          : 'Show a promo badge on eligible guest products and offer the code in their configurator.',
                      )}
                    </p>
                  </div>
                ))}
                <label className="setting-toggle">
                  <span>{t('Combine with other promo codes')}</span>
                  <Switch
                    label={t('Combine with other promo codes')}
                    checked={value.combinable !== false}
                    change={(next) => field('combinable', next)}
                  />
                </label>
                <p className="hint">
                  {t(
                    'Disabling combination only excludes other promo codes. Order-method and manual discounts still apply.',
                  )}
                </p>
                <p className="hint">
                  {t(
                    'Promo codes apply in the selected order, then the order-method discount, then manual discounts. Cancelled and declined orders release their redemptions.',
                  )}
                </p>
              </>
            )}
            {page === 'Conditions' && (
              <>
                <p className="hint">
                  {t(
                    'The minimum uses the complete basket before discounts. Product restrictions limit the deduction to matching positions.',
                  )}
                </p>
                <label>
                  {t('Minimum order value')}
                  <MoneyInput
                    label={t('Minimum order value')}
                    value={value.minimum}
                    change={(next) => field('minimum', next)}
                    currency={currency}
                    maximum={10000000}
                  />
                </label>
                <label className="setting-toggle">
                  <span>{t('Limit maximum discount')}</span>
                  <Switch
                    label={t('Limit maximum discount')}
                    checked={value.maximumDiscount !== null}
                    change={(enabled) => field('maximumDiscount', enabled ? 1000 : null)}
                  />
                </label>
                {value.maximumDiscount !== null && (
                  <label>
                    {t('Maximum discount')}
                    <MoneyInput
                      label={t('Maximum discount')}
                      value={value.maximumDiscount}
                      change={(next) => field('maximumDiscount', next)}
                      currency={currency}
                      maximum={10000000}
                    />
                  </label>
                )}
                <label className="setting-toggle">
                  <span>{t('Limit redemptions')}</span>
                  <Switch
                    label={t('Limit redemptions')}
                    checked={value.maximumUses !== null}
                    change={(enabled) => field('maximumUses', enabled ? 100 : null)}
                  />
                </label>
                {value.maximumUses !== null && (
                  <label>
                    {t('Maximum number of orders')}
                    <input
                      type="number"
                      min={1}
                      max={10000000}
                      required
                      value={value.maximumUses}
                      onChange={(e) => field('maximumUses', Number(e.target.value))}
                    />
                  </label>
                )}
                <label>
                  {t('Valid from (optional)')}
                  <input
                    type="datetime-local"
                    value={localDate(value.startsAt)}
                    onChange={(e) =>
                      field(
                        'startsAt',
                        e.target.value ? new Date(e.target.value).toISOString() : null,
                      )
                    }
                  />
                </label>
                <label>
                  {t('Valid until (optional)')}
                  <input
                    type="datetime-local"
                    value={localDate(value.endsAt)}
                    onChange={(e) =>
                      field(
                        'endsAt',
                        e.target.value ? new Date(e.target.value).toISOString() : null,
                      )
                    }
                  />
                </label>
                <p className="hint">
                  {t('Dates use this device’s timezone. An empty start or end is unlimited.')}
                </p>
              </>
            )}
            {page === 'Eligibility' && (
              <>
                {resource.data?.catalog.settings.orderMethodsEnabled && (
                  <label>
                    {t('Eligible order methods')}
                    <select
                      value={value.serviceModes?.length === 1 ? value.serviceModes[0] : 'both'}
                      onChange={(e) =>
                        field(
                          'serviceModes',
                          e.target.value === 'both'
                            ? ['dine-in', 'takeaway']
                            : [e.target.value as 'dine-in' | 'takeaway'],
                        )
                      }
                    >
                      <option value="both">{t('Both order methods')}</option>
                      <option value="dine-in">{t('For here')}</option>
                      <option value="takeaway">{t('To take away')}</option>
                    </select>
                  </label>
                )}
                <label>
                  {t('Applies to')}
                  <select
                    value={productsOnly ? 'selected' : 'all'}
                    onChange={(e) => setProductsOnly(e.target.value === 'selected')}
                  >
                    <option value="all">{t('Entire order')}</option>
                    <option value="selected">{t('Selected products')}</option>
                  </select>
                </label>
                {productsOnly && (
                  <fieldset className="promo-selection">
                    <legend>{t('Products and categories')}</legend>
                    {resource.data?.catalog.categories.map((category) => (
                      <div key={category.id}>
                        <label className="promo-category-choice">
                          <input
                            type="checkbox"
                            aria-label={`${t('Entire category')}: ${category.name}`}
                            checked={!!value.categoryIds?.includes(category.id)}
                            onChange={(e) =>
                              selection('categoryIds', category.id, e.target.checked)
                            }
                          />
                          <span>
                            <strong>{category.name}</strong>
                            <small>{t('Entire category, including future products')}</small>
                          </span>
                        </label>
                        {resource
                          .data!.catalog.products.filter(
                            (p) => p.categoryId === category.id && !p.archived,
                          )
                          .map((p) => (
                            <label key={p.id}>
                              <input
                                type="checkbox"
                                checked={
                                  !!value.categoryIds?.includes(category.id) ||
                                  value.productIds.includes(p.id)
                                }
                                disabled={value.categoryIds?.includes(category.id)}
                                onChange={(e) => selection('productIds', p.id, e.target.checked)}
                              />
                              {p.name}
                            </label>
                          ))}
                      </div>
                    ))}
                  </fieldset>
                )}
                <label>
                  {t('Who can redeem?')}
                  <select
                    value={invitesOnly ? 'selected' : 'all'}
                    onChange={(e) => setInvitesOnly(e.target.value === 'selected')}
                  >
                    <option value="all">{t('Everyone')}</option>
                    <option value="selected">{t('Selected invitations')}</option>
                  </select>
                </label>
                {invitesOnly && (
                  <fieldset className="promo-selection">
                    <legend>{t('Invitation links')}</legend>
                    {resource.data?.invitations.map((invite) => (
                      <label key={invite.id}>
                        <input
                          type="checkbox"
                          checked={value.invitationIds.includes(invite.id)}
                          onChange={(e) => selection('invitationIds', invite.id, e.target.checked)}
                        />
                        {invite.label}
                      </label>
                    ))}
                    {!resource.data?.invitations.length && <p>{t('No active invitations.')}</p>}
                  </fieldset>
                )}
              </>
            )}
          </div>
          <footer className="editor-footer">
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => setEditing(undefined)}
            >
              {t('Cancel')}
            </button>
            <button type="submit" className="primary" disabled={busy}>
              {t(busy ? 'Saving…' : 'Save promo code')}
            </button>
          </footer>
        </form>
      ) : (
        <>
          <div className="promo-manager-toolbar">
            <p>{t('Codes keep their original conditions on existing orders.')}</p>
            <button className="primary" type="button" onClick={() => edit('new')}>
              <Plus size={18} />
              {t('New promo code')}
            </button>
          </div>
          <div className="promo-list">
            {resource.data?.promos.map((promo) => (
              <article key={promo.id}>
                <TicketPercent size={22} />
                <div>
                  <strong>{promo.code}</strong>
                  <p>
                    {promo.description ||
                      (promo.type === 'percent'
                        ? `${promo.value / 100} %`
                        : money(promo.value, currency, locale))}
                  </p>
                  <small>
                    {t(promo.enabled ? 'Enabled' : 'Disabled')} · {promo.uses} /{' '}
                    {promo.maximumUses ?? '∞'} {t('redemptions')}
                  </small>
                </div>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`${t('Edit')} ${promo.code}`}
                  onClick={() => edit(promo)}
                >
                  <Pencil size={18} />
                </button>
                <button
                  type="button"
                  className="icon-button danger"
                  aria-label={`${t('Delete')} ${promo.code}`}
                  onClick={() => setDeleting(promo)}
                >
                  <Trash2 size={18} />
                </button>
              </article>
            ))}
          </div>
          {resource.data && !resource.data.promos.length && (
            <p className="empty">{t('No promo codes yet. Create your first code.')}</p>
          )}
        </>
      )}
      {deleting && (
        <div
          role="alertdialog"
          aria-label={t('Delete promo code?')}
          className="promo-delete-confirm"
        >
          <strong>
            {t('Delete promo code?')} {deleting.code}
          </strong>
          <p>{t('Existing orders keep their discount. This code can no longer be redeemed.')}</p>
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={() => setDeleting(undefined)}
          >
            {t('Cancel')}
          </button>
          <button
            type="button"
            className="danger"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await api.request(`/admin/promotions/${deleting.id}`, {
                  method: 'DELETE',
                  body: JSON.stringify({ version: deleting.version }),
                });
                setDeleting(undefined);
                await resource.reload();
              } catch (e) {
                setError(errorMessage(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {t('Delete')}
          </button>
        </div>
      )}
    </section>
  );
}
