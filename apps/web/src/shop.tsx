import { ProductFilters, matchesProduct } from './product-filters';
import { CategoryNavigation } from './category-navigation';
import type { ProductTag } from '@duckling/contracts';
import { customCopy } from './custom-copy';
import { useCheckoutCelebration } from './checkout-celebration';
import { DiscountLines } from './discount-lines';
import { PromoCodeField } from './promo-code';
import { priceBasket, selectAutomaticPromos, type PromoSnapshot } from '@duckling/contracts';
import {
  configurationServiceModes,
  productQuantityLimit,
  permitsOptionServiceMode,
  type ServiceMode,
  availableAt,
  promoMatchesProduct,
  promoHasScope,
} from '@duckling/contracts';
import {
  GuestProductCard,
  ProductAvailabilityDialog,
  OpeningCountdown,
  ProductBadges,
  SignaturePicks,
  CategoryPromoBadge,
} from './menu-products';
import { ApiError } from '@duckling/contracts/client';
import { defaultSettings } from '@duckling/contracts/defaults';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type CSSProperties,
} from 'react';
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
  Pencil,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import {
  combinedFoodInformation,
  productOrderable,
  type Catalog,
  type Order,
  type Product,
  type Session,
} from '@duckling/contracts';
import {
  Brand,
  Connection,
  DrinkArt,
  ErrorBox,
  Footer,
  Language,
  OpeningHoursButton,
  Modal,
  Status,
} from './components';
import {
  api,
  checkoutInput,
  errorMessage,
  lineTotal,
  cartQuantityViolations,
  quantityLimitMessage,
  money,
  productPrice,
  mergeCartLines,
  newDraft,
  readDraft,
  statusKeys,
  pickupLabel,
  useLive,
  useResource,
  validOptions,
  type CartLine,
} from './lib';
import { useLocale } from './i18n';
import { AppLoading, useStartupReady } from './app-brand';
import { PinLogin } from './pin';
import { ActiveOrders, rememberOrder } from './active-orders';
import { OrderEditor } from './order-edit';
import { ReceiptContent } from './receipt';
import { returnFromReceipt, printReceipt } from './receipt-actions';
import { TrackerAnimation } from './tracker-animation';
import { TrackerSound } from './tracker-sound';
import { useBranding, applyBranding } from './branding';
import { useGuestActivity } from './guest-activity';
import { GuestPlaceholder } from './guest-placeholders';
import { FoodTags, FoodLegend } from './food-information';
import { OrderMethod, ServiceModeBadge } from './order-method';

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
  const branding = useBranding();
  const code = useLocation().hash.slice(1);
  useEffect(() => {
    let active = true;
    if (!code) {
      setError('This invitation is invalid.');
      return;
    }
    void api
      .redeem(code)
      .then(() => {
        if (active) navigate('/', { replace: true });
      })
      .catch((e) => {
        if (active) setError(errorMessage(e));
      });
    return () => {
      active = false;
    };
  }, [navigate, code]);
  return (
    <main className="access-page">
      <Brand />
      <div className="access-card">
        {error ? (
          <GuestPlaceholder value={branding.appearance.guest.placeholders.invalidInvitation} />
        ) : (
          <h1>{t('Connecting…')}</h1>
        )}
        {![
          'This invitation is invalid.',
          'This invitation is invalid or has been revoked.',
        ].includes(error) && <ErrorBox message={error} />}
        <Link to="/">{t('Menu')}</Link>
      </div>
    </main>
  );
}
export function Access({ setup = false }: { setup?: boolean }) {
  const { t } = useLocale(),
    navigate = useNavigate(),
    info = useResource(async () => {
      const [details, session] = await Promise.all([
        api.info(),
        api.session().catch((error: unknown) => {
          if (error instanceof ApiError && error.status === 401) return null;
          throw error;
        }),
      ]);
      return { ...details, session };
    });
  useStartupReady(!!info.error || (!!info.data && info.data.session?.kind !== 'staff'));
  const [username, setUsername] = useState(''),
    [password, setPassword] = useState(''),
    [code, setCode] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [pinMode, setPinMode] = useState(false);
  const configure = info.data?.setupRequired === true;
  const signedInSession = info.data?.session?.kind === 'staff' ? info.data.session : null;
  useEffect(() => {
    if (signedInSession && signedInSession.role !== 'admin')
      location.replace(`/operations/#/${signedInSession.role === 'kitchen' ? 'kitchen' : 'pos'}`);
  }, [signedInSession]);
  function signedIn(session: Session) {
    if (session.role === 'admin') navigate('/admin', { replace: true });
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
  if (!info.data)
    return (
      <main className="access-page">
        {info.error ? (
          <section className="access-card">
            <ErrorBox message={info.error} />
            <button className="primary" onClick={() => void info.reload()}>
              {t('Try again')}
            </button>
          </section>
        ) : (
          <AppLoading />
        )}
      </main>
    );
  if (signedInSession)
    return signedInSession.role === 'admin' ? (
      <Navigate to="/admin" replace />
    ) : (
      <main className="access-page">
        <AppLoading />
      </main>
    );
  if (setup && !configure) return <Navigate to="/login" replace />;
  if (!setup && configure) return <Navigate to="/setup" replace />;
  return (
    <main className="access-page">
      <header>
        <Brand appFallback />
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
      <Footer />
    </main>
  );
}
export function ProductPicker({
  product,
  catalog,
  onAdd,
  onClose,
  serviceMode,
  initialLine,
  alreadyOrdered = 0,
  selectedPromos = [],
}: {
  selectedPromos?: PromoSnapshot[];
  alreadyOrdered?: number;
  initialLine?: CartLine;
  serviceMode?: ServiceMode;
  product: Product;
  catalog: Catalog;
  onAdd: (line: CartLine, promos?: PromoSnapshot[]) => void;
  onClose: () => void;
}) {
  const { t, locale } = useLocale();
  const limit = productQuantityLimit(product, catalog.settings.orderMethodsEnabled, serviceMode);
  const remaining = limit === null ? 20 : Math.max(0, Math.min(20, limit - alreadyOrdered));
  const [optionIds, setOptions] = useState<string[]>(
      () =>
        initialLine?.optionIds ??
        product.groups.flatMap((g) =>
          g.options
            .filter(
              (o) =>
                o.defaultActive &&
                o.available !== false &&
                permitsOptionServiceMode(product, o, serviceMode),
            )
            .map((o) => o.id),
        ),
    ),
    [quantity, setQuantity] = useState(initialLine?.quantity ?? 1),
    [note, setNote] = useState(initialLine?.note ?? ''),
    [promoPicks, setPromoPicks] = useState<string[]>(() => {
      const chosen: PromoSnapshot[] = [];
      for (const offer of catalog.promotions ?? []) {
        if (
          !offer.valid ||
          !offer.showOnProducts ||
          offer.automatic ||
          !promoMatchesProduct(offer, product) ||
          selectedPromos.some((p) => p.code === offer.code)
        )
          continue;
        const combined = [...selectedPromos, ...chosen, offer];
        if (combined.length > 1 && combined.some((p) => p.combinable === false)) continue;
        chosen.push(offer);
      }
      return chosen.map((p) => p.code);
    });
  const productPromos = (catalog.promotions ?? []).filter(
    (p) => p.valid && p.showOnProducts && promoMatchesProduct(p, product),
  );
  const valid = validOptions(product, optionIds, serviceMode),
    price = Math.max(
      0,
      product.price +
        product.groups
          .flatMap((g) => g.options)
          .filter((o) => optionIds.includes(o.id))
          .reduce((n, o) => n + o.price, 0),
    );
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
      <DrinkArt
        name={product.name}
        color={product.color}
        categoryColor={
          catalog.categories.find((category) => category.id === product.categoryId)?.color
        }
        image={product.image}
      />
      <ProductBadges product={product} />
      <p className="muted">{product.description}</p>
      {catalog.settings.orderMethodsEnabled && <ServiceModeBadge modes={product.serviceModes} />}
      <FoodTags {...combinedFoodInformation(product, optionIds)} />
      {product.groups.map((group) => (
        <fieldset className="option-group" key={group.id}>
          <legend>
            {group.name}
            <small>
              {t(group.min ? 'Required' : 'Optional')} · {group.min}–{group.max}
            </small>
          </legend>
          {group.min === 0 && group.options.some((option) => optionIds.includes(option.id)) && (
            <button
              type="button"
              className="text-button"
              onClick={() =>
                setOptions((current) =>
                  current.filter((id) => !group.options.some((option) => option.id === id)),
                )
              }
            >
              {t('Clear selection')}
            </button>
          )}
          {group.options.map((option) => (
            <label
              className={`option ${optionIds.includes(option.id) ? 'selected' : ''} ${option.available === false ? 'option-unavailable' : ''}`}
              key={option.id}
            >
              <input
                type={group.max === 1 ? 'radio' : 'checkbox'}
                name={group.id}
                checked={optionIds.includes(option.id)}
                disabled={
                  option.available === false ||
                  !permitsOptionServiceMode(product, option, serviceMode) ||
                  (!optionIds.includes(option.id) &&
                    group.max > 1 &&
                    group.options.filter((o) => optionIds.includes(o.id)).length >= group.max)
                }
                onChange={() => toggle(group, option.id)}
              />
              <span>
                {option.name}
                {option.available === false && <small>{t('Not available')}</small>}
                {catalog.settings.orderMethodsEnabled && product.serviceModes?.length !== 1 && (
                  <ServiceModeBadge modes={option.serviceModes} />
                )}
                <FoodTags tags={option.tags} />
              </span>
              {catalog.settings.pricesEnabled && option.price !== 0 && (
                <small>
                  {option.price > 0 ? '+ ' : ''}
                  {money(option.price, catalog.settings.currency, locale)}
                </small>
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
      {limit !== null && (
        <p className="quantity-limit-hint" role="status">
          {t('Maximum per order')}: {limit} · {t('All configurations combined')}
          {alreadyOrdered > 0 && ` · ${t('Already ordered')}: ${alreadyOrdered}`}
          {remaining === 0 && (
            <strong>
              {t(
                'The quantity limit has been reached. Reduce the quantity in your basket to add another configuration.',
              )}
            </strong>
          )}
        </p>
      )}
      {productPromos.length > 0 && (
        <section className="product-promotions">
          <h3>{t('Promo codes')}</h3>
          {productPromos.map((offer) => (
            <label key={offer.code}>
              <input
                type="checkbox"
                checked={
                  !!offer.automatic ||
                  selectedPromos.some((p) => p.code === offer.code) ||
                  promoPicks.includes(offer.code)
                }
                disabled={!!offer.automatic || selectedPromos.some((p) => p.code === offer.code)}
                onChange={(e) =>
                  setPromoPicks((current) =>
                    e.target.checked
                      ? [...current, offer.code]
                      : current.filter((c) => c !== offer.code),
                  )
                }
              />
              <span>
                <strong>{offer.code}</strong>
                <small>
                  {offer.automatic
                    ? t('Applied automatically when eligible')
                    : offer.description || t('Apply this promo code')}{' '}
                  ·{' '}
                  {offer.type === 'percent'
                    ? `${offer.value / 100} %`
                    : money(offer.value, catalog.settings.currency, locale)}
                </small>
                {offer.minimum > 0 && (
                  <small>
                    {t('Minimum order value')}:{' '}
                    {money(offer.minimum, catalog.settings.currency, locale)}
                  </small>
                )}
                {offer.serviceModes?.length === 1 && (
                  <small>
                    {t(
                      offer.serviceModes[0] === 'takeaway' ? 'Only to take away' : 'Only for here',
                    )}
                  </small>
                )}
              </span>
            </label>
          ))}
        </section>
      )}
      <div className="picker-actions">
        <div className="quantity">
          <button onClick={() => setQuantity((n) => Math.max(1, n - 1))} aria-label={t('Remove')}>
            <Minus size={16} />
          </button>
          <strong>{quantity}</strong>
          <button
            onClick={() => setQuantity((n) => Math.min(remaining, n + 1))}
            disabled={quantity >= remaining}
            aria-label={t('Quantity')}
          >
            <Plus size={16} />
          </button>
        </div>
        <button
          className="primary"
          disabled={
            !valid ||
            quantity > remaining ||
            !productOrderable(product, catalog.categories, catalog.settings.timezone)
          }
          onClick={() =>
            onAdd(
              { id: crypto.randomUUID(), product, quantity, optionIds, note },
              productPromos.filter((p) => promoPicks.includes(p.code) && !p.automatic),
            )
          }
        >
          {t('Add to order')}
          {catalog.settings.pricesEnabled && (
            <span>{productPrice(price * quantity, catalog.settings.currency, locale)}</span>
          )}
        </button>
      </div>

      {!valid && <p className="hint">{t('Please choose the required options.')}</p>}
    </Modal>
  );
}
export function Shop() {
  const branding = useBranding();
  const reloadEpoch = useRef(0);
  const { t, locale } = useLocale(),
    navigate = useNavigate();
  const [catalog, setCatalog] = useState<Catalog>(),
    [session, setSession] = useState<Session>(),
    [accessError, setAccessError] = useState('');
  const [info, setInfo] = useState<{ data?: Info }>({});
  const [draft, setDraft] = useState(readDraft),
    [category, setCategory] = useState('all'),
    [search, setSearch] = useState(''),
    [tags, setTags] = useState<ProductTag[]>([]),
    [picker, setPicker] = useState<Product>(),
    [editingLine, setEditingLine] = useState<CartLine>(),
    [returnToReview, setReturnToReview] = useState(false),
    [availabilityProduct, setAvailabilityProduct] = useState<Product>(),
    [review, setReview] = useState(false),
    [mobileCart, setMobileCart] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [menuChanged, setMenuChanged] = useState(false);
  const celebrate = useCheckoutCelebration();
  const clearCart = useCallback(() => {
    localStorage.removeItem('duckling.cart');
    setDraft(newDraft());
    setReview(false);
    setMobileCart(false);
    setPicker(undefined);
    setAvailabilityProduct(undefined);
    setMenuChanged(false);
    setError('');
  }, []);
  const reload = useCallback(async () => {
    const epoch = ++reloadEpoch.current;
    try {
      let initial = await api.bootstrap(true);
      if (epoch !== reloadEpoch.current) return;
      if (
        !initial.session &&
        initial.info.settings.publicAccessEnabled &&
        initial.accessError?.code !== 'INVALID_INVITATION'
      ) {
        clearCart();
        await api.enterPublic();
        initial = await api.bootstrap(true);
      }
      if (epoch !== reloadEpoch.current) return;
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
      if (epoch !== reloadEpoch.current) return;
      setAccessError(
        e instanceof ApiError && e.code === 'INVALID_INVITATION'
          ? 'Invalid invitation'
          : errorMessage(e),
      );
      if (e instanceof ApiError && [401, 403].includes(e.status)) {
        setCatalog(undefined);
        setSession(undefined);
        clearCart();
      }
    }
  }, [clearCart]);
  useEffect(() => {
    void reload();
    window.addEventListener('duckling-reconnected', reload);
    return () => window.removeEventListener('duckling-reconnected', reload);
  }, [reload]);
  useEffect(() => localStorage.setItem('duckling.cart', JSON.stringify(draft)), [draft]);
  const expired = useCallback(() => {
    reloadEpoch.current++;
    clearCart();
    setCatalog(undefined);
    setSession(undefined);
    void api
      .request('/session/guest/expire', { method: 'POST' })
      .catch(() => {})
      .then(() => reload());
  }, [reload, clearCart]);
  useGuestActivity(session?.kind === 'guest', expired);
  const orderingOpen = !!catalog && (catalog.ordering?.isOpen ?? catalog.settings.isOpen);
  const orderingOpenRef = useRef(orderingOpen);
  orderingOpenRef.current = orderingOpen;
  useEffect(() => {
    if (catalog && !orderingOpen) {
      // An uncertain write must retain its exact payload and key, even after closing.
      if (draft.submission) {
        setReview(false);
        setMobileCart(false);
        setPicker(undefined);
        setAvailabilityProduct(undefined);
      } else clearCart();
      setEditingLine(undefined);
      setReturnToReview(false);
    }
  }, [orderingOpen, !!catalog, !!draft.submission, clearCart]);
  const appearance =
    (catalog?.settings ?? info.data?.settings ?? branding).appearance?.guest ??
    defaultSettings.appearance.guest;
  const visibleCategory = appearance.showCategoryFilter ? category : 'all';
  const filteredProducts = (catalog?.products ?? []).filter((p) =>
    matchesProduct(p, visibleCategory, appearance.showSearch ? search : '', tags, locale),
  );
  useLive(
    () => {
      if (session) void reload();
    },
    undefined,
    !!session,
  );

  const modesForLine = (line: CartLine) =>
    configurationServiceModes(
      catalog?.products.find((p) => p.id === line.product.id) ?? line.product,
      line.optionIds,
    );
  const allowedMethods: ServiceMode[] = (['dine-in', 'takeaway'] as ServiceMode[]).filter(
    (mode) =>
      draft.lines.every((line) => modesForLine(line).includes(mode)) &&
      (!catalog || !cartQuantityViolations(draft.lines, catalog, mode).length),
  );
  const effectiveMode =
    draft.serviceMode && allowedMethods.includes(draft.serviceMode)
      ? draft.serviceMode
      : allowedMethods.length === 1
        ? allowedMethods[0]
        : undefined;
  const methodConflict = !!catalog?.settings.orderMethodsEnabled && !allowedMethods.length;
  const limitViolations = catalog ? cartQuantityViolations(draft.lines, catalog) : [];
  const methodLimitMessages =
    catalog && catalog.settings.orderMethodsEnabled && methodConflict
      ? (['dine-in', 'takeaway'] as ServiceMode[])
          .map((mode) => ({ mode, violations: cartQuantityViolations(draft.lines, catalog, mode) }))
          .filter((item) => item.violations.length)
      : [];
  const limitNotice =
    limitViolations.length || methodLimitMessages.length ? (
      <div className="quantity-limit-notice note-callout" role="alert">
        <strong>{t('Quantity limit exceeded')}</strong>
        {limitViolations.length > 0 ? (
          <p>{quantityLimitMessage(limitViolations, locale)}</p>
        ) : (
          methodLimitMessages.map(({ mode, violations }) => (
            <p key={mode}>
              {t(mode === 'takeaway' ? 'To take away' : 'For here')}:{' '}
              {quantityLimitMessage(violations, locale)}
            </p>
          ))
        )}
        <p>{t('Reduce the marked product quantities to continue.')}</p>
      </div>
    ) : null;
  function editLine(line: CartLine, fromReview = false) {
    if (!orderingOpen) return;
    setReview(false);
    setMobileCart(false);
    setReturnToReview(fromReview);
    setEditingLine(line);
    setPicker(catalog?.products.find((p) => p.id === line.product.id) ?? line.product);
  }
  function closePicker() {
    setPicker(undefined);
    setEditingLine(undefined);
    if (returnToReview) setReview(true);
    setReturnToReview(false);
  }
  function removeLine(line: CartLine) {
    edit({ lines: draft.lines.filter((item) => item.id !== line.id) });
    if (draft.lines.length === 1) setReview(false);
  }
  const methodNotice = methodConflict ? (
    <div className="method-conflict-box" role="status">
      <strong>{t('These items cannot share an order method.')}</strong>
      <p>{t('Edit the marked products or remove them to continue. Your basket stays saved.')}</p>
    </div>
  ) : null;
  const promoEnabled = catalog?.settings.pricesEnabled && catalog.settings.promoCodesEnabled;
  const selectedPromos = draft.promos ?? (draft.promo ? [draft.promo] : []);
  const priced = priceBasket(
    draft.lines.map((l) => ({
      productId: l.product.id,
      quantity: l.quantity,
      unitPrice: lineTotal(l) / l.quantity,
    })),
    promoEnabled ? selectedPromos : undefined,
    catalog?.settings.pricesEnabled &&
      catalog.settings.orderMethodsEnabled &&
      catalog.settings.takeawayDiscountEnabled &&
      effectiveMode === (catalog.settings.methodDiscountMode ?? 'takeaway')
      ? catalog.settings.takeawayDiscountPercent
      : 0,
    undefined,
    catalog?.settings.methodDiscountMode ?? 'takeaway',
    catalog?.settings.orderMethodsEnabled ? (effectiveMode ?? null) : undefined,
  );
  useEffect(() => {
    if (!catalog || !orderingOpen || draft.submission) return;
    const next = selectAutomaticPromos(
      draft.lines.map((l) => ({
        productId: l.product.id,
        quantity: l.quantity,
        unitPrice: lineTotal(l) / l.quantity,
      })),
      selectedPromos,
      promoEnabled ? (catalog.promotions ?? []) : [],
      catalog.settings.orderMethodsEnabled ? (effectiveMode ?? null) : undefined,
    );
    if (JSON.stringify(next) !== JSON.stringify(selectedPromos))
      setDraft((current) => ({
        ...current,
        promos: next,
        promo: undefined,
        promoCode: undefined,
        promoCodes: next.map((p) => p.code),
        key: crypto.randomUUID(),
      }));
  }, [
    catalog,
    orderingOpen,
    draft.lines,
    draft.submission,
    draft.promos,
    draft.promo,
    effectiveMode,
    promoEnabled,
  ]);
  const takeawayDiscount =
      priced.discounts.find((d) => d.source === 'takeaway' || d.source === 'dine-in')?.amount ?? 0,
    total = priced.total,
    count = session ? draft.lines.reduce((n, l) => n + l.quantity, 0) : 0,
    locked = !!draft.submission;
  function edit(change: Partial<typeof draft>) {
    if (locked || !orderingOpenRef.current) return;
    setDraft((current) => ({
      ...current,
      ...change,
      lines: change.lines ? mergeCartLines(change.lines) : current.lines,
      key: crypto.randomUUID(),
    }));
    setError('');
  }
  async function submit() {
    if (busy || !session || !catalog || (!orderingOpen && !draft.submission)) return;
    setBusy(true);
    setError('');
    const submission = draft.submission ?? {
      ...checkoutInput(draft),
      promoCode: undefined,
      promoCodes: promoEnabled
        ? (draft.promoCodes ?? selectedPromos.map((p) => p.code))
        : undefined,
      ...(catalog.settings.orderMethodsEnabled ? { serviceMode: effectiveMode } : {}),
    };
    const sending = { ...draft, submission };
    setDraft(sending);
    localStorage.setItem('duckling.cart', JSON.stringify(sending));
    try {
      const result = await api.checkout(submission, draft.key);
      setDraft(newDraft());
      localStorage.removeItem('duckling.cart');
      rememberOrder(result.trackingToken, result.order);
      setReview(false);
      setMobileCart(false);
      celebrate(result.order, result.trackingToken, catalog.settings.appearance.tracker.success);
    } catch (e) {
      if (e instanceof ApiError && e.status >= 400 && e.status < 500) {
        setDraft((current) => ({ ...current, submission: undefined }));
        if (
          [
            'CATALOG_CHANGED',
            'PRODUCT_UNAVAILABLE',
            'OPTION_UNAVAILABLE',
            'PRODUCT_QUANTITY_LIMIT',
            'ORDER_METHOD_REQUIRED',
          ].includes(e.code)
        ) {
          if (e.code === 'ORDER_METHOD_REQUIRED') void reload();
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
        lines: draft.lines
          .filter((line) =>
            current.products.some((p) => p.id === line.product.id && p.available && !p.archived),
          )
          .map((line) => {
            const product = current.products.find((p) => p.id === line.product.id);
            return product
              ? {
                  ...line,
                  product,
                  optionIds: line.optionIds.filter((id) =>
                    product.groups.some((g) =>
                      g.options.some((o) => o.id === id && o.available !== false),
                    ),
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
  const invalid =
    limitViolations.length > 0 ||
    draft.lines.some((line) => {
      const p = catalog?.products.find((p) => p.id === line.product.id);
      return (
        !p ||
        line.quantity > 20 ||
        !catalog ||
        !productOrderable(p, catalog.categories, catalog.settings.timezone) ||
        !validOptions(p, line.optionIds, undefined)
      );
    });
  const catalogChanged =
    !locked &&
    !!catalog &&
    draft.lines.some((line) => {
      const product = catalog.products.find((p) => p.id === line.product.id);
      return (
        !product ||
        product.version !== line.product.version ||
        !product.available ||
        product.archived
      );
    });
  const catalogNotice = catalogChanged ? (
    <div className="catalog-change-notice note-callout" role="alert">
      <p>{t('The menu changed. Update and review your cart before ordering.')}</p>
      <button type="button" className="secondary" onClick={() => void updateCart()}>
        {t('Update cart')}
      </button>
    </div>
  ) : null;
  if (info.data?.setupRequired) return <Navigate to="/setup" replace />;
  const promoField =
    catalog && promoEnabled && draft.lines.length > 0 ? (
      <PromoCodeField
        input={{
          ...checkoutInput(draft),
          ...(catalog.settings.orderMethodsEnabled ? { serviceMode: effectiveMode } : {}),
        }}
        codes={draft.promoCodes ?? selectedPromos.map((p) => p.code)}
        promos={selectedPromos}
        catalog={catalog}
        subtotal={priced.subtotal}
        problems={priced.problems}
        disabled={busy || locked}
        change={(promoCodes, promos) =>
          edit({ promoCodes, promos, promoCode: undefined, promo: undefined })
        }
      />
    ) : null;
  const orderDiscounts = (
    <>
      {priced.discounts
        .filter(
          (d) =>
            d.source === 'promo' &&
            !selectedPromos.some(
              (p) =>
                d.description === `${p.code}${p.description ? ' · ' + p.description : ''}` &&
                promoHasScope(p),
            ),
        )
        .map((d) => (
          <div className="discount-line" key={d.description}>
            <span>{d.description}</span>
            <strong>− {money(d.amount, catalog?.settings.currency ?? 'EUR', locale)}</strong>
          </div>
        ))}
      {takeawayDiscount > 0 && (
        <div className="discount-line">
          <span>{t(effectiveMode === 'dine-in' ? 'Dine-in discount' : 'Takeaway discount')}</span>
          <strong>− {money(takeawayDiscount, catalog?.settings.currency ?? 'EUR', locale)}</strong>
        </div>
      )}
    </>
  );
  const basket = (
    <>
      <div className="basket-heading">
        <div>
          <h2>
            {t('Your order')} <span className="count">{count}</span>
          </h2>
        </div>
        <ShoppingBag size={23} />
      </div>
      {!session || draft.lines.length === 0 ? (
        <GuestPlaceholder value={appearance.placeholders.emptyCart} />
      ) : (
        <>
          <div className="basket-lines">
            {methodNotice}
            {limitNotice}
            {catalogNotice}
            {invalid && (
              <p className="note-callout">
                {t('Review product availability and options for your selected order method.')}
              </p>
            )}
            {draft.lines.map((line) => (
              <article
                className={`basket-line ${limitViolations.some((v) => v.productId === line.product.id) || (methodConflict && modesForLine(line).length !== 2) ? 'method-line-conflict' : ''}`}
                key={line.id}
              >
                <div className="mini-cup">
                  <DrinkArt
                    name={line.product.name}
                    color={line.product.color}
                    categoryColor={
                      catalog?.categories.find(
                        (category) => category.id === line.product.categoryId,
                      )?.color
                    }
                    image={line.product.image}
                  />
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
                  {catalog?.settings.orderMethodsEnabled && (
                    <ServiceModeBadge modes={modesForLine(line)} />
                  )}
                  {line.note && <small>{line.note}</small>}
                  {(priced.productPromoDiscounts[draft.lines.indexOf(line)] ?? 0) > 0 && (
                    <span className="line-promo-saving">
                      {t('Promo')} −{' '}
                      {money(
                        priced.productPromoDiscounts[draft.lines.indexOf(line)]!,
                        catalog!.settings.currency,
                        locale,
                      )}
                    </span>
                  )}
                  <div className="quantity">
                    <button
                      disabled={locked || !orderingOpen}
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
                      aria-label={t('Decrease quantity')}
                    >
                      <Minus size={16} />
                    </button>
                    <span>{line.quantity}</span>
                    <button
                      disabled={
                        locked ||
                        line.quantity >= 20 ||
                        (catalog &&
                          cartQuantityViolations(
                            draft.lines.map((l) =>
                              l.id === line.id ? { ...l, quantity: l.quantity + 1 } : l,
                            ),
                            catalog,
                          ).some((v) => v.productId === line.product.id))
                      }
                      onClick={() =>
                        edit({
                          lines: draft.lines.map((l) =>
                            l.id === line.id ? { ...l, quantity: l.quantity + 1 } : l,
                          ),
                        })
                      }
                      aria-label={t('Increase quantity')}
                    >
                      <Plus size={16} />
                    </button>
                  </div>
                </div>
                <div className="line-price">
                  {catalog?.settings.pricesEnabled && (
                    <strong>
                      {productPrice(lineTotal(line), catalog.settings.currency, locale)}
                    </strong>
                  )}
                  <div className="line-actions">
                    <button
                      type="button"
                      className="icon-button"
                      disabled={locked || !orderingOpen}
                      onClick={() => editLine(line)}
                      aria-label={t('Edit item')}
                      title={t('Edit item')}
                    >
                      <Pencil size={17} aria-hidden="true" />
                    </button>
                    <button
                      className="icon-button"
                      disabled={locked || !orderingOpen}
                      onClick={() => edit({ lines: draft.lines.filter((l) => l.id !== line.id) })}
                      aria-label={t('Remove item')}
                      title={t('Remove item')}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
          {catalog?.settings.orderMethodsEnabled && (
            <OrderMethod
              value={effectiveMode}
              available={allowedMethods}
              disabled={locked || busy}
              change={(serviceMode) => edit({ serviceMode })}
            />
          )}
          <label className="order-note">
            {t('Order note')}
            <textarea
              maxLength={500}
              rows={2}
              disabled={locked || !orderingOpen}
              value={draft.note}
              onChange={(e) => edit({ note: e.target.value })}
              placeholder={t('Anything we should know?')}
            />
          </label>
          {promoField}
          {orderDiscounts}
          {catalog?.settings.pricesEnabled && (
            <div className="basket-total">
              <span>{t('Total')}</span>
              <strong>{money(total, catalog.settings.currency, locale)}</strong>
            </div>
          )}
          <ErrorBox message={error}>
            {menuChanged && <button onClick={() => void updateCart()}>{t('Update cart')}</button>}
          </ErrorBox>
          {catalog && !(catalog.ordering?.isOpen ?? catalog.settings.isOpen) && (
            <ClosedOrderNotice />
          )}
          {locked ? (
            <button className="primary full" onClick={() => void submit()} disabled={busy}>
              {t(busy ? 'Checking your order…' : 'Check order again')}
            </button>
          ) : (
            <button
              className="primary full"
              disabled={!orderingOpen}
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
        {catalog && customCopy(catalog.settings.appearance.guest.copy, 'cartHint', locale)}
      </p>
    </>
  );
  return (
    <div
      className={`shop-page guest-layout-${appearance.layout} guest-density-${appearance.density} guest-cards-${appearance.cardStyle} guest-background-${appearance.background} guest-images-${appearance.imageShape} ${appearance.showImages ? '' : 'guest-no-images'}`}
      style={
        {
          '--guest-columns': appearance.columns,
          '--guest-scale': appearance.textScale / 100,
        } as CSSProperties
      }
    >
      <header className="shop-header">
        <Brand />
        <nav>
          <OpeningHoursButton settings={catalog?.settings ?? info.data?.settings} />
          <Language />
        </nav>
      </header>
      <div className={`shop-layout ${!orderingOpen || !session ? 'basket-hidden' : ''}`}>
        <main className="menu-main">
          {appearance.showHero && (
            <section className="hero">
              {session?.displayName && (
                <GuestGreeting
                  name={session.displayName}
                  timezone={
                    catalog?.settings.timezone ?? info.data?.settings.timezone ?? 'Europe/Berlin'
                  }
                />
              )}
              {appearance.showHero && (
                <>
                  <h1>{appearance.heroTitle || t('A little pause. A good cup.')}</h1>
                  <p>
                    {appearance.heroText ||
                      info.data?.settings.subtitle ||
                      t('Made with care, enjoyed together.')}
                  </p>
                </>
              )}
            </section>
          )}
          {!catalog ? (
            <section className="invitation-panel">
              {accessError ? (
                <GuestPlaceholder
                  value={
                    appearance.placeholders[
                      accessError === 'Invalid invitation' ? 'invalidInvitation' : 'invitation'
                    ]
                  }
                />
              ) : (
                <p role="status">{t('Connecting…')}</p>
              )}
            </section>
          ) : (
            <>
              {!(catalog.ordering?.isOpen ?? catalog.settings.isOpen) && (
                <GuestPlaceholder
                  value={appearance.placeholders.closed}
                  className="ordering-paused-placeholder"
                />
              )}
              {!orderingOpen && locked && (
                <section className="pending-checkout-recovery note-callout" role="status">
                  <p>{t('Your order may have arrived. Retry to check it safely.')}</p>
                  <button className="primary" disabled={busy} onClick={() => void submit()}>
                    {t(busy ? 'Checking your order…' : 'Check order again')}
                  </button>
                </section>
              )}
              <div className="menu-toolbar">
                {appearance.showCategoryFilter && (
                  <CategoryNavigation
                    categories={catalog.categories}
                    selected={visibleCategory}
                    change={setCategory}
                  />
                )}
                {appearance.showSearch && (
                  <label className="search">
                    <Search size={17} />
                    <input
                      aria-label={t('Search menu')}
                      placeholder={t('Search menu')}
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </label>
                )}
              </div>
              <ProductFilters products={catalog.products} value={tags} change={setTags} />
              {visibleCategory !== 'all' &&
                (() => {
                  const selected = catalog.categories.find((item) => item.id === visibleCategory);
                  if (selected?.available === false)
                    return (
                      <div className="method-conflict-box" role="status">
                        {t('This category is currently unavailable.')}
                      </div>
                    );
                  return selected?.availability?.length &&
                    !availableAt(selected.availability, catalog.settings.timezone) ? (
                    <GuestPlaceholder
                      value={appearance.placeholders.closedCategory}
                      className="closed-category-placeholder"
                    >
                      {appearance.closedCategoryCountdown && (
                        <OpeningCountdown
                          periods={selected.availability}
                          timezone={catalog.settings.timezone}
                        />
                      )}
                    </GuestPlaceholder>
                  ) : null;
                })()}
              <SignaturePicks
                tags={tags}
                catalog={catalog}
                category={visibleCategory}
                search={appearance.showSearch ? search : ''}
                locked={locked || !orderingOpen}
                choose={(product) =>
                  product.orderable === false ? setAvailabilityProduct(product) : setPicker(product)
                }
              />
              <div className="section-heading">
                <h2>
                  {visibleCategory === 'all'
                    ? customCopy(appearance.copy, 'menuTitle', locale)
                    : catalog.categories.find((c) => c.id === visibleCategory)?.name}
                  {visibleCategory !== 'all' && (
                    <CategoryPromoBadge catalog={catalog} categoryId={visibleCategory} />
                  )}
                </h2>
                {appearance.showProductCount && (
                  <span>
                    {filteredProducts.length} {t('Products')}
                  </span>
                )}
              </div>
              {!filteredProducts.length && (
                <GuestPlaceholder value={appearance.placeholders.emptyMenu} />
              )}
              {catalog.categories
                .filter((c) => visibleCategory === 'all' || c.id === visibleCategory)
                .map((c) => {
                  const products = filteredProducts
                    .filter((p) => p.categoryId === c.id)
                    .sort((a, b) => a.sort - b.sort);
                  return (
                    products.length > 0 && (
                      <section key={c.id} className="menu-category-group" aria-label={c.name}>
                        {visibleCategory === 'all' && (
                          <h3 className="menu-category-title">
                            <span style={{ background: c.color }} />
                            {c.name}
                            <CategoryPromoBadge catalog={catalog} categoryId={c.id} />
                          </h3>
                        )}
                        <div className="product-grid">
                          {products.map((product) => (
                            <GuestProductCard
                              key={product.id}
                              product={product}
                              catalog={catalog}
                              locked={locked || !orderingOpen}
                              choose={(product) =>
                                product.orderable === false
                                  ? setAvailabilityProduct(product)
                                  : setPicker(product)
                              }
                            />
                          ))}
                        </div>
                      </section>
                    )
                  );
                })}
              <FoodLegend products={filteredProducts} />
            </>
          )}
          <Footer />
        </main>
        {orderingOpen && session && <aside className="basket desktop-basket">{basket}</aside>}
      </div>
      {orderingOpen && session && (
        <button className="mobile-basket-button" onClick={() => setMobileCart(true)}>
          <ShoppingBag size={20} />
          {t('Your order')} · {count}
          <ArrowRight size={18} />
        </button>
      )}
      <ActiveOrders />
      {availabilityProduct && catalog && (
        <ProductAvailabilityDialog
          product={availabilityProduct}
          catalog={catalog}
          close={() => setAvailabilityProduct(undefined)}
        />
      )}
      {picker && catalog && orderingOpen && (
        <ProductPicker
          product={picker}
          alreadyOrdered={draft.lines
            .filter((l) => l.product.id === picker.id && l.id !== editingLine?.id)
            .reduce((sum, l) => sum + l.quantity, 0)}
          initialLine={editingLine}
          selectedPromos={selectedPromos}
          catalog={catalog}
          onClose={closePicker}
          onAdd={(line, promotions = []) => {
            const lines = mergeCartLines([
              ...draft.lines.filter((item) => item.id !== editingLine?.id),
              { ...line, id: editingLine?.id ?? line.id },
            ]);
            if (lines.some((item) => item.quantity > 20)) {
              setError(t('You can order up to 20 of each product configuration.'));
            } else if (cartQuantityViolations(lines, catalog).length) {
              setError(quantityLimitMessage(cartQuantityViolations(lines, catalog), locale));
            } else {
              const promos = [
                ...selectedPromos,
                ...promotions.filter((p) => !selectedPromos.some((old) => old.code === p.code)),
              ];
              edit({
                lines,
                promos,
                promoCodes: promos.map((p) => p.code),
                promo: undefined,
                promoCode: undefined,
              });
            }
            closePicker();
          }}
        />
      )}
      {mobileCart && (
        <Modal className="guest-cart" title={t('Your order')} onClose={() => setMobileCart(false)}>
          {basket}
        </Modal>
      )}
      {review && catalog && orderingOpen && (
        <Modal
          className="guest-review"
          title={customCopy(catalog.settings.appearance.guest.copy, 'reviewTitle', locale)}
          onClose={() => {
            if (!busy) setReview(false);
          }}
        >
          <p className="muted">
            {customCopy(catalog.settings.appearance.guest.copy, 'reviewText', locale)}
          </p>
          {catalog.settings.orderMethodsEnabled && (
            <OrderMethod
              value={effectiveMode}
              available={allowedMethods}
              disabled={locked || busy}
              change={(serviceMode) => edit({ serviceMode })}
            />
          )}
          {catalog.settings.orderMethodsEnabled && allowedMethods.length === 1 && (
            <p className="method-explanation">
              {t(
                allowedMethods[0] === 'takeaway'
                  ? 'For here is unavailable for these items:'
                  : 'Takeaway is unavailable for these items:',
              )}{' '}
              {draft.lines
                .filter(
                  (line) =>
                    modesForLine(line).length === 1 ||
                    cartQuantityViolations(
                      draft.lines,
                      catalog,
                      allowedMethods[0] === 'takeaway' ? 'dine-in' : 'takeaway',
                    ).some((v) => v.productId === line.product.id),
                )
                .map((line) => line.product.name)
                .join(', ')}{' '}
              {quantityLimitMessage(
                cartQuantityViolations(
                  draft.lines,
                  catalog,
                  allowedMethods[0] === 'takeaway' ? 'dine-in' : 'takeaway',
                ),
                locale,
              )}
            </p>
          )}
          {methodNotice}
          {limitNotice}
          {catalogNotice}
          {draft.lines.map((line) => (
            <div
              className={`review-line ${methodConflict && modesForLine(line).length !== 2 ? 'method-line-conflict' : ''}`}
              key={line.id}
            >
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
                {catalog.settings.orderMethodsEnabled && (
                  <ServiceModeBadge modes={modesForLine(line)} />
                )}
                <span className="review-line-actions">
                  <button
                    type="button"
                    className="icon-button"
                    disabled={locked || busy}
                    onClick={() => editLine(line, true)}
                    aria-label={t('Edit item')}
                    title={t('Edit item')}
                  >
                    <Pencil size={18} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="icon-button danger"
                    disabled={locked || busy}
                    onClick={() => removeLine(line)}
                    aria-label={t('Remove item')}
                    title={t('Remove item')}
                  >
                    <Trash2 size={18} aria-hidden="true" />
                  </button>
                </span>
              </span>
              {catalog.settings.pricesEnabled && (
                <span className="review-line-price">
                  <strong>
                    {productPrice(lineTotal(line), catalog.settings.currency, locale)}
                  </strong>
                  {(priced.productPromoDiscounts[draft.lines.indexOf(line)] ?? 0) > 0 && (
                    <small className="line-promo-saving">
                      {t('Promo')} −{' '}
                      {money(
                        priced.productPromoDiscounts[draft.lines.indexOf(line)]!,
                        catalog.settings.currency,
                        locale,
                      )}
                    </small>
                  )}
                </span>
              )}
            </div>
          ))}
          {draft.note && <p className="note-callout">{draft.note}</p>}
          {promoField}
          {orderDiscounts}
          {catalog.settings.pricesEnabled && (
            <div className="basket-total">
              <strong>{t('Total')}</strong>
              {catalog.settings.pricesEnabled && (
                <strong>{money(total, catalog.settings.currency, locale)}</strong>
              )}
            </div>
          )}
          {catalog.settings.pricesEnabled && (
            <p className="muted">{t('No payment is collected.')}</p>
          )}
          <ErrorBox message={error}>
            {menuChanged && <button onClick={() => void updateCart()}>{t('Update cart')}</button>}
          </ErrorBox>
          {!(catalog.ordering?.isOpen ?? catalog.settings.isOpen) && <ClosedOrderNotice />}
          <button
            className="primary full"
            onClick={() => void submit()}
            disabled={
              busy ||
              (catalog.settings.orderMethodsEnabled && !effectiveMode) ||
              !draft.lines.length ||
              menuChanged ||
              catalogChanged ||
              invalid ||
              !priced.promoValid ||
              (!locked && !(catalog.ordering?.isOpen ?? catalog.settings.isOpen))
            }
          >
            {t(busy ? 'Checking your order…' : locked ? 'Check order again' : 'Place order')}
            <ArrowRight size={18} />
          </button>
        </Modal>
      )}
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
    if (
      order?.additions?.some((addition) => addition.status === 'pending') ||
      (order && !['pending', 'accepted', 'preparing'].includes(order.status))
    )
      setEditing(false);
  }, [order?.version]);
  useEffect(() => {
    setEditing(false);
    setError('');
  }, [token]);
  useEffect(() => {
    if (order) {
      rememberOrder(token, order);
      window.dispatchEvent(new CustomEvent('duckling-tracking-ready', { detail: token }));
    }
  }, [token, order?.version, order?.status]);
  const appearance = settings.appearance.tracker;
  const effectiveStatus =
    order?.status === 'accepted' && (!settings.detailedPreparation || !!order.preparationStartedAt)
      ? 'preparing'
      : (order?.status ?? 'pending');
  const trackerCopy = appearance.copy[effectiveStatus];
  return (
    <div
      className={`tracking-page tracker-bg-${appearance.background} tracker-card-${appearance.cardStyle}`}
      style={{ '--tracker-scale': appearance.textScale / 100 } as CSSProperties}
    >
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
              showAnimation={appearance.showAnimation}
              showProgress={appearance.showProgress}
              showEstimate={appearance.showEstimate}
              size={appearance.animationSize}
              order={order}
              status={
                order.status === 'accepted' &&
                (!settings.detailedPreparation || !!order.preparationStartedAt)
                  ? 'preparing'
                  : order.status
              }
            />
            <span className="eyebrow">{t('Order')}</span>
            <h1 className="pickup-code">{pickupLabel(order)}</h1>
            <h2>{customCopy(trackerCopy, 'title', locale)}</h2>
            <p>{customCopy(trackerCopy, 'text', locale)}</p>
            {order.statusReason && (
              <p className="status-reason" role="status">
                {order.statusReason}
              </p>
            )}
            {appearance.showTimeline && !['rejected', 'cancelled'].includes(order.status) && (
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
            <p className="hint">{customCopy(appearance, 'keepPageText', locale)}</p>
            {!['completed', 'rejected', 'cancelled'].includes(order.status) && (
              <TrackerSound status={order.status} token={token} />
            )}
            {appearance.showDetails && (
              <div className="tracking-details">
                <h3>{customCopy(appearance, 'detailsTitle', locale)}</h3>
                {appearance.showOrderNumber && (
                  <p className="order-reference">
                    {t('Order number')}: {order.orderNumber ?? order.id}
                  </p>
                )}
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
                      <strong>
                        {productPrice(item.quantity * item.unitPrice, order.currency, locale)}
                      </strong>
                    )}
                  </div>
                ))}
                {order.note && <p>{order.note}</p>}
                {order.serviceMode && (
                  <p className="order-method-label">
                    {t(order.serviceMode === 'dine-in' ? 'For here' : 'To take away')}
                  </p>
                )}
                {order.pricesEnabled && <DiscountLines order={order} />}
                {order.pricesEnabled && (
                  <div className="basket-total">
                    <strong>{t('Total')}</strong>
                    <strong>{money(order.total, order.currency, locale)}</strong>
                  </div>
                )}
              </div>
            )}
            {appearance.showHistory && (
              <details className="tracking-history">
                <summary>{t('Status history')}</summary>
                {order.history.map((entry, i) => (
                  <p key={i}>
                    <time>
                      {new Intl.DateTimeFormat(locale, {
                        hour: '2-digit',
                        minute: '2-digit',
                        timeZone: settings.timezone,
                      }).format(new Date(entry.at))}
                    </time>{' '}
                    · {customCopy(appearance.copy[entry.status], 'title', locale)}
                    {entry.reason && <small>{entry.reason}</small>}
                  </p>
                ))}
              </details>
            )}
            <div className="tracking-actions">
              {appearance.showReceipt && (
                <Link className="secondary" to={`/receipt#${token}`}>
                  <Printer size={17} />
                  {customCopy(appearance, 'receiptLabel', locale)}
                </Link>
              )}
              {appearance.showNewOrder && (
                <Link className="primary" to="/">
                  {customCopy(appearance, 'newOrderLabel', locale)}
                  <ArrowRight size={17} />
                </Link>
              )}
            </div>
            <button
              className="secondary full edit-order-action"
              disabled={
                !['pending', 'accepted', 'preparing'].includes(order.status) ||
                order.additions?.some((addition) => addition.status === 'pending')
              }
              onClick={() => setEditing(true)}
            >
              {order.additions?.some((addition) => addition.status === 'pending')
                ? t('Additions awaiting approval')
                : order.status === 'pending' ||
                    (order.status === 'accepted' &&
                      settings.detailedPreparation &&
                      !order.preparationStartedAt)
                  ? customCopy(appearance, 'editLabel', locale)
                  : ['cancelled', 'rejected', 'completed'].includes(order.status)
                    ? t('This order is closed and can no longer be edited.')
                    : order.status === 'ready'
                      ? t('Your order is ready and can no longer be changed.')
                      : customCopy(appearance, 'addLabel', locale)}
            </button>
            {order.additions?.map((addition) => (
              <section
                key={addition.id}
                className={`addition-status addition-${addition.status}`}
                role="status"
              >
                <strong>
                  {t(
                    addition.status === 'pending'
                      ? 'Additions awaiting approval'
                      : addition.status === 'accepted'
                        ? 'Additions accepted'
                        : ['accepted', 'preparing'].includes(order.status)
                          ? 'Additions declined — your original order continues.'
                          : 'Additions declined',
                  )}
                </strong>
                {addition.items.map((item, i) => (
                  <p key={i}>
                    {item.quantity} × {item.name}
                  </p>
                ))}
                {addition.note && <p>{addition.note}</p>}
              </section>
            ))}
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
  const route = useLocation();
  const token = route.hash.slice(1),
    id = new URLSearchParams(route.search).get('id');
  return <LiveReceipt key={`${id ?? ''}:${token}`} id={id} token={token} />;
}
function LiveReceipt({ id, token }: { id: string | null; token: string }) {
  const { t } = useLocale();
  const resource = useResource(() => (id ? api.order(id) : api.track(token)));
  const info = useResource(() => api.info());
  useLive(
    (changed) => {
      if (!changed || changed === 'orders') void resource.reload();
      if (!changed || changed === 'settings') void info.reload();
    },
    token || undefined,
    !!(id || token),
  );
  const order = resource.data;
  return (
    <div className="receipt-page">
      <div className="print-controls">
        <button className="secondary" onClick={returnFromReceipt}>
          <ChevronLeft size={18} />
          {t('Back')}
        </button>
        <Language />
        <button
          className="primary"
          onClick={printReceipt}
          disabled={!order || !info.data || !!resource.error}
        >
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

function GuestGreeting({ name, timezone }: { name: string; timezone: string }) {
  const { locale } = useLocale();
  const copy = useBranding().appearance.guest.copy;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      hourCycle: 'h23',
      timeZone: timezone,
    }).format(now),
  );
  return (
    <div className="guest-greeting">
      {customCopy(
        copy,
        hour >= 5 && hour < 11
          ? 'greetingMorning'
          : hour >= 11 && hour < 18
            ? 'greetingAfternoon'
            : 'greetingEvening',
        locale,
      ).replaceAll('{name}', name)}
    </div>
  );
}
function ClosedOrderNotice() {
  const settings = useBranding();
  return (
    <GuestPlaceholder
      value={settings.appearance.guest.placeholders.closed}
      compact
      className="ordering-paused-placeholder"
    />
  );
}
