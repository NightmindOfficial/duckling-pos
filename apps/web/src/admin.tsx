import { AppLogo, AppLoading, useStartupReady } from './app-brand';
import { useAdminUpdates, UpdateNotice } from './updates';
import { HistoryOrders } from './order-history';
import type { CSSProperties } from 'react';
import { HoverAccount } from './hover-account';
import { ProductContextMenu } from './product-context-menu';
import { DashboardOverview } from './dashboard';
import { CatalogDeleteDialog, type CatalogDeletion } from './catalog-delete-dialog';
import type { Dashboard } from '@duckling/contracts';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Coffee,
  Globe2,
  Users,
  Settings as SettingsIcon,
  History,
  ArrowUpRight,
  Plus,
  LogOut,
  Copy,
  Check,
  Trash2,
  Pencil,
  Download,
  Monitor,
  KeyRound,
  GripVertical,
} from 'lucide-react';
import { VERSION } from '@duckling/contracts/version';
import { SettingsPanel } from './settings';
import { ProductEditor } from './product-editor';
import { CategoryEditor } from './category-editor';
import { SortableStack, SortableItem, SortHandle } from './sortable-stack';
import { applyBranding } from './branding';
import type {
  Catalog,
  Order,
  Product,
  ProductInput,
  Settings,
  Category,
  Session,
  Role,
} from '@duckling/contracts';
import {
  api,
  currencyScale,
  errorMessage,
  productPrice,
  pickupLabel,
  useLive,
  useResource,
} from './lib';
import {
  Brand,
  DrinkArt,
  Empty,
  ErrorBox,
  Language,
  Modal,
  Status,
  Switch,
  Copyright,
  LicenseButton,
} from './components';
import { useLocale } from './i18n';

interface Member {
  id: string;
  username: string;
  role: Role;
  pinEnabled: number;
}
interface Invitation {
  id: string;
  label: string;
  displayName: string;
  pickupPrefix: string | null;
  orderCount: number;
  revoked: number;
  url: string | null;
  createdAt: string;
}
interface AdminData {
  session: Session;
  catalog: Catalog;
  orders: Order[];
  recent: Order[];
  users: Member[];
  invitations: Invitation[];
  dashboard: Dashboard;
}
const inputOf = ({
  id: _,
  version: __,
  orderable: ___,
  categoryUnavailable: ____,
  ...product
}: Product): ProductInput => product;
const roleLabels: Record<string, string> = {
  admin: 'Administrator',
  barista: 'Barista',
  kitchen: 'Kitchen',
};
export function Admin() {
  const { t, locale } = useLocale();
  const [tab, setTab] = useState(() =>
      ['Access', 'Invitations'].includes(new URLSearchParams(location.search).get('tab') ?? '')
        ? 'Access'
        : new URLSearchParams(location.search).get('tab') === 'Settings'
          ? 'Settings'
          : 'Overview',
    ),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [editing, setEditing] = useState<Product | 'new'>(),
    [category, setCategory] = useState<Category | 'new'>(),
    [link, setLink] = useState(''),
    [copied, setCopied] = useState(false);
  const [menuSearch, setMenuSearch] = useState(''),
    [menuCategory, setMenuCategory] = useState('all'),
    [menuStatus, setMenuStatus] = useState('active'),
    [editingInvitation, setEditingInvitation] = useState<Invitation>();
  const [orderedIds, setOrderedIds] = useState<string[]>([]),
    [dragged, setDragged] = useState('');
  const dragOrder = useRef<string[]>([]);
  const [contextMenu, setContextMenu] = useState<{ product: Product; x: number; y: number }>();
  const [deleting, setDeleting] = useState<CatalogDeletion>();
  const fullRefresh = useRef(true),
    cached = useRef<AdminData | undefined>(undefined);
  const data = useResource(async (): Promise<AdminData> => {
    const full = fullRefresh.current;
    fullRefresh.current = false;
    if (!full && cached.current) {
      const [orders, history, invitations, dashboard] = await Promise.all([
        api.orders(),
        api.history(undefined, 8),
        api.request<Invitation[]>('/admin/invitations'),
        api.request<Dashboard>('/admin/dashboard'),
      ]);
      return (cached.current = {
        ...cached.current,
        orders,
        recent: history.items,
        invitations,
        dashboard,
      });
    }
    const initial = await api.bootstrap();
    const session = initial.session;
    if (session?.role !== 'admin' || !initial.catalog)
      throw new Error('Administrator access required.');
    const [users, invitations, history, dashboard] = await Promise.all([
      api.request<Member[]>('/admin/users'),
      api.request<Invitation[]>('/admin/invitations'),
      api.history(undefined, 8),
      api.request<Dashboard>('/admin/dashboard'),
    ]);
    return (cached.current = {
      session,
      catalog: initial.catalog,
      orders: initial.orders ?? [],
      users,
      invitations,
      recent: history.items,
      dashboard,
    });
  });
  useLive(
    (resource) => {
      if (resource !== 'orders') fullRefresh.current = true;
      void data.reload();
    },
    undefined,
    !!data.data,
  );
  async function action(fn: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    try {
      await fn();
      fullRefresh.current = true;
      await data.reload();
      return true;
    } catch (e) {
      setError(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  const nav = [
    ['Overview', LayoutDashboard],
    ['Products', Coffee],
    ['Access', Globe2],
    ['Team', Users],
    ['Settings', SettingsIcon],
    ['History', History],
  ] as const;
  const value = data.data;
  useStartupReady(!!value || !!data.error);
  const updates = useAdminUpdates(!!value);
  const menuProducts = (value?.catalog.products ?? []).filter(
    (product) =>
      (menuCategory === 'all' || product.categoryId === menuCategory) &&
      `${product.name} ${product.description}`
        .toLocaleLowerCase(locale)
        .includes(menuSearch.toLocaleLowerCase(locale)) &&
      (menuStatus === 'all' ||
        (menuStatus === 'archived' && product.archived) ||
        (menuStatus === 'active' && !product.archived) ||
        (menuStatus === 'available' && !product.archived && product.available) ||
        (menuStatus === 'unavailable' && !product.archived && !product.available)),
  );
  const productIds = orderedIds.length
    ? orderedIds
    : [...(value?.catalog.products ?? [])].sort((a, b) => a.sort - b.sort).map((p) => p.id);
  useEffect(() => {
    if (!dragged)
      setOrderedIds(
        [...(value?.catalog.products ?? [])].sort((a, b) => a.sort - b.sort).map((p) => p.id),
      );
  }, [value?.catalog.products]);
  function moveProduct(id: string, target: string) {
    const ids = [...dragOrder.current];
    const from = ids.indexOf(id),
      to = ids.indexOf(target);
    if (from < 0 || to < 0 || from === to) return;
    if (
      value?.catalog.products.find((p) => p.id === id)?.categoryId !==
      value?.catalog.products.find((p) => p.id === target)?.categoryId
    )
      return;
    ids.splice(from, 1);
    ids.splice(to, 0, id);
    dragOrder.current = ids;
    setOrderedIds(ids);
  }
  async function persistOrder(ids: string[]) {
    if (!value) return;
    await action(() =>
      api.request('/admin/products/reorder', {
        method: 'POST',
        body: JSON.stringify({
          products: ids.map((id) => ({
            id,
            version: value.catalog.products.find((p) => p.id === id)!.version,
          })),
        }),
      }),
    );
    setOrderedIds([]);
  }
  return (
    <div className={`admin-layout ${tab === 'Settings' ? 'admin-settings' : ''}`}>
      <aside className="admin-sidebar">
        <Brand appFallback />
        <nav>
          {nav.map(([name, Icon]) => (
            <button
              key={name}
              aria-label={t(name)}
              title={t(name)}
              className={tab === name ? 'active' : ''}
              onClick={() => {
                setTab(name);
                setError('');
                window.scrollTo(0, 0);
              }}
            >
              <Icon size={19} />
              {t(name)}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <a
            className="operations-link"
            aria-label={t('Open POS')}
            title={t('Open POS')}
            href="/operations/"
            target="_blank"
            rel="noopener noreferrer"
          >
            <Monitor size={18} />
            {t('Open POS')}
            <ArrowUpRight size={16} />
          </a>
          <div className="sidebar-meta">
            <LicenseButton />
            <span className="app-version">v{VERSION}</span>
          </div>
          {value?.catalog.settings.logo && (
            <div className="software-credit">
              <AppLogo size={24} decorative />
              <span>Duckling POS</span>
            </div>
          )}
          <Copyright />
        </div>
      </aside>
      <main className="admin-main">
        <header className="admin-header">
          <span className="breadcrumb">
            {value?.catalog.settings.name ?? t('Administration')} <span>/</span> {t(tab)}
          </span>
          <div>
            <Language />
            <HoverAccount
              summary={
                <>
                  <span className="avatar">
                    {value?.session.username?.slice(0, 1).toUpperCase() ?? '?'}
                  </span>
                  <span>{value?.session.username}</span>
                </>
              }
            >
              <button onClick={() => void api.logout().then(() => location.assign('/login'))}>
                <LogOut size={17} />
                {t('Sign out')}
              </button>
            </HoverAccount>
          </div>
        </header>
        <div className="admin-content">
          <UpdateNotice updates={updates} />
          <ErrorBox message={error || data.error}>
            {data.error && <Link to="/login">{t('Sign in')}</Link>}
          </ErrorBox>
          {!value ? (
            <AppLoading />
          ) : (
            <>
              {tab === 'Overview' && (
                <>
                  <div className="page-title">
                    <div>
                      <h1>{t('Dashboard')}</h1>
                    </div>
                    <a
                      href="/operations/"
                      className="primary"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {t('Open POS')}
                      <ArrowUpRight size={18} />
                    </a>
                  </div>
                  <DashboardOverview value={value.dashboard} settings={value.catalog.settings} />
                  <div className="panel">
                    <div className="panel-heading">
                      <h2>{t('Recent orders')}</h2>
                      <a href="/operations/#/kitchen">
                        {t('Open kitchen')}
                        <ArrowUpRight size={15} />
                      </a>
                    </div>
                    <OrderTable orders={value.recent} settings={value.catalog.settings} />
                  </div>
                </>
              )}
              {tab === 'Products' && (
                <>
                  <div className="page-title">
                    <div>
                      <h1>{t('Products')}</h1>
                      <p>
                        {value.catalog.products.filter((p) => !p.archived).length} {t('Products')}
                      </p>
                    </div>
                    <button
                      className="primary"
                      onClick={() => setEditing('new')}
                      disabled={!value.catalog.categories.length}
                    >
                      <Plus size={18} />
                      {t('New product')}
                    </button>
                  </div>
                  {!value.catalog.categories.length && (
                    <div className="empty-category-notice" role="status">
                      <strong>{t('Start with a category')}</strong>
                      <p>{t('Create your first category below, then add products to it.')}</p>
                    </div>
                  )}
                  <section className="category-management">
                    <details open={!value.catalog.categories.length}>
                      <summary>
                        {t('Categories')} <span>{value.catalog.categories.length}</span>
                      </summary>
                      <p className="hint">
                        {t(
                          'Drag categories into menu order. With a keyboard, press Space, use the arrow keys, then Space again.',
                        )}
                      </p>
                      <SortableStack
                        ids={value.catalog.categories.map((c) => c.id)}
                        change={(ids) => {
                          if (!busy)
                            void action(() =>
                              api.request('/admin/categories/reorder', {
                                method: 'POST',
                                body: JSON.stringify({
                                  categories: ids.map((id) =>
                                    value.catalog.categories.find((c) => c.id === id)!,
                                  ),
                                }),
                              }),
                            );
                        }}
                      >
                        <div className="category-order-list" aria-busy={busy}>
                          {value.catalog.categories.map((c, index) => (
                            <SortableItem key={c.id} id={c.id}>
                              <div
                                className="category-order-row"
                                style={{ '--category-color': c.color } as CSSProperties}
                              >
                                <SortHandle
                                  label={`${t('Move category')} ${c.name}`}
                                  disabled={busy}
                                />
                                <span className="category-position">{index + 1}</span>
                                <button
                                  style={{ background: c.color }}
                                  className="category-chip"
                                  onClick={() => setCategory(c)}
                                >
                                  {c.name}
                                  <Pencil size={15} />
                                </button>
                                <Switch
                                  label={`${t('Available')}: ${c.name}`}
                                  checked={c.available !== false}
                                  disabled={busy}
                                  change={(available) =>
                                    void action(() =>
                                      api.request(`/categories/${c.id}/availability`, {
                                        method: 'POST',
                                        body: JSON.stringify({
                                          available,
                                          expected: c.available !== false,
                                        }),
                                      }),
                                    )
                                  }
                                />
                              </div>
                            </SortableItem>
                          ))}
                        </div>
                      </SortableStack>
                    </details>
                    <button className="secondary" onClick={() => setCategory('new')}>
                      <Plus size={16} />
                      {t('New category')}
                    </button>
                  </section>
                  <div className="catalog-toolbar">
                    <label>
                      {t('Search products')}
                      <input
                        type="search"
                        value={menuSearch}
                        onChange={(e) => setMenuSearch(e.target.value)}
                        placeholder={t('Name or description')}
                      />
                    </label>
                    <label>
                      {t('Category')}
                      <select
                        value={menuCategory}
                        onChange={(e) => setMenuCategory(e.target.value)}
                      >
                        <option value="all">{t('All categories')}</option>
                        {value.catalog.categories.map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {t('Product status')}
                      <select value={menuStatus} onChange={(e) => setMenuStatus(e.target.value)}>
                        {[
                          ['active', 'Active products'],
                          ['available', 'Available'],
                          ['unavailable', 'Not available'],
                          ['archived', 'Archived'],
                          ['all', 'All statuses'],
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
                      'Drag the handle to reorder products. With a keyboard, focus a handle and use the arrow keys.',
                    )}
                  </p>
                  {!menuProducts.length && (
                    <div className="panel">
                      <Empty title={t('No matching products')} />
                      <button
                        className="secondary"
                        onClick={() => {
                          setMenuSearch('');
                          setMenuCategory('all');
                          setMenuStatus('active');
                        }}
                      >
                        {t('Clear filters')}
                      </button>
                    </div>
                  )}
                  {value.catalog.categories
                    .filter((category) =>
                      menuProducts.some((product) => product.categoryId === category.id),
                    )
                    .map((category) => (
                      <section
                        className="admin-category-section"
                        key={category.id}
                        aria-label={category.name}
                      >
                        <h2
                          className="admin-category-heading"
                          style={{ '--category-color': category.color } as CSSProperties}
                        >
                          {category.name}
                        </h2>
                        <div className="admin-products">
                          {menuProducts
                            .filter((product) => product.categoryId === category.id)
                            .sort((a, b) =>
                              orderedIds.length
                                ? orderedIds.indexOf(a.id) - orderedIds.indexOf(b.id)
                                : a.sort - b.sort,
                            )
                            .map((product) => (
                              <article
                                data-product-id={product.id}
                                className={`admin-product ${dragged === product.id ? 'dragging' : ''} ${product.archived ? 'archived' : ''} ${!product.available ? 'sold-out' : ''}`}
                                style={{
                                  borderTopColor: value.catalog.categories.find(
                                    (c) => c.id === product.categoryId,
                                  )?.color,
                                }}
                                key={product.id}
                                tabIndex={0}
                                onContextMenu={(event) => {
                                  event.preventDefault();
                                  if (!busy)
                                    setContextMenu({
                                      product,
                                      x: event.clientX,
                                      y: event.clientY,
                                    });
                                }}
                                onKeyDown={(event) => {
                                  if (
                                    event.key === 'ContextMenu' ||
                                    (event.shiftKey && event.key === 'F10')
                                  ) {
                                    event.preventDefault();
                                    const box = event.currentTarget.getBoundingClientRect();
                                    setContextMenu({
                                      product,
                                      x: box.left + 20,
                                      y: box.top + 30,
                                    });
                                  }
                                }}
                              >
                                <button
                                  className="product-drag-handle"
                                  disabled={busy}
                                  aria-label={`${t('Move product')}: ${product.name}`}
                                  onPointerDown={(event) => {
                                    event.preventDefault();
                                    event.currentTarget.setPointerCapture(event.pointerId);
                                    dragOrder.current = [...productIds];
                                    setDragged(product.id);
                                  }}
                                  onPointerMove={(event) => {
                                    if (dragged !== product.id) return;
                                    const target = document
                                      .elementFromPoint(event.clientX, event.clientY)
                                      ?.closest<HTMLElement>('[data-product-id]')
                                      ?.dataset.productId;
                                    if (target) moveProduct(product.id, target);
                                    if (event.clientY > innerHeight - 70) window.scrollBy(0, 18);
                                    if (event.clientY < 90) window.scrollBy(0, -18);
                                  }}
                                  onPointerUp={() => {
                                    if (dragged !== product.id) return;
                                    const ids = [...dragOrder.current];
                                    setDragged('');
                                    void persistOrder(ids);
                                  }}
                                  onPointerCancel={() => {
                                    setDragged('');
                                    setOrderedIds([]);
                                  }}
                                  onKeyDown={(event) => {
                                    if (
                                      !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(
                                        event.key,
                                      )
                                    )
                                      return;
                                    event.preventDefault();
                                    dragOrder.current = [...productIds];
                                    const i = productIds.indexOf(product.id),
                                      delta = ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 1;
                                    const target = productIds[i + delta];
                                    if (target) {
                                      moveProduct(product.id, target);
                                      void persistOrder(dragOrder.current);
                                    }
                                  }}
                                >
                                  <GripVertical size={21} />
                                </button>
                                <DrinkArt
                                  name={product.name}
                                  color={product.color}
                                  categoryColor={
                                    value.catalog.categories.find(
                                      (category) => category.id === product.categoryId,
                                    )?.color
                                  }
                                  image={product.image}
                                />
                                <div>
                                  <span className="admin-category-label">
                                    {
                                      value.catalog.categories.find(
                                        (c) => c.id === product.categoryId,
                                      )?.name
                                    }
                                  </span>
                                  <h3>{product.name}</h3>
                                  <small className="muted">
                                    {product.groups.length} {t('Option groups')}
                                  </small>
                                  <p>
                                    {productPrice(
                                      product.price,
                                      value.catalog.settings.currency,
                                      locale,
                                    )}
                                  </p>
                                  {product.archived && (
                                    <span className="status">{t('Archived')}</span>
                                  )}
                                </div>
                                <div className="product-row-actions">
                                  <ProductToggle
                                    product={product}
                                    busy={busy}
                                    save={(available) =>
                                      action(() =>
                                        api.saveProduct(
                                          { ...inputOf(product), available },
                                          product.id,
                                        ),
                                      )
                                    }
                                  />
                                  <ProductToggle
                                    product={product}
                                    busy={busy}
                                    field="signature"
                                    save={(signature) =>
                                      action(() =>
                                        api.saveProduct(
                                          { ...inputOf(product), signature },
                                          product.id,
                                        ),
                                      )
                                    }
                                  />
                                  <button className="secondary" onClick={() => setEditing(product)}>
                                    <Pencil size={15} />
                                    {t('Edit product')}
                                  </button>
                                </div>
                              </article>
                            ))}
                        </div>
                      </section>
                    ))}
                </>
              )}
              {tab === 'Access' && (
                <>
                  <div className="page-title">
                    <div>
                      <h1>{t('Access')}</h1>
                      <p>
                        {t(
                          'Choose who can open your menu. Personal invitation links work with either access mode.',
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="panel public-access-panel">
                    <div>
                      <h2>{t('Public menu access')}</h2>
                      <p>
                        {t(
                          'Allow guests to open the menu without an invitation. Guest ordering must also be enabled to place orders.',
                        )}
                      </p>
                    </div>
                    <Switch
                      label={t('Public menu access')}
                      checked={value.catalog.settings.publicAccessEnabled ?? false}
                      disabled={busy}
                      change={(enabled) =>
                        void action(() =>
                          api.settings({ ...value.catalog.settings, publicAccessEnabled: enabled }),
                        )
                      }
                    />
                  </div>
                  <InvitationForm
                    phraseMode={value.catalog.settings.pickup.mode === 'phrases'}
                    busy={busy}
                    save={async (input) => {
                      let url = '';
                      const ok = await action(async () => {
                        url = (
                          await api.request<{ url: string }>('/admin/invitations', {
                            method: 'POST',
                            body: JSON.stringify(input),
                          })
                        ).url;
                      });
                      if (ok) {
                        setLink(url);
                        setCopied(false);
                      }
                      return ok;
                    }}
                  />
                  <div className="panel table-wrap">
                    <table className="invitation-table">
                      <thead>
                        <tr>
                          <th>{t('Name')}</th>
                          <th>{t('Display name')}</th>
                          <th>{t('Pickup prefix')}</th>
                          <th>{t('Orders')}</th>
                          <th>{t('Created')}</th>
                          <th>{t('Status')}</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {value.invitations.map((invite) => (
                          <tr key={invite.id}>
                            <td>
                              <Globe2 size={18} />
                              {invite.label}
                            </td>
                            <td>{invite.displayName || '—'}</td>
                            <td>
                              {value.catalog.settings.pickup.mode === 'phrases'
                                ? '—'
                                : invite.pickupPrefix === null
                                  ? t('Default')
                                  : invite.pickupPrefix || t('No prefix')}
                            </td>
                            <td>{invite.orderCount ?? 0}</td>
                            <td>{new Date(invite.createdAt).toLocaleDateString(locale)}</td>
                            <td>
                              <span className={`status ${invite.revoked ? '' : 'status-accepted'}`}>
                                {t(invite.revoked ? 'Revoked' : 'Available')}
                              </span>
                            </td>
                            <td>
                              <button
                                className="text-button"
                                disabled={busy}
                                onClick={() => setEditingInvitation(invite)}
                              >
                                <Pencil size={15} />
                                {t('Edit')}
                              </button>
                              <button
                                className="text-button"
                                disabled={busy}
                                onClick={() =>
                                  void action(async () => {
                                    const url =
                                      invite.url ??
                                      (
                                        await api.request<{ url: string }>(
                                          `/admin/invitations/${invite.id}/link`,
                                          { method: 'POST' },
                                        )
                                      ).url;
                                    try {
                                      await navigator.clipboard.writeText(url);
                                      setLink(url);
                                      setCopied(true);
                                    } catch {
                                      setLink(url);
                                      setCopied(false);
                                    }
                                  })
                                }
                              >
                                <Copy size={16} />
                                {t(invite.url ? 'Copy link' : 'Renew and copy link')}
                              </button>
                              {!invite.revoked && (
                                <button
                                  className="text-button danger"
                                  disabled={busy}
                                  onClick={() => {
                                    if (confirm(t('Revoke') + '?'))
                                      void action(() =>
                                        api.request(`/admin/invitations/${invite.id}`, {
                                          method: 'DELETE',
                                        }),
                                      );
                                  }}
                                >
                                  {t('Revoke')}
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {!value.invitations.length && <Empty title={t('No invitations yet')} />}
                  </div>
                </>
              )}
              {tab === 'Team' && (
                <>
                  <div className="page-title">
                    <div>
                      <h1>{t('Team management')}</h1>
                    </div>
                  </div>
                  <TeamForm
                    busy={busy}
                    create={(body) =>
                      action(() =>
                        api.request('/admin/users', {
                          method: 'POST',
                          body: JSON.stringify(body),
                        }),
                      )
                    }
                  />
                  <div className="panel table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>{t('Username')}</th>
                          <th>{t('Role')}</th>
                          <th>{t('Actions')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {value.users.map((user) => (
                          <TeamRow
                            key={user.id}
                            user={user}
                            self={user.username === value.session.username}
                            busy={busy}
                            action={action}
                          />
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
              {tab === 'Settings' && (
                <SettingsPanel
                  updates={updates}
                  saveError={error}
                  settings={value.catalog.settings}
                  busy={busy}
                  save={(settings) =>
                    action(async () => {
                      await api.settings(settings);
                      applyBranding(settings);
                    })
                  }
                  pairing={() =>
                    action(async () => {
                      const result = await api.request<{ url: string }>('/admin/displays', {
                        method: 'POST',
                      });
                      setLink(result.url);
                      setCopied(false);
                    })
                  }
                  revoke={() => action(() => api.request('/admin/displays', { method: 'DELETE' }))}
                />
              )}
              {tab === 'History' && (
                <>
                  <div className="page-title">
                    <div>
                      <h1>{t('History')}</h1>
                    </div>
                  </div>
                  <HistoryOrders
                    settings={value.catalog.settings}
                    table={(orders) => (
                      <OrderTable orders={orders} settings={value.catalog.settings} />
                    )}
                  />
                </>
              )}
            </>
          )}
        </div>
      </main>
      {editing && value && (
        <ProductEditor
          product={editing === 'new' ? undefined : editing}
          categories={value.catalog.categories}
          currency={value.catalog.settings.currency}
          initialSort={Math.max(-1, ...value.catalog.products.map((product) => product.sort)) + 1}
          onClose={() => setEditing(undefined)}
          save={async (product, id) => {
            await api.saveProduct(product, id);
            fullRefresh.current = true;
            setEditing(undefined);
            await data.reload();
          }}
          remove={
            editing === 'new'
              ? undefined
              : () => {
                  setDeleting({ kind: 'product', value: editing });
                  setEditing(undefined);
                }
          }
        />
      )}
      {editingInvitation && value && (
        <Modal
          className="invitation-modal"
          title={t('Edit invitation')}
          onClose={() => setEditingInvitation(undefined)}
        >
          <InvitationForm
            invitation={editingInvitation}
            phraseMode={value.catalog.settings.pickup.mode === 'phrases'}
            busy={busy}
            save={async (input) => {
              const ok = await action(() =>
                api.request(`/admin/invitations/${editingInvitation.id}`, {
                  method: 'PUT',
                  body: JSON.stringify(input),
                }),
              );
              if (ok) setEditingInvitation(undefined);
              return ok;
            }}
          />
        </Modal>
      )}
      {category && (
        <CategoryEditor
          initialSort={Math.max(-1, ...(value?.catalog.categories ?? []).map((c) => c.sort)) + 1}
          category={category}
          remove={
            category === 'new' || !value
              ? undefined
              : () => {
                  setDeleting({
                    kind: 'category',
                    value: category,
                    products: value.catalog.products.filter((p) => p.categoryId === category.id),
                  });
                  setCategory(undefined);
                }
          }
          onClose={() => setCategory(undefined)}
          save={async (body, id) => {
            await api.saveCategory(body, id);
            fullRefresh.current = true;
            await data.reload();
          }}
        />
      )}
      {contextMenu && (
        <ProductContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          archived={contextMenu.product.archived}
          close={() => setContextMenu(undefined)}
          duplicate={() =>
            void action(() =>
              api.saveProduct({
                ...inputOf(contextMenu.product),
                name: contextMenu.product.name.slice(0, 100) + t(' (copy)'),
                archived: false,
                available: false,
                sort: Math.max(-1, ...(value?.catalog.products ?? []).map((p) => p.sort)) + 1,
                groups: contextMenu.product.groups.map((g) => ({
                  ...g,
                  id: crypto.randomUUID(),
                  options: g.options.map((o) => ({ ...o, id: crypto.randomUUID() })),
                })),
              }),
            )
          }
          archive={() =>
            void action(() =>
              api.saveProduct(
                { ...inputOf(contextMenu.product), archived: !contextMenu.product.archived },
                contextMenu.product.id,
              ),
            )
          }
          remove={() => setDeleting({ kind: 'product', value: contextMenu.product })}
        />
      )}
      {deleting && (
        <CatalogDeleteDialog
          target={deleting}
          close={() => setDeleting(undefined)}
          remove={async () => {
            const path =
              deleting.kind === 'product'
                ? `/admin/products/${deleting.value.id}`
                : `/admin/categories/${deleting.value.id}`;
            const body =
              deleting.kind === 'product'
                ? { version: deleting.value.version }
                : { products: deleting.products.map(({ id, version }) => ({ id, version })) };
            await api.request(path, { method: 'DELETE', body: JSON.stringify(body) });
            fullRefresh.current = true;
            await data.reload();
          }}
        />
      )}
      {link && (
        <Modal title={t('Copy link')} onClose={() => setLink('')}>
          <p>
            {t(
              link.includes('/pair/')
                ? 'Copy this link now. It is only shown once.'
                : 'You can copy this invitation again from the list.',
            )}
          </p>
          {link.includes('/pair/') && (
            <p>{t('Pairing link expires in 10 minutes and works once.')}</p>
          )}
          <input className="share-link" readOnly value={link} onFocus={(e) => e.target.select()} />
          <button className="primary full" onClick={() => void copy()}>
            {copied ? <Check size={17} /> : <Copy size={17} />} {t(copied ? 'Copied' : 'Copy link')}
          </button>
        </Modal>
      )}
    </div>
  );
}
function ProductToggle({
  product,
  busy,
  save,
  field = 'available',
}: {
  product: Product;
  field?: 'available' | 'signature';
  busy: boolean;
  save: (available: boolean) => Promise<boolean>;
}) {
  const { t } = useLocale();
  const [available, setAvailable] = useState(Boolean(product[field]));
  useEffect(() => setAvailable(Boolean(product[field])), [product[field]]);
  return (
    <label className="switch-label">
      <Switch
        label={field === 'signature' ? 'Signature Picks' : t('Available')}
        checked={available}
        disabled={busy}
        change={(next) => {
          setAvailable(next);
          void save(next).then((ok) => {
            if (!ok) setAvailable(Boolean(product[field]));
          });
        }}
      />
      {field === 'signature' ? 'Signature Picks' : t('Available')}
    </label>
  );
}

function TeamForm({
  busy,
  create,
}: {
  busy: boolean;
  create: (body: unknown) => Promise<boolean>;
}) {
  const { t } = useLocale();
  return (
    <form
      className="panel form-grid team-form"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const body = Object.fromEntries(new FormData(form));
        void create(body).then((ok) => {
          if (ok) form.reset();
        });
      }}
    >
      <h2>{t('New team member')}</h2>
      <label>
        {t('Username')}
        <input name="username" required minLength={2} maxLength={50} />
      </label>
      <label>
        {t('Password')}
        <input
          name="password"
          type="password"
          required
          minLength={12}
          maxLength={200}
          autoComplete="new-password"
        />
      </label>
      <label>
        {t('Role')}
        <select name="role">
          <option value="barista">{t('Barista')}</option>
          <option value="kitchen">{t('Kitchen')}</option>
          <option value="admin">{t('Administrator')}</option>
        </select>
      </label>
      <button className="primary" disabled={busy}>
        {t('Create account')}
      </button>
    </form>
  );
}
function TeamRow({
  user,
  self,
  busy,
  action,
}: {
  user: Member;
  self: boolean;
  busy: boolean;
  action: (fn: () => Promise<unknown>) => Promise<boolean>;
}) {
  const { t } = useLocale();
  const [reset, setReset] = useState(false),
    [pinOpen, setPinOpen] = useState(false),
    [pin, setPin] = useState(''),
    [password, setPassword] = useState('');
  return (
    <>
      <tr>
        <td>
          <span className="avatar small">{user.username.slice(0, 1).toUpperCase()}</span>
          {user.username}
        </td>
        <td>{t(roleLabels[user.role])}</td>
        <td>
          <div className="row-actions">
            <button className="text-button" onClick={() => setReset(true)}>
              <KeyRound size={15} />
              {t('Reset password')}
            </button>
            <button className="text-button" onClick={() => setPinOpen((v) => !v)}>
              <KeyRound size={15} />
              {t(user.pinEnabled ? 'Change PIN' : 'Set PIN')}
            </button>
            {!self && (
              <button
                className="text-button danger"
                disabled={busy}
                onClick={() => {
                  if (confirm(`${t('Delete')} ${user.username}?`))
                    void action(() => api.request(`/admin/users/${user.id}`, { method: 'DELETE' }));
                }}
              >
                <Trash2 size={15} />
                {t('Delete')}
              </button>
            )}
          </div>
        </td>
      </tr>
      {pinOpen && (
        <tr>
          <td colSpan={3}>
            <form
              className="inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                void action(() =>
                  api.request(`/admin/users/${user.id}/pin`, {
                    method: 'PUT',
                    body: JSON.stringify({ pin }),
                  }),
                ).then((ok) => {
                  if (ok) {
                    setPinOpen(false);
                    setPin('');
                  }
                });
              }}
            >
              <label>
                {t('Your 6-digit PIN')}
                <input
                  type="password"
                  inputMode="numeric"
                  required
                  pattern="[0-9]{6}"
                  minLength={6}
                  maxLength={6}
                  autoComplete="new-password"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                />
              </label>
              <button className="primary" disabled={busy}>
                {t('Save PIN')}
              </button>
              {!!user.pinEnabled && (
                <button
                  className="text-button danger"
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void action(() =>
                      api.request(`/admin/users/${user.id}/pin`, { method: 'DELETE' }),
                    ).then((ok) => {
                      if (ok) setPinOpen(false);
                    })
                  }
                >
                  {t('Remove PIN')}
                </button>
              )}
              <button className="secondary" type="button" onClick={() => setPinOpen(false)}>
                {t('Cancel')}
              </button>
            </form>
          </td>
        </tr>
      )}
      {reset && (
        <tr>
          <td colSpan={3}>
            <form
              className="inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                void action(() =>
                  api.request(`/admin/users/${user.id}/password`, {
                    method: 'POST',
                    body: JSON.stringify({ password }),
                  }),
                ).then((ok) => {
                  if (!ok) return;
                  setReset(false);
                  setPassword('');
                });
              }}
            >
              <input
                type="password"
                required
                minLength={12}
                maxLength={200}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-label={t('Password')}
              />
              <button className="primary" disabled={busy}>
                {t('Reset password')}
              </button>
              <button type="button" className="secondary" onClick={() => setReset(false)}>
                {t('Cancel')}
              </button>
            </form>
          </td>
        </tr>
      )}
    </>
  );
}
function OrderTable({ orders, settings }: { orders: Order[]; settings: Settings }) {
  const { t, locale } = useLocale();
  const showMethods = settings.orderMethodsEnabled || orders.some((order) => order.serviceMode);
  return orders.length ? (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>{t('Pickup code')}</th>
            <th>{t('Order number')}</th>
            <th>{t('Status')}</th>
            <th>{t('Source')}</th>
            {showMethods && <th>{t('Order method')}</th>}
            <th>{t('Created at')}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => (
            <tr key={order.id}>
              <td>
                <strong>{pickupLabel(order)}</strong>
                <small>{order.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}</small>
              </td>
              <td className="order-reference">{order.orderNumber ?? order.id}</td>
              <td>
                <Status status={order.status} />
              </td>
              <td>{t(order.source === 'guest' ? 'Guest' : 'POS')}</td>
              {showMethods && (
                <td>
                  {order.serviceMode
                    ? t(order.serviceMode === 'dine-in' ? 'For here' : 'To take away')
                    : '—'}
                </td>
              )}
              <td>
                {new Intl.DateTimeFormat(locale, {
                  dateStyle: 'short',
                  timeStyle: 'short',
                  timeZone: settings.timezone,
                }).format(new Date(order.createdAt))}
              </td>
              <td>
                <Link className="text-button" to={`/receipt?id=${order.id}`}>
                  {t('Open receipt')}
                  <ArrowUpRight size={14} />
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty title={t('No orders yet')} description={t('Your first order will appear here.')} />
  );
}

function InvitationForm({
  invitation,
  phraseMode,
  busy,
  save,
}: {
  invitation?: Invitation;
  phraseMode: boolean;
  busy: boolean;
  save: (input: {
    label: string;
    displayName: string;
    pickupPrefix: string | null;
  }) => Promise<boolean>;
}) {
  const { t } = useLocale();
  const displayNameId = useId();
  const [custom, setCustom] = useState(invitation?.pickupPrefix != null);
  return (
    <form
      className="invitation-form panel"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget,
          data = new FormData(form);
        void save({
          label: String(data.get('label')),
          displayName: String(data.get('displayName') ?? ''),
          pickupPrefix: phraseMode
            ? (invitation?.pickupPrefix ?? null)
            : custom
              ? String(data.get('pickupPrefix') ?? '')
              : null,
        }).then((ok) => {
          if (ok && !invitation) {
            form.reset();
            setCustom(false);
          }
        });
      }}
    >
      <div className="form-grid">
        <label>
          {t('Invitation name')}
          <input name="label" required maxLength={80} defaultValue={invitation?.label} />
        </label>
        <div>
          <label htmlFor={displayNameId}>{t('Display name')}</label>
          <input
            id={displayNameId}
            name="displayName"
            maxLength={80}
            defaultValue={invitation?.displayName}
            aria-describedby={`${displayNameId}-hint`}
          />
          <small id={`${displayNameId}-hint`} className="hint">
            {t('Optional. Used to greet the guest; leave empty to hide the greeting.')}
          </small>
        </div>
      </div>
      <fieldset className="prefix-setting" disabled={phraseMode}>
        <legend>{t('Invitation pickup prefix')}</legend>
        <label className="checkbox-row">
          <input type="checkbox" checked={custom} onChange={(e) => setCustom(e.target.checked)} />
          {t('Use a specific prefix')}
        </label>
        <input
          name="pickupPrefix"
          aria-label={t('Invitation pickup prefix')}
          maxLength={12}
          disabled={!custom}
          defaultValue={invitation?.pickupPrefix ?? ''}
        />
        <small className="hint">
          {t(
            phraseMode
              ? 'Prefixes are disabled in phrase mode.'
              : custom
                ? 'Leave empty for no prefix.'
                : 'Inherits the guest prefix or global default.',
          )}
        </small>
      </fieldset>
      <button className="primary" disabled={busy}>
        {invitation ? <Pencil size={16} /> : <Plus size={16} />}{' '}
        {t(invitation ? 'Save' : 'Create invitation')}
      </button>
    </form>
  );
}
