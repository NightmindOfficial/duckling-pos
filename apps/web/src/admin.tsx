import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Coffee,
  Ticket,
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
import { pastelPalette } from '@duckling/contracts/defaults';
import { SettingsPanel } from './settings';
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
import { api, currencyScale, errorMessage, money, useLive, useResource } from './lib';
import {
  Brand,
  Connection,
  DrinkArt,
  Empty,
  ErrorBox,
  Language,
  Modal,
  Status,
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
}
const inputOf = ({ id: _, version: __, ...product }: Product): ProductInput => product;
const roleLabels: Record<string, string> = {
  admin: 'Administrator',
  barista: 'Barista',
  kitchen: 'Kitchen',
};
export function Admin() {
  const { t, locale } = useLocale();
  const [tab, setTab] = useState('Overview'),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [editing, setEditing] = useState<Product | 'new'>(),
    [category, setCategory] = useState<Category | 'new'>(),
    [link, setLink] = useState(''),
    [copied, setCopied] = useState(false);
  const [orderedIds, setOrderedIds] = useState<string[]>([]),
    [dragged, setDragged] = useState('');
  const dragOrder = useRef<string[]>([]);
  const fullRefresh = useRef(true),
    cached = useRef<AdminData | undefined>(undefined);
  const data = useResource(async (): Promise<AdminData> => {
    const full = fullRefresh.current;
    fullRefresh.current = false;
    if (!full && cached.current) {
      const [orders, history] = await Promise.all([api.orders(), api.history(undefined, 8)]);
      return (cached.current = { ...cached.current, orders, recent: history.items });
    }
    const initial = await api.bootstrap();
    const session = initial.session;
    if (session?.role !== 'admin' || !initial.catalog)
      throw new Error('Administrator access required.');
    const [users, invitations, history] = await Promise.all([
      api.request<Member[]>('/admin/users'),
      api.request<Invitation[]>('/admin/invitations'),
      api.history(undefined, 8),
    ]);
    return (cached.current = {
      session,
      catalog: initial.catalog,
      orders: initial.orders ?? [],
      users,
      invitations,
      recent: history.items,
    });
  });
  const live = useLive(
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
    ['Menu', Coffee],
    ['Invitations', Ticket],
    ['Team', Users],
    ['Settings', SettingsIcon],
    ['History', History],
  ] as const;
  const value = data.data;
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
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <Brand />
        <div className="workspace-label">{t('Administration')}</div>
        <nav>
          {nav.map(([name, Icon]) => (
            <button
              key={name}
              className={tab === name ? 'active' : ''}
              onClick={() => {
                setTab(name);
                setError('');
              }}
            >
              <Icon size={19} />
              {t(name)}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <a className="operations-link" href="/operations/">
            <Monitor size={18} />
            {t('Open POS')}
            <ArrowUpRight size={16} />
          </a>
          <a href="/source.zip">{t('Source code')} · AGPL-3.0</a>
          <span className="app-version">v{VERSION}</span>
        </div>
      </aside>
      <main className="admin-main">
        <header className="admin-header">
          <span className="breadcrumb">
            {value?.catalog.settings.name ?? t('Administration')} <span>/</span> {t(tab)}
          </span>
          <div>
            <Connection live={live} />
            <Language />
            <details className="account-menu">
              <summary>
                <span className="avatar">
                  {value?.session.username?.slice(0, 1).toUpperCase() ?? '?'}
                </span>
                <span>{value?.session.username}</span>
              </summary>
              <div>
                <button onClick={() => void api.logout().then(() => location.assign('/login'))}>
                  <LogOut size={17} />
                  {t('Sign out')}
                </button>
              </div>
            </details>
          </div>
        </header>
        <div className="admin-content">
          <ErrorBox message={error || data.error}>
            {data.error && <Link to="/login">{t('Sign in')}</Link>}
          </ErrorBox>
          {!value ? (
            <Empty title={t('Loading…')} />
          ) : (
            <>
              {tab === 'Overview' && (
                <>
                  <div className="page-title">
                    <div>
                      <span className="eyebrow">
                        {new Intl.DateTimeFormat(locale, {
                          weekday: 'long',
                          day: 'numeric',
                          month: 'long',
                          timeZone: value.catalog.settings.timezone,
                        }).format(new Date())}
                      </span>
                      <h1>{t('A good day starts here.')}</h1>
                      <p>{t('Your café, at a glance.')}</p>
                    </div>
                    <a href="/operations/" className="primary">
                      {t('Open POS')}
                      <ArrowUpRight size={18} />
                    </a>
                  </div>
                  <div className="stats-grid">
                    {[
                      [
                        'Active orders',
                        value.orders.filter((o) =>
                          ['pending', 'accepted', 'preparing', 'ready'].includes(o.status),
                        ).length,
                        Coffee,
                      ],
                      [
                        'Waiting',
                        value.orders.filter((o) => o.status === 'pending').length,
                        Ticket,
                      ],
                      ['Ready', value.orders.filter((o) => o.status === 'ready').length, Check],
                    ].map(([label, count, Icon]) => {
                      const Glyph = Icon as typeof Coffee;
                      return (
                        <div className="stat-card" key={String(label)}>
                          <div>
                            <span>{t(String(label))}</span>
                            <Glyph size={21} />
                          </div>
                          <strong>{String(count).padStart(2, '0')}</strong>
                          <span className="stat-rule" />
                        </div>
                      );
                    })}
                  </div>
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
              {tab === 'Menu' && (
                <>
                  <div className="page-title">
                    <div>
                      <span className="eyebrow">YOUR DAILY SELECTION</span>
                      <h1>{t('Menu')}</h1>
                      <p>
                        {value.catalog.products.filter((p) => !p.archived).length}{' '}
                        {t('Products').toLowerCase()}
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
                  <div className="category-editor">
                    <strong>{t('Categories')}</strong>
                    {value.catalog.categories.map((c) => (
                      <button
                        key={c.id}
                        style={{ background: c.color }}
                        className="category-chip"
                        onClick={() => setCategory(c)}
                      >
                        {c.name}
                        <Pencil size={12} />
                      </button>
                    ))}
                    <button className="text-button" onClick={() => setCategory('new')}>
                      <Plus size={16} />
                      {t('New category')}
                    </button>
                  </div>
                  <p className="hint">
                    {t(
                      'Drag the handle to reorder products. With a keyboard, focus a handle and use the arrow keys.',
                    )}
                  </p>
                  <div className="admin-products">
                    {[...value.catalog.products]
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
                                ?.closest<HTMLElement>('[data-product-id]')?.dataset.productId;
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
                            image={product.image}
                          />
                          <div>
                            <span className="eyebrow">
                              {
                                value.catalog.categories.find((c) => c.id === product.categoryId)
                                  ?.name
                              }
                            </span>
                            <h3>{product.name}</h3>
                            <p>{money(product.price, value.catalog.settings.currency, locale)}</p>
                            {product.archived && <span className="status">{t('Archived')}</span>}
                          </div>
                          <div className="product-row-actions">
                            <AvailabilityToggle
                              product={product}
                              busy={busy}
                              save={(available) =>
                                action(() =>
                                  api.saveProduct({ ...inputOf(product), available }, product.id),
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
                </>
              )}
              {tab === 'Invitations' && (
                <>
                  <div className="page-title">
                    <div>
                      <span className="eyebrow">GOOD COFFEE, GOOD COMPANY</span>
                      <h1>{t('Invite your people.')}</h1>
                      <p>
                        {t(
                          'Guests need a link, not an account. Revoking an invitation stops new orders; existing tracking links still work.',
                        )}
                      </p>
                    </div>
                  </div>
                  <form
                    className="inline-form panel"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const form = e.currentTarget;
                      const label = String(new FormData(form).get('label'));
                      void action(async () => {
                        const result = await api.request<{ url: string }>('/admin/invitations', {
                          method: 'POST',
                          body: JSON.stringify({ label }),
                        });
                        setLink(result.url);
                        setCopied(false);
                        form.reset();
                      });
                    }}
                  >
                    <label>
                      {t('Invitation name')}
                      <input name="label" required maxLength={80} placeholder="Friends & family" />
                    </label>
                    <button className="primary" disabled={busy}>
                      <Plus size={18} />
                      {t('Create invitation')}
                    </button>
                  </form>
                  <div className="panel table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>{t('Name')}</th>
                          <th>{t('Created')}</th>
                          <th>{t('Status')}</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {value.invitations.map((invite) => (
                          <tr key={invite.id}>
                            <td>
                              <Ticket size={17} />
                              {invite.label}
                            </td>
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
                      <span className="eyebrow">BEHIND EVERY GOOD CUP</span>
                      <h1>{t('Everyone has their place.')}</h1>
                    </div>
                  </div>
                  <TeamForm
                    busy={busy}
                    create={(body) =>
                      action(() =>
                        api.request('/admin/users', { method: 'POST', body: JSON.stringify(body) }),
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
                      <span className="eyebrow">EVERY CUP HAS A STORY</span>
                      <h1>{t('History')}</h1>
                    </div>
                  </div>
                  <HistoryOrders settings={value.catalog.settings} />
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
          onClose={() => setEditing(undefined)}
          save={async (product, id) => {
            await api.saveProduct(product, id);
            setEditing(undefined);
            await data.reload();
          }}
        />
      )}
      {category && (
        <Modal
          title={t(category === 'new' ? 'New category' : 'Categories')}
          onClose={() => setCategory(undefined)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fields = new FormData(e.currentTarget);
              void action(async () => {
                await api.saveCategory(
                  {
                    name: String(fields.get('name')),
                    sort: Number(fields.get('sort')),
                    color: String(fields.get('color') || '#e4ebd9'),
                  },
                  category === 'new' ? undefined : category.id,
                );
                setCategory(undefined);
              });
            }}
          >
            <label>
              {t('Name')}
              <input
                name="name"
                required
                maxLength={80}
                defaultValue={category === 'new' ? '' : category.name}
              />
            </label>
            <label>
              {t('Sort order')}
              <input
                name="sort"
                type="number"
                defaultValue={category === 'new' ? 0 : category.sort}
              />
            </label>
            <fieldset className="pastel-palette">
              <legend>{t('Category colour')}</legend>
              {pastelPalette.map((color) => (
                <label key={color} style={{ background: color }}>
                  <input
                    type="radio"
                    name="color"
                    value={color}
                    defaultChecked={color === (category === 'new' ? '#e4ebd9' : category.color)}
                  />
                  <span>{color}</span>
                </label>
              ))}
            </fieldset>
            <button className="primary" disabled={busy}>
              {t('Save')}
            </button>
          </form>
        </Modal>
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
function AvailabilityToggle({
  product,
  busy,
  save,
}: {
  product: Product;
  busy: boolean;
  save: (available: boolean) => Promise<boolean>;
}) {
  const { t } = useLocale();
  const [available, setAvailable] = useState(product.available);
  useEffect(() => setAvailable(product.available), [product.available]);
  return (
    <label className="switch-label">
      <input
        type="checkbox"
        checked={available}
        disabled={busy}
        onChange={(event) => {
          const next = event.target.checked;
          setAvailable(next);
          void save(next).then((ok) => {
            if (!ok) setAvailable(product.available);
          });
        }}
      />
      {t(available ? 'Available' : 'Not available')}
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
function HistoryOrders({ settings }: { settings: Settings }) {
  const { t } = useLocale();
  const first = useResource(() => api.history());
  const [extra, setExtra] = useState<Order[]>([]),
    [cursor, setCursor] = useState<number | null>(null),
    [loading, setLoading] = useState(false),
    [error, setError] = useState('');
  const lock = useRef(false),
    sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (first.data) {
      setExtra([]);
      setCursor(first.data.nextCursor);
    }
  }, [first.data]);
  async function more() {
    if (lock.current || cursor === null) return;
    lock.current = true;
    setLoading(true);
    setError('');
    try {
      const page = await api.history(cursor);
      setExtra((rows) => [...new Map([...rows, ...page.items].map((o) => [o.id, o])).values()]);
      setCursor(page.nextCursor);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      lock.current = false;
      setLoading(false);
    }
  }
  useEffect(() => {
    if (!sentinel.current || cursor === null || loading || error) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) void more();
      },
      { rootMargin: '250px' },
    );
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [cursor, loading, error]);
  const rows = [
    ...new Map([...(first.data?.items ?? []), ...extra].map((o) => [o.id, o])).values(),
  ];
  return (
    <div className="panel history-panel">
      <div className="panel-heading">
        <span>
          {rows.length} {t('Orders')}
        </span>
        <button className="secondary" onClick={() => void first.reload()}>
          {t('Refresh')}
        </button>
      </div>
      <ErrorBox message={first.error || error} />
      <OrderTable orders={rows} settings={settings} />
      <div ref={sentinel} className="history-loader">
        {loading || !first.data ? (
          <span role="status">{t('Loading…')}</span>
        ) : cursor !== null ? (
          <button className="secondary" onClick={() => void more()}>
            {t('Load more orders')}
          </button>
        ) : (
          <span className="hint">{t('All orders loaded.')}</span>
        )}
      </div>
    </div>
  );
}

function OrderTable({ orders, settings }: { orders: Order[]; settings: Settings }) {
  const { t, locale } = useLocale();
  return orders.length ? (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>{t('Order')}</th>
            <th>{t('Status')}</th>
            <th>{t('Source')}</th>
            <th>{t('Created at')}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => (
            <tr key={order.id}>
              <td>
                <strong>#{String(order.number).padStart(3, '0')}</strong>
                <small>{order.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}</small>
              </td>
              <td>
                <Status status={order.status} />
              </td>
              <td>{t(order.source === 'guest' ? 'Guest' : 'POS')}</td>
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
function ProductEditor({
  product,
  categories,
  currency,
  onClose,
  save,
}: {
  product?: Product;
  categories: Category[];
  currency: string;
  onClose: () => void;
  save: (p: ProductInput, id?: string) => Promise<void>;
}) {
  const { t } = useLocale();
  const [value, setValue] = useState<ProductInput>(
      product
        ? inputOf(product)
        : {
            name: '',
            description: '',
            categoryId: categories[0]?.id ?? '',
            price: 0,
            available: true,
            archived: false,
            image: '',
            color: '#d9b995',
            sort: 0,
            groups: [],
          },
    ),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const field = <K extends keyof ProductInput>(key: K, v: ProductInput[K]) =>
    setValue((p) => ({ ...p, [key]: v }));
  function groupField(index: number, key: string, v: unknown) {
    field(
      'groups',
      value.groups.map((g, i) => (i === index ? { ...g, [key]: v } : g)),
    );
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await save(value, product?.id);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function upload(file: File) {
    setBusy(true);
    try {
      const body = new FormData();
      body.append('image', file);
      const response = await fetch('/api/v1/admin/media', {
        method: 'POST',
        headers: { 'x-duckling-request': '1' },
        body,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      field('image', data.image);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={t(product ? 'Edit product' : 'New product')} onClose={onClose}>
      <form onSubmit={submit}>
        <ErrorBox message={error} />
        <div className="form-grid">
          <label>
            {t('Name')}
            <input
              required
              maxLength={120}
              value={value.name}
              onChange={(e) => field('name', e.target.value)}
            />
          </label>
          <label>
            {t('Category')}
            <select value={value.categoryId} onChange={(e) => field('categoryId', e.target.value)}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t('Price')} ({currency})
            <input
              type="number"
              min="0"
              max={100000 / currencyScale(currency)}
              step={1 / currencyScale(currency)}
              value={value.price / currencyScale(currency)}
              onChange={(e) =>
                field('price', Math.round(Number(e.target.value) * currencyScale(currency)))
              }
            />
          </label>
          <label>
            {t('Sort order')}
            <input
              type="number"
              value={value.sort}
              onChange={(e) => field('sort', Number(e.target.value))}
            />
          </label>
          <label>
            {t('Preparation time (seconds, optional)')}
            <input
              type="number"
              min="0"
              max="86400"
              step="1"
              value={value.preparationSeconds || ''}
              placeholder={t('No estimate')}
              onChange={(e) => field('preparationSeconds', Number(e.target.value))}
            />
          </label>
        </div>
        <label>
          {t('Description')}
          <textarea
            rows={2}
            maxLength={1000}
            value={value.description}
            onChange={(e) => field('description', e.target.value)}
          />
        </label>
        <div className="form-grid">
          <label>
            {t('Colour')}
            <input
              type="color"
              value={value.color}
              onChange={(e) => field('color', e.target.value)}
            />
          </label>
          <label>
            {t('Upload image')}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void upload(file);
              }}
            />
          </label>
        </div>
        {value.image && (
          <div className="image-preview">
            <img src={value.image} alt="" />
            <button className="text-button" type="button" onClick={() => field('image', '')}>
              {t('Remove')}
            </button>
          </div>
        )}
        <div className="checkbox-row">
          {(['available', 'archived'] as const).map((key) => (
            <label key={key}>
              <input
                type="checkbox"
                checked={value[key]}
                onChange={(e) => field(key, e.target.checked)}
              />
              {t(key === 'available' ? 'Available' : 'Archived')}
            </label>
          ))}
        </div>
        <div className="panel-heading">
          <h3>{t('Options')}</h3>
          <button
            type="button"
            className="text-button"
            onClick={() =>
              field('groups', [
                ...value.groups,
                { id: crypto.randomUUID(), name: '', min: 0, max: 1, options: [] },
              ])
            }
          >
            <Plus size={15} />
            {t('Add group')}
          </button>
        </div>
        {value.groups.map((group, index) => (
          <fieldset className="group-editor" key={group.id}>
            <div className="group-heading">
              <label>
                {t('Option group')}
                <input
                  required
                  maxLength={80}
                  value={group.name}
                  onChange={(e) => groupField(index, 'name', e.target.value)}
                />
              </label>
              <label>
                {t('Minimum')}
                <input
                  type="number"
                  min="0"
                  max={group.max}
                  value={group.min}
                  onChange={(e) => groupField(index, 'min', Number(e.target.value))}
                />
              </label>
              <label>
                {t('Maximum')}
                <input
                  type="number"
                  min="1"
                  max="20"
                  value={group.max}
                  onChange={(e) => groupField(index, 'max', Number(e.target.value))}
                />
              </label>
              <button
                className="icon-button danger"
                type="button"
                aria-label={t('Remove')}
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
            {group.options.map((option, i) => (
              <div className="option-editor" key={option.id}>
                <label className="option-default">
                  <input
                    type="checkbox"
                    checked={option.defaultActive ?? false}
                    onChange={(e) =>
                      groupField(
                        index,
                        'options',
                        group.options.map((o, j) =>
                          j === i ? { ...o, defaultActive: e.target.checked } : o,
                        ),
                      )
                    }
                  />
                  {t('Default active')}
                </label>
                <input
                  aria-label={t('Name')}
                  required
                  maxLength={80}
                  value={option.name}
                  onChange={(e) =>
                    groupField(
                      index,
                      'options',
                      group.options.map((o, j) => (j === i ? { ...o, name: e.target.value } : o)),
                    )
                  }
                />
                <input
                  aria-label={t('Extra price')}
                  type="number"
                  min="0"
                  step={1 / currencyScale(currency)}
                  value={option.price / currencyScale(currency)}
                  onChange={(e) =>
                    groupField(
                      index,
                      'options',
                      group.options.map((o, j) =>
                        j === i
                          ? {
                              ...o,
                              price: Math.round(Number(e.target.value) * currencyScale(currency)),
                            }
                          : o,
                      ),
                    )
                  }
                />
                <button
                  type="button"
                  className="icon-button"
                  aria-label={t('Remove')}
                  onClick={() =>
                    groupField(
                      index,
                      'options',
                      group.options.filter((_, j) => j !== i),
                    )
                  }
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
            <button
              type="button"
              className="text-button"
              onClick={() =>
                groupField(index, 'options', [
                  ...group.options,
                  { id: crypto.randomUUID(), name: '', price: 0 },
                ])
              }
            >
              <Plus size={15} />
              {t('Add option')}
            </button>
          </fieldset>
        ))}
        <button className="primary full" disabled={busy}>
          {t(busy ? 'Loading…' : 'Save')}
        </button>
      </form>
    </Modal>
  );
}
