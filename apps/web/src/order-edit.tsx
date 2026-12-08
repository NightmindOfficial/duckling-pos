import { orderPromos } from '@duckling/contracts';
import { useEffect, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  permitsServiceMode,
  configurationServiceModes,
  productOrderable,
  type ServiceMode,
  type Catalog,
  type Order,
} from '@duckling/contracts';
import {
  api,
  checkoutInput,
  errorMessage,
  mergeCartLines,
  cartQuantityViolations,
  quantityLimitMessage,
  validOptions,
  type CartLine,
} from './lib';
import { ErrorBox, Modal } from './components';
import { useLocale } from './i18n';
import { ProductPicker } from './shop';
import { OrderMethod, ServiceModeBadge } from './order-method';

/** A renewable server lease prevents staff transitions throughout editing, not only on save. */
export function OrderEditor({
  token,
  order,
  onClose,
  onSaved,
}: {
  token: string;
  order: Order;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t, locale } = useLocale();
  const [adding, setAdding] = useState(false);
  const [removedPromos, setRemovedPromos] = useState<string[]>([]);
  const [serviceMode, setServiceMode] = useState<ServiceMode | undefined>(order.serviceMode);
  const [catalog, setCatalog] = useState<Catalog>(),
    [lines, setLines] = useState<CartLine[]>([]),
    [note, setNote] = useState(order.note),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [lease, setLease] = useState<{ lease: string; order: Order }>(),
    [picker, setPicker] = useState(''),
    [starting, setStarting] = useState(true);
  const current = useRef(lease);
  current.current = lease;
  useEffect(() => {
    let active = true;
    let owned: string | undefined;
    void (async () => {
      try {
        const c = await api.editCatalog(token);
        // StrictMode replays effects. Do not acquire a lease for the discarded mount.
        if (!active) return;
        const lock = await api.beginEdit(token, order.version);
        owned = lock.lease;
        if (!active) {
          await api.endEdit(token, lock.lease);
          return;
        }
        setLease(lock);
        setCatalog(c);
        setServiceMode(lock.order.serviceMode);
        const append = lock.mode === 'add';
        setAdding(append);
        if (append) setNote('');
        setLines(
          append
            ? []
            : mergeCartLines(
                lock.order.items.map((item) => {
                  const product = c.products.find((p) => p.id === item.productId);
                  if (!product) throw new Error(t('A product is no longer available.'));
                  return {
                    id: crypto.randomUUID(),
                    product,
                    quantity: item.quantity,
                    optionIds: item.options.map((o) => o.id),
                    note: item.note,
                  };
                }),
              ),
        );
      } catch (e) {
        if (active) setError(errorMessage(e));
      } finally {
        if (active) setStarting(false);
      }
    })();
    const timer = setInterval(() => {
      const lock = current.current;
      if (lock)
        void api
          .beginEdit(token, lock.order.version, lock.lease)
          .then((next) => {
            if (active) setLease(next);
          })
          .catch((e) => {
            if (active) {
              setError(errorMessage(e));
              setLease(undefined);
            }
          });
    }, 20000);
    return () => {
      active = false;
      clearInterval(timer);
      if (owned) void api.endEdit(token, owned).catch(() => {});
    };
  }, [token, order.id]);
  async function save() {
    if (!lease) return;
    setBusy(true);
    setError('');
    try {
      await api.saveEdit(token, lease.order.version, lease.lease, {
        ...checkoutInput({ lines, note, key: '', serviceMode }),
        promoCodes: orderPromos(order)
          .filter((p) => p.automatic || !removedPromos.includes(p.code))
          .map((p) => p.code),
      });
      setLease(undefined);
      onSaved();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  const product = catalog?.products.find((p) => p.id === picker);
  const existing = adding ? (lease?.order.items ?? order.items) : [];
  const violations = catalog ? cartQuantityViolations(lines, catalog, serviceMode, existing) : [];
  const canChangeMethod =
    !!catalog?.settings.orderMethodsEnabled && !adding && lease?.order.status === 'pending';
  const conflicts =
    catalog?.settings.orderMethodsEnabled && serviceMode
      ? lines.filter(
          (line) => !configurationServiceModes(line.product, line.optionIds).includes(serviceMode),
        )
      : [];
  const invalid =
    (canChangeMethod && !serviceMode) ||
    conflicts.length > 0 ||
    violations.length > 0 ||
    !lines.length ||
    lines.some(
      (line) =>
        !catalog ||
        !productOrderable(line.product, catalog.categories, catalog.settings.timezone) ||
        !Number.isInteger(line.quantity) ||
        line.quantity < 1 ||
        line.quantity > 20 ||
        !validOptions(
          line.product,
          line.optionIds,
          catalog?.settings.orderMethodsEnabled ? serviceMode : undefined,
        ),
    );
  return (
    <>
      <Modal
        title={t(adding ? 'Add more' : 'Edit order')}
        onClose={() => {
          if (!busy) onClose();
        }}
      >
        <p className="note-callout" role="status">
          {t(
            starting
              ? 'Reserving your order…'
              : lease
                ? adding
                  ? 'Your original order stays unchanged. Additions need barista approval. Your order cannot be marked ready while you add items.'
                  : 'Your order is reserved while you edit. Staff cannot accept it yet.'
                : 'Editing is unavailable. Close this window and try again.',
          )}
        </p>
        <ErrorBox message={error} />
        {violations.length > 0 && (
          <p className="quantity-limit-notice note-callout" role="alert">
            {quantityLimitMessage(violations, locale)}
          </p>
        )}
        {catalog && lease && (
          <>
            {canChangeMethod && (
              <OrderMethod value={serviceMode} change={setServiceMode} disabled={busy} />
            )}
            {conflicts.length > 0 && (
              <div className="note-callout method-conflict-notice" role="alert">
                <strong>{t('Some items are unavailable for this order method.')}</strong>
                <p>
                  {t(
                    'Remove the marked items or choose another order method to save your changes.',
                  )}
                </p>
              </div>
            )}
            {adding && (
              <section className="original-order">
                <h3>{t('Already ordered')}</h3>
                {order.items.map((item, i) => (
                  <p key={i}>
                    {item.quantity} × {item.name}
                    <small>
                      {item.options.map((option) => option.name).join(' · ')} {item.note}
                    </small>
                  </p>
                ))}
              </section>
            )}
            {lines.map((line, i) => (
              <div
                className={`edit-order-line ${conflicts.includes(line) ? 'method-line-conflict' : ''}`}
                key={line.id}
              >
                <div>
                  <strong>{line.product.name}</strong>
                  {catalog.settings.orderMethodsEnabled && (
                    <ServiceModeBadge
                      modes={configurationServiceModes(line.product, line.optionIds)}
                    />
                  )}
                  <small>
                    {line.product.groups
                      .flatMap((g) => g.options)
                      .filter((o) => line.optionIds.includes(o.id))
                      .map((o) => o.name)
                      .join(' · ')}
                  </small>
                </div>
                <label>
                  {t('Quantity')}
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={line.quantity}
                    onChange={(e) =>
                      setLines((v) =>
                        v.map((l, j) => (j === i ? { ...l, quantity: Number(e.target.value) } : l)),
                      )
                    }
                  />
                </label>
                <button
                  className="icon-button danger"
                  aria-label={t('Remove')}
                  onClick={() => setLines((v) => v.filter((_, j) => j !== i))}
                >
                  <Trash2 size={18} />
                </button>
                <label className="edit-line-note">
                  {t('Note')}
                  <input
                    maxLength={300}
                    value={line.note}
                    onChange={(e) =>
                      setLines((v) =>
                        v.map((l, j) => (j === i ? { ...l, note: e.target.value } : l)),
                      )
                    }
                  />
                </label>
              </div>
            ))}
            <label>
              {t('Add a product')}
              <select value="" onChange={(e) => setPicker(e.target.value)}>
                <option value="">{t('Choose a product')}</option>
                {catalog.products
                  .filter(
                    (p) =>
                      productOrderable(p, catalog.categories, catalog.settings.timezone) &&
                      (!catalog.settings.orderMethodsEnabled || permitsServiceMode(p, serviceMode)),
                  )
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              {t(adding ? 'Note for additions' : 'Order note')}
              <textarea maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
            <button className="primary full" disabled={busy || invalid} onClick={() => void save()}>
              {t(busy ? 'Loading…' : adding ? 'Request additions' : 'Save changes')}
            </button>
            {!adding &&
              orderPromos(order).map((promo) => (
                <div className="promo-applied" key={promo.code}>
                  <span>
                    {t('Promo code')}: <strong>{promo.code}</strong>
                  </span>
                  <button
                    type="button"
                    className="text-button"
                    disabled={busy}
                    onClick={() =>
                      !promo.automatic &&
                      setRemovedPromos((current) =>
                        current.includes(promo.code)
                          ? current.filter((c) => c !== promo.code)
                          : [...current, promo.code],
                      )
                    }
                  >
                    {t(
                      promo.automatic
                        ? 'Automatically applied'
                        : removedPromos.includes(promo.code)
                          ? 'Keep code'
                          : 'Remove code',
                    )}
                  </button>
                  {removedPromos.includes(promo.code) && (
                    <p>{t('The discount will be removed when you save.')}</p>
                  )}
                </div>
              ))}
          </>
        )}
      </Modal>
      {product && catalog && (
        <ProductPicker
          alreadyOrdered={[
            ...existing.map((item) => ({ productId: item.productId, quantity: item.quantity })),
            ...lines.map((l) => ({ productId: l.product.id, quantity: l.quantity })),
          ]
            .filter((item) => item.productId === product.id)
            .reduce((sum, item) => sum + item.quantity, 0)}
          serviceMode={catalog.settings.orderMethodsEnabled ? serviceMode : undefined}
          product={product}
          catalog={catalog}
          onClose={() => setPicker('')}
          onAdd={(line) => {
            const next = mergeCartLines([...lines, line]);
            if (next.some((item) => item.quantity > 20))
              setError(t('You can order up to 20 of each product configuration.'));
            else if (cartQuantityViolations(next, catalog, serviceMode, existing).length)
              setError(
                quantityLimitMessage(
                  cartQuantityViolations(next, catalog, serviceMode, existing),
                  locale,
                ),
              );
            else setLines(next);
            setPicker('');
          }}
        />
      )}
    </>
  );
}
