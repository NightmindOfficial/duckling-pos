import { ApiError } from '@duckling/contracts/client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useLocation } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  ChevronLeft,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  Printer,
  Clock,
  Coffee,
  CheckCircle2,
} from 'lucide-react';
import { type Catalog, type Order, type Product, type Session } from '@duckling/contracts';
import {
  Brand,
  Connection,
  DrinkArt,
  Empty,
  ErrorBox,
  Footer,
  Language,
  Modal,
  Status,
} from './components';
import {
  api,
  checkoutInput,
  errorMessage,
  lineTotal,
  money,
  newDraft,
  readDraft,
  statusKeys,
  useLive,
  useResource,
  validOptions,
  type CartLine,
} from './lib';
import { useLocale } from './i18n';
import { PinLogin } from './pin';
import { ActiveOrders, rememberOrder } from './active-orders';
import { OrderEditor } from './order-edit';
import { ReceiptContent } from './receipt';
import { TrackerAnimation } from './tracker-animation';
import { useBranding, applyBranding } from './branding';

export interface Info {
  setupRequired: boolean;
  version: string;
  sourceUrl: string;
  settings: Catalog['settings'];
  ordering?: { isOpen: boolean; autoAccept: boolean; inSchedule: boolean };
}
export function Invitation() {
  const navigate = useNavigate(),
    { t } = useLocale();
  const [error, setError] = useState('');
  useEffect(() => {
    const code = location.hash.slice(1);
    if (!code) {
      setError('This invitation is invalid.');
      return;
    }
    void api
      .redeem(code)
      .then(() => {
        history.replaceState(null, '', '/');
        navigate('/', { replace: true });
      })
      .catch((e) => setError(errorMessage(e)));
  }, [navigate]);
  return (
    <main className="access-page">
      <Brand />
      <div className="access-card">
        <h1>{t(error ? 'Invalid invitation' : 'Connecting…')}</h1>
        <ErrorBox message={error} />
        <Link to="/">{t('Menu')}</Link>
      </div>
    </main>
  );
}
export function Access({ setup = false }: { setup?: boolean }) {
  const { t } = useLocale(),
    navigate = useNavigate(),
    info = useResource(() => api.info());
  const [username, setUsername] = useState(''),
    [password, setPassword] = useState(''),
    [code, setCode] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [pinMode, setPinMode] = useState(false);
  const configure = setup || info.data?.setupRequired;
  function signedIn(session: Session) {
    if (session.role === 'admin') navigate('/admin');
    else location.assign(`/operations/#/${session.role === 'kitchen' ? 'kitchen' : 'pos'}`);
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const session = configure
        ? await api.request<Session>('/setup', {
            method: 'POST',
            body: JSON.stringify({ username, password, code }),
          })
        : await api.login(username, password);
      signedIn(session);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="access-page">
      <header>
        <Brand />
        <Language />
      </header>
      <div className="access-card">
        <div className="eyebrow">
          {info.data?.settings.name} · {t('Team')}
        </div>
        <h1>{t(configure ? 'Set up your café' : 'Welcome back')}</h1>
        <p>
          {t(
            configure
              ? 'The setup code is printed in your server terminal.'
              : 'A good day starts here.',
          )}
        </p>
        <ErrorBox message={error} />
        {!configure && (
          <div className="login-tabs">
            <button
              type="button"
              className={!pinMode ? 'active' : ''}
              onClick={() => setPinMode(false)}
            >
              {t('Password')}
            </button>
            <button
              type="button"
              className={pinMode ? 'active' : ''}
              onClick={() => setPinMode(true)}
            >
              {t('Quick PIN login')}
            </button>
          </div>
        )}
        {pinMode && !configure ? (
          <PinLogin onSuccess={signedIn} />
        ) : (
          <form onSubmit={submit}>
            {configure && (
              <label>
                {t('Setup code')}
                <input
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  autoComplete="off"
                />
              </label>
            )}
            <label>
              {t('Username')}
              <input
                required
                minLength={2}
                maxLength={50}
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </label>
            <label>
              {t('Password')}
              <input
                required
                type="password"
                minLength={12}
                maxLength={200}
                placeholder={t('At least 12 characters')}
                autoComplete={configure ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <button className="primary" disabled={busy}>
              {t(busy ? 'Loading…' : configure ? 'Create owner account' : 'Sign in')}
              <ArrowRight size={18} />
            </button>
          </form>
        )}
        <Link className="subtle-link" to="/">
          ← {t('Menu')}
        </Link>
      </div>
      <Footer sourceUrl={info.data?.sourceUrl} />
    </main>
  );
}
export function ProductPicker({
  product,
  catalog,
  onAdd,
  onClose,
}: {
  product: Product;
  catalog: Catalog;
  onAdd: (line: CartLine) => void;
  onClose: () => void;
}) {
  const { t, locale } = useLocale();
  const [optionIds, setOptions] = useState<string[]>(() =>
      product.groups.flatMap((g) => g.options.filter((o) => o.defaultActive).map((o) => o.id)),
    ),
    [quantity, setQuantity] = useState(1),
    [note, setNote] = useState('');
  const valid = validOptions(product, optionIds),
    price =
      product.price +
      product.groups
        .flatMap((g) => g.options)
        .filter((o) => optionIds.includes(o.id))
        .reduce((n, o) => n + o.price, 0);
  function toggle(group: Product['groups'][number], id: string) {
    setOptions((current) =>
      current.includes(id)
        ? current.filter((x) => x !== id)
        : group.max === 1
          ? [...current.filter((x) => !group.options.some((o) => o.id === x)), id]
          : [...current, id],
    );
  }
  return (
    <Modal title={product.name} onClose={onClose}>
      <DrinkArt name={product.name} color={product.color} image={product.image} />
      <p className="muted">{product.description}</p>
      {product.groups.map((group) => (
        <fieldset className="option-group" key={group.id}>
          <legend>
            {group.name}
            <small>
              {t(group.min ? 'Required' : 'Optional')} · {group.min}–{group.max}
            </small>
          </legend>
          {group.options.map((option) => (
            <label
              className={`option ${optionIds.includes(option.id) ? 'selected' : ''}`}
              key={option.id}
            >
              <input
                type={group.max === 1 ? 'radio' : 'checkbox'}
                name={group.id}
                checked={optionIds.includes(option.id)}
                disabled={
                  !optionIds.includes(option.id) &&
                  group.max > 1 &&
                  group.options.filter((o) => optionIds.includes(o.id)).length >= group.max
                }
                onChange={() => toggle(group, option.id)}
              />
              <span>{option.name}</span>
              {catalog.settings.pricesEnabled && option.price > 0 && (
                <small>+ {money(option.price, catalog.settings.currency, locale)}</small>
              )}
            </label>
          ))}
        </fieldset>
      ))}
      <label>
        {t('Note')}
        <input
          maxLength={300}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t('Anything we should know?')}
        />
      </label>
      <div className="picker-actions">
        <div className="quantity">
          <button onClick={() => setQuantity((n) => Math.max(1, n - 1))} aria-label={t('Remove')}>
            <Minus size={16} />
          </button>
          <strong>{quantity}</strong>
          <button
            onClick={() => setQuantity((n) => Math.min(20, n + 1))}
            aria-label={t('Quantity')}
          >
            <Plus size={16} />
          </button>
        </div>
        <button
          className="primary"
          disabled={!valid}
          onClick={() => onAdd({ id: crypto.randomUUID(), product, quantity, optionIds, note })}
        >
          {t('Add to order')}
          {catalog.settings.pricesEnabled && (
            <span>{money(price * quantity, catalog.settings.currency, locale)}</span>
          )}
        </button>
      </div>
      {!valid && <p className="hint">{t('Please choose the required options.')}</p>}
    </Modal>
  );
}
export function Shop() {
  const { t, locale } = useLocale(),
    navigate = useNavigate();
  const [catalog, setCatalog] = useState<Catalog>(),
    [session, setSession] = useState<Session>(),
    [accessError, setAccessError] = useState('');
  const [info, setInfo] = useState<{ data?: Info }>({});
  const [draft, setDraft] = useState(readDraft),
    [category, setCategory] = useState('all'),
    [search, setSearch] = useState(''),
    [picker, setPicker] = useState<Product>(),
    [review, setReview] = useState(false),
    [mobileCart, setMobileCart] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [menuChanged, setMenuChanged] = useState(false);
  const reload = useCallback(async () => {
    try {
      const initial = await api.bootstrap();
      setInfo({ data: initial.info });
      if (initial.accessError)
        throw new ApiError(
          initial.accessError.status,
          initial.accessError.code,
          initial.accessError.message,
        );
      const s = initial.session,
        c = initial.catalog;
      if (!s || !c) throw new ApiError(403, 'FORBIDDEN', 'Display access only.');
      setSession(s);
      setCatalog(c);
      applyBranding(c.settings);
      setAccessError('');
    } catch (e) {
      setAccessError(
        e instanceof ApiError && e.code === 'INVALID_INVITATION'
          ? 'Invalid invitation'
          : errorMessage(e),
      );
      if (e instanceof ApiError && [401, 403].includes(e.status)) {
        setCatalog(undefined);
        setSession(undefined);
      }
    }
  }, []);
  useEffect(() => {
    void reload();
    window.addEventListener('duckling-reconnected', reload);
    return () => window.removeEventListener('duckling-reconnected', reload);
  }, [reload]);
  useEffect(() => localStorage.setItem('duckling.cart', JSON.stringify(draft)), [draft]);
  const live = useLive(
    () => {
      if (session) void reload();
    },
    undefined,
    !!session,
  );
  if (info.data?.setupRequired) return <Navigate to="/setup" replace />;
  const total = draft.lines.reduce((n, l) => n + lineTotal(l), 0),
    count = draft.lines.reduce((n, l) => n + l.quantity, 0),
    locked = !!draft.submission;
  function edit(change: Partial<typeof draft>) {
    if (locked) return;
    setDraft((current) => ({ ...current, ...change, key: crypto.randomUUID() }));
    setError('');
  }
  async function submit() {
    if (busy) return;
    setBusy(true);
    setError('');
    const submission = draft.submission ?? checkoutInput(draft);
    const sending = { ...draft, submission };
    setDraft(sending);
    localStorage.setItem('duckling.cart', JSON.stringify(sending));
    try {
      const result = await api.checkout(submission, draft.key);
      setDraft(newDraft());
      localStorage.removeItem('duckling.cart');
      rememberOrder(result.trackingToken, result.order);
      navigate(`/track#${result.trackingToken}`);
    } catch (e) {
      if (e instanceof ApiError && e.status >= 400 && e.status < 500) {
        setDraft((current) => ({ ...current, submission: undefined }));
        if (['CATALOG_CHANGED', 'PRODUCT_UNAVAILABLE'].includes(e.code)) {
          setMenuChanged(true);
          setError(t('The menu changed. Update and review your cart before ordering.'));
        } else setError(e.message);
      } else setError(t('Your order may have arrived. Retry to check it safely.'));
    } finally {
      setBusy(false);
    }
  }
  async function updateCart() {
    try {
      const current = await api.catalog();
      setCatalog(current);
      edit({
        lines: draft.lines.map((line) => {
          const product = current.products.find((p) => p.id === line.product.id);
          return product
            ? {
                ...line,
                product,
                optionIds: line.optionIds.filter((id) =>
                  product.groups.some((g) => g.options.some((o) => o.id === id)),
                ),
              }
            : line;
        }),
      });
      setMenuChanged(false);
      setError(t('Review your choices after updating.'));
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  const invalid = draft.lines.some((line) => {
    const p = catalog?.products.find((p) => p.id === line.product.id);
    return !p || !p.available || p.archived || !validOptions(p, line.optionIds);
  });
  const basket = (
    <>
      <div className="basket-heading">
        <div>
          <span className="eyebrow">A LITTLE SOMETHING GOOD</span>
          <h2>
            {t('Your order')} <span className="count">{count}</span>
          </h2>
        </div>
        <ShoppingBag size={23} />
      </div>
      {draft.lines.length === 0 ? (
        <Empty
          title={t('Start with something good.')}
          description={t('Your basket is waiting for its first coffee.')}
        />
      ) : (
        <>
          <div className="basket-lines">
            {draft.lines.map((line) => (
              <article className="basket-line" key={line.id}>
                <div className="mini-cup" style={{ background: line.product.color }}>
                  <Coffee size={25} />
                </div>
                <div className="line-content">
                  <strong>{line.product.name}</strong>
                  <small>
                    {line.product.groups
                      .flatMap((g) => g.options)
                      .filter((o) => line.optionIds.includes(o.id))
                      .map((o) => o.name)
                      .join(' · ')}
                  </small>
                  {line.note && <small>{line.note}</small>}
                  <div className="quantity">
                    <button
                      disabled={locked}
                      onClick={() =>
                        edit({
                          lines: draft.lines.flatMap((l) =>
                            l.id !== line.id
                              ? [l]
                              : l.quantity > 1
                                ? [{ ...l, quantity: l.quantity - 1 }]
                                : [],
                          ),
                        })
                      }
                      aria-label={t('Remove')}
                    >
                      <Minus size={13} />
                    </button>
                    <span>{line.quantity}</span>
                    <button
                      disabled={locked || line.quantity >= 20}
                      onClick={() =>
                        edit({
                          lines: draft.lines.map((l) =>
                            l.id === line.id ? { ...l, quantity: l.quantity + 1 } : l,
                          ),
                        })
                      }
                      aria-label={t('Quantity')}
                    >
                      <Plus size={13} />
                    </button>
                  </div>
                </div>
                <div className="line-price">
                  {catalog?.settings.pricesEnabled && (
                    <strong>{money(lineTotal(line), catalog.settings.currency, locale)}</strong>
                  )}
                  <button
                    className="icon-button"
                    disabled={locked}
                    onClick={() => edit({ lines: draft.lines.filter((l) => l.id !== line.id) })}
                    aria-label={t('Remove')}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </article>
            ))}
          </div>
          <label className="order-note">
            {t('Order note')}
            <textarea
              maxLength={500}
              rows={2}
              disabled={locked}
              value={draft.note}
              onChange={(e) => edit({ note: e.target.value })}
              placeholder={t('Anything we should know?')}
            />
          </label>
          <div className="basket-total">
            <span>{t(catalog?.settings.pricesEnabled ? 'Total' : 'Free of charge')}</span>
            {catalog?.settings.pricesEnabled ? (
              <strong>{money(total, catalog.settings.currency, locale)}</strong>
            ) : (
              <Check size={20} />
            )}
          </div>
          <ErrorBox message={error}>
            {menuChanged && <button onClick={() => void updateCart()}>{t('Update cart')}</button>}
          </ErrorBox>
          {locked ? (
            <button className="primary full" onClick={() => void submit()} disabled={busy}>
              {t(busy ? 'Checking your order…' : 'Check order again')}
            </button>
          ) : (
            <button
              className="primary full"
              disabled={invalid || !(catalog?.ordering?.isOpen ?? catalog?.settings.isOpen)}
              onClick={() => setReview(true)}
            >
              {t('Review order')}
              <ArrowRight size={18} />
            </button>
          )}
        </>
      )}
      <p className="basket-footnote">
        <span className="small-dot" />
        {t('Your cart is saved on this device.')}
      </p>
    </>
  );
  return (
    <div className="shop-page">
      <header className="shop-header">
        <Brand />
        <nav>
          <span className="header-note">YOUR NEIGHBOURHOOD COFFEE RITUAL</span>
          <Language />
          {session && <Connection live={live} />}
          <Link className="staff-link" to="/login">
            {t('Staff sign in')}
            <ArrowRight size={15} />
          </Link>
        </nav>
      </header>
      <div className="shop-layout">
        <main className="menu-main">
          <section className="hero">
            <div className="eyebrow">
              <span className="small-dot" />
              {info.data?.settings.name ?? ''}
            </div>
            <h1>{t('A little pause. A good cup.')}</h1>
            <p>{info.data?.settings.subtitle ?? t('Made with care, enjoyed together.')}</p>
            <div className="hero-stamp">
              <DuckStamp />
            </div>
          </section>
          {!catalog ? (
            <section className="invitation-panel">
              <Empty
                title={t(
                  accessError
                    ? accessError === 'Invalid invitation'
                      ? 'Invalid invitation'
                      : 'Open your invitation'
                    : 'Connecting…',
                )}
                description={
                  accessError
                    ? t(
                        'This little café is by invitation. Open the link your host shared to see the menu.',
                      )
                    : undefined
                }
              />
            </section>
          ) : (
            <>
              {!(catalog.ordering?.isOpen ?? catalog.settings.isOpen) && (
                <div className="closed-notice">
                  <Clock size={20} />
                  <div>
                    <strong>{t('The café is taking a break.')}</strong>
                    <p>{t('You can browse the menu. Ordering will be back soon.')}</p>
                  </div>
                </div>
              )}
              <div className="menu-toolbar">
                <div className="category-tabs">
                  <button
                    className={category === 'all' ? 'active' : ''}
                    onClick={() => setCategory('all')}
                  >
                    {t('All')}
                  </button>
                  {catalog.categories.map((c) => (
                    <button
                      key={c.id}
                      style={{ background: c.color, color: '#213c33' }}
                      className={category === c.id ? 'active' : ''}
                      onClick={() => setCategory(c.id)}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
                <label className="search">
                  <Search size={17} />
                  <input
                    aria-label={t('Search menu')}
                    placeholder={t('Search menu')}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
              </div>
              <div className="section-heading">
                <h2>
                  {category === 'all'
                    ? t('Choose your favourites')
                    : catalog.categories.find((c) => c.id === category)?.name}
                </h2>
                <span>
                  {catalog.products.filter((p) => !p.archived).length} {t('Products').toLowerCase()}
                </span>
              </div>
              {catalog.categories
                .filter((c) => category === 'all' || c.id === category)
                .map((c) => {
                  const products = catalog.products
                    .filter(
                      (p) =>
                        !p.archived &&
                        p.categoryId === c.id &&
                        `${p.name} ${p.description}`.toLowerCase().includes(search.toLowerCase()),
                    )
                    .sort((a, b) => a.sort - b.sort);
                  return (
                    products.length > 0 && (
                      <section key={c.id} className="menu-category-group" aria-label={c.name}>
                        {category === 'all' && (
                          <h3 className="menu-category-title">
                            <span style={{ background: c.color }} />
                            {c.name}
                          </h3>
                        )}
                        <div className="product-grid">
                          {products.map((product) => (
                            <button
                              className={`product-card ${product.available ? '' : 'sold-out'}`}
                              key={product.id}
                              disabled={!product.available || locked}
                              onClick={() => setPicker(product)}
                            >
                              <div className="product-visual">
                                <DrinkArt
                                  name={product.name}
                                  color={product.color}
                                  image={product.image}
                                />
                                <span className="product-add">
                                  {product.available ? <Plus size={20} /> : t('Not available')}
                                </span>
                              </div>
                              <div className="product-info">
                                <div>
                                  <h3>{product.name}</h3>
                                  {catalog.settings.pricesEnabled && (
                                    <strong>
                                      {money(product.price, catalog.settings.currency, locale)}
                                    </strong>
                                  )}
                                </div>
                                <p>{product.description}</p>
                              </div>
                            </button>
                          ))}
                        </div>
                      </section>
                    )
                  );
                })}
            </>
          )}
          <Footer sourceUrl={info.data?.sourceUrl} />
        </main>
        <aside className="basket desktop-basket">{basket}</aside>
      </div>
      <button className="mobile-basket-button" onClick={() => setMobileCart(true)}>
        <ShoppingBag size={20} />
        {t('Your order')} · {count}
        <ArrowRight size={18} />
      </button>
      <ActiveOrders />
      {picker && catalog && (
        <ProductPicker
          product={picker}
          catalog={catalog}
          onClose={() => setPicker(undefined)}
          onAdd={(line) => {
            edit({ lines: [...draft.lines, line] });
            setPicker(undefined);
          }}
        />
      )}
      {mobileCart && (
        <Modal title={t('Your order')} onClose={() => setMobileCart(false)}>
          {basket}
        </Modal>
      )}
      {review && catalog && (
        <Modal
          title={t('Check your order')}
          onClose={() => {
            if (!busy) setReview(false);
          }}
        >
          <p className="muted">{t('We’ll take it from here.')}</p>
          {draft.lines.map((line) => (
            <div className="review-line" key={line.id}>
              <span>
                {line.quantity} × {line.product.name}
                <small>
                  {line.product.groups
                    .flatMap((g) => g.options)
                    .filter((o) => line.optionIds.includes(o.id))
                    .map((o) => o.name)
                    .join(' · ')}
                  {line.note && ` · ${line.note}`}
                </small>
              </span>
              {catalog.settings.pricesEnabled && (
                <strong>{money(lineTotal(line), catalog.settings.currency, locale)}</strong>
              )}
            </div>
          ))}
          {draft.note && <p className="note-callout">{draft.note}</p>}
          <div className="basket-total">
            <strong>{t(catalog.settings.pricesEnabled ? 'Total' : 'Free of charge')}</strong>
            {catalog.settings.pricesEnabled && (
              <strong>{money(total, catalog.settings.currency, locale)}</strong>
            )}
          </div>
          <p className="muted">{t('No payment is collected.')}</p>
          <ErrorBox message={error}>
            {menuChanged && <button onClick={() => void updateCart()}>{t('Update cart')}</button>}
          </ErrorBox>
          <button
            className="primary full"
            onClick={() => void submit()}
            disabled={busy || menuChanged || invalid}
          >
            {t(busy ? 'Checking your order…' : locked ? 'Check order again' : 'Place order')}
            <ArrowRight size={18} />
          </button>
        </Modal>
      )}
    </div>
  );
}
function DuckStamp() {
  return (
    <div>
      <Coffee size={29} />
      <span>
        BREWED WITH
        <br />A LITTLE LOVE
      </span>
    </div>
  );
}

export function Tracking() {
  const { t, locale } = useLocale();
  const route = useLocation();
  const [resolvedToken, setToken] = useState('');
  const token = route.hash.slice(1) || resolvedToken;
  const [loadedToken, setLoadedToken] = useState(token);
  const resource = useResource(async () => {
    let resolved = token;
    const id = new URLSearchParams(location.search).get('order');
    if (!resolved && id) {
      resolved = (
        await api.request<{ token: string }>(`/orders/${encodeURIComponent(id)}/tracking`)
      ).token;
      history.replaceState(null, '', `/track#${resolved}`);
      setToken(resolved);
    }
    const order = await api.track(resolved);
    setLoadedToken(resolved);
    return order;
  });
  const live = useLive(
    () => {
      void resource.reload();
    },
    token,
    !!token,
  );
  const [error, setError] = useState(''),
    [editing, setEditing] = useState(false);
  const settings = useBranding();
  const order = loadedToken === token ? resource.data : undefined;
  useEffect(() => {
    setEditing(false);
    setError('');
  }, [token]);
  useEffect(() => {
    if (order) rememberOrder(token, order);
  }, [token, order?.version, order?.status]);
  const descriptions: Record<string, string> = {
    pending: 'We’re waiting for the barista to accept your order.',
    accepted: settings.detailedPreparation
      ? 'Your order has joined the queue.'
      : 'We’re making your order with care.',
    preparing: 'We’re making your order with care.',
    ready: 'Come on over. Your order is ready!',
    completed: 'Enjoy, and see you next time.',
    rejected: 'Please ask the barista if you have any questions.',
    cancelled: 'Please ask the barista if you have any questions.',
  };
  return (
    <div className="tracking-page">
      <header className="shop-header">
        <Brand />
        <Language />
      </header>
      <main className={`tracking-card tracking-${order?.status ?? 'loading'}`}>
        <Connection live={live} />
        <ErrorBox message={resource.error || error} />
        {order ? (
          <>
            <TrackerAnimation
              order={order}
              status={
                order.status === 'accepted' && !settings.detailedPreparation
                  ? 'preparing'
                  : order.status
              }
            />
            <span className="eyebrow">{t('Order')}</span>
            <h1>#{String(order.number).padStart(3, '0')}</h1>
            <h2>
              {t(
                order.status === 'accepted' && !settings.detailedPreparation
                  ? 'In preparation'
                  : statusKeys[order.status],
              )}
            </h2>
            <p>{t(descriptions[order.status])}</p>
            {!['rejected', 'cancelled'].includes(order.status) && (
              <div className="progress-steps">
                {(settings.detailedPreparation
                  ? ['pending', 'accepted', 'preparing', 'ready', 'completed']
                  : ['pending', 'accepted', 'ready', 'completed']
                ).map((status, index) => (
                  <span
                    key={status}
                    className={
                      (settings.detailedPreparation
                        ? ['pending', 'accepted', 'preparing', 'ready', 'completed']
                        : ['pending', 'accepted', 'ready', 'completed']
                      ).indexOf(
                        order.status === 'preparing' && !settings.detailedPreparation
                          ? 'accepted'
                          : order.status,
                      ) >= index
                        ? 'done'
                        : ''
                    }
                    title={t(statusKeys[status])}
                  >
                    <Check size={13} />
                  </span>
                ))}
              </div>
            )}
            <p className="hint">{t('Keep this page to follow your order.')}</p>
            <div className="tracking-details">
              <h3>{t('Order details')}</h3>
              {order.items.map((item, index) => (
                <div className="review-line" key={index}>
                  <span>
                    {item.quantity} × {item.name}
                    <small>
                      {item.options.map((o) => o.name).join(' · ')}
                      {item.note && ` · ${item.note}`}
                    </small>
                  </span>
                  {order.pricesEnabled && (
                    <strong>{money(item.quantity * item.unitPrice, order.currency, locale)}</strong>
                  )}
                </div>
              ))}
              {order.note && <p>{order.note}</p>}
              {order.pricesEnabled && (
                <div className="basket-total">
                  <strong>{t('Total')}</strong>
                  <strong>{money(order.total, order.currency, locale)}</strong>
                </div>
              )}
            </div>
            <div className="tracking-actions">
              <Link className="secondary" to={`/receipt#${token}`}>
                <Printer size={17} />
                {t('Open receipt')}
              </Link>
              <Link className="primary" to="/" target="_blank" rel="noopener noreferrer">
                {t('Order again')}
                <ArrowRight size={17} />
              </Link>
            </div>
            <button
              className="secondary full edit-order-action"
              disabled={
                !(
                  order.status === 'pending' ||
                  (order.status === 'accepted' && settings.detailedPreparation)
                )
              }
              onClick={() => setEditing(true)}
            >
              {t(
                order.status === 'pending' ||
                  (order.status === 'accepted' && settings.detailedPreparation)
                  ? 'Edit order'
                  : ['cancelled', 'rejected', 'completed'].includes(order.status)
                    ? 'This order is closed and can no longer be edited.'
                    : 'Editing has ended — your barista is already preparing your order.',
              )}
            </button>
            {order.status === 'pending' && (
              <button
                className="text-button danger"
                onClick={() => {
                  if (confirm(t('Cancel order') + '?'))
                    void api
                      .cancel(token, order.version)
                      .then(() => resource.reload())
                      .catch((e) => setError(errorMessage(e)));
                }}
              >
                {t('Cancel order')}
              </button>
            )}
          </>
        ) : (
          !resource.error && <p>{t('Loading…')}</p>
        )}
      </main>
      {editing && order && (
        <OrderEditor
          token={token}
          order={order}
          onClose={() => {
            setEditing(false);
            void resource.reload();
          }}
          onSaved={() => {
            setEditing(false);
            void resource.reload();
          }}
        />
      )}
    </div>
  );
}
export function Receipt() {
  const { t, locale } = useLocale();
  const token = useLocation().hash.slice(1);
  const id = new URLSearchParams(location.search).get('id');
  const resource = useResource(() => (id ? api.order(id) : api.track(token)));
  const info = useResource(() => api.info());
  const order = resource.data;
  return (
    <div className="receipt-page">
      <div className="print-controls">
        <button className="secondary" onClick={() => history.back()}>
          <ChevronLeft size={18} />
          {t('Back')}
        </button>
        <Language />
        <button className="primary" onClick={() => window.print()}>
          <Printer size={18} />
          {t('Print receipt')}
        </button>
      </div>
      <ErrorBox message={resource.error} />
      {order && info.data && (
        <ReceiptContent order={order} settings={info.data.settings} token={token || undefined} />
      )}
      {info.data && (
        <style media="print">{`@page { size: ${info.data.settings.receipt.paperWidth === 'a4' ? 'A4' : `${info.data.settings.receipt.paperWidth}mm auto`}; margin: 4mm; }`}</style>
      )}
    </div>
  );
}
