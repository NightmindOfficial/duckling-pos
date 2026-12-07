import type {
  Catalog,
  Checkout,
  DisplayOrder,
  Order,
  OrderStatus,
  Session,
  Settings,
  ProductInput,
  Product,
  Category,
  Bootstrap,
} from './index.js';
import type { HistoryQuery, HistoryPage } from './history.js';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: Record<string, unknown>,
  ) {
    super(message);
  }
}
export class DucklingClient {
  private reads = new Map<string, Promise<unknown>>();
  private redemptions = new Map<string, Promise<Session>>();
  private publicEntry?: Promise<{ ok: boolean }>;
  private generation = 0;
  revision?: number;
  private startup?: Promise<Bootstrap>;
  constructor(
    private base = '',
    private fetcher: typeof fetch = globalThis.fetch.bind(globalThis),
  ) {}
  request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const method = (options.method ?? 'GET').toUpperCase();
    if (method !== 'GET') {
      this.generation++;
      return this.perform<T>(path, options);
    }
    if (options.signal || options.body) return this.perform<T>(path, options);
    const headers: [string, string][] = [];
    new Headers(options.headers).forEach((value, key) => headers.push([key, value]));
    const key = JSON.stringify([this.generation, path, headers.sort()]);
    const existing = this.reads.get(key);
    if (existing) return existing as Promise<T>;
    const pending = this.perform<T>(path, options).finally(() => {
      if (this.reads.get(key) === pending) this.reads.delete(key);
    });
    this.reads.set(key, pending);
    return pending;
  }
  private async perform<T>(path: string, options: RequestInit): Promise<T> {
    const response = await this.fetcher(`${this.base}/api/v1${path}`, {
      ...options,
      signal: options.signal ?? AbortSignal.timeout(15000),
      credentials: 'same-origin',
      headers: {
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        'x-duckling-request': '1',
        ...options.headers,
      },
    });
    const value = await response.json();
    if (!response.ok)
      throw new ApiError(
        response.status,
        value.code ?? 'REQUEST_FAILED',
        value.error ?? 'Request failed',
        value.details,
      );
    return value as T;
  }
  session = () => this.request<Session>('/session');
  enterPublic = () => {
    if (this.publicEntry) return this.publicEntry;
    const pending = this.request<{ ok: boolean }>('/session/public', { method: 'POST' }).finally(
      () => {
        if (this.publicEntry === pending) this.publicEntry = undefined;
      },
    );
    this.publicEntry = pending;
    return pending;
  };
  bootstrap = (guestView = false) => {
    const pending = this.request<Bootstrap>(
      guestView ? '/bootstrap?guest=true' : '/bootstrap',
    ).then((snapshot) => {
      this.revision = snapshot.revision;
      return snapshot;
    });
    this.startup = pending;
    void pending
      .finally(() => {
        if (this.startup === pending) this.startup = undefined;
      })
      .catch(() => {});
    return pending;
  };
  info = () =>
    this.startup
      ? this.startup.then((snapshot) => snapshot.info)
      : this.request<Bootstrap['info']>('/info');
  catalog = () => this.request<Catalog>('/catalog');
  editCatalog = (token: string) =>
    this.request<Catalog>('/tracking/catalog', { headers: { 'x-order-token': token } });
  history = (before?: number, limit = 30) =>
    this.request<{ items: Order[]; nextCursor: number | null }>(
      `/admin/order-history?limit=${limit}${before ? `&before=${before}` : ''}`,
    );
  historyPage = (query: HistoryQuery, signal?: AbortSignal) => {
    const params = new URLSearchParams(
      Object.entries(query)
        .filter(([, value]) => value !== undefined && value !== '')
        .map(([key, value]) => [key, String(value)]),
    );
    return this.request<HistoryPage>(`/admin/order-history?${params}`, { signal });
  };
  login = (username: string, password: string) =>
    this.request<Session>('/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
  loginPin = (pin: string) =>
    this.request<Session>('/login/pin', { method: 'POST', body: JSON.stringify({ pin }) });
  logout = () => this.request<{ ok: boolean }>('/logout', { method: 'POST' });
  redeem = (code: string) => {
    const existing = this.redemptions.get(code);
    if (existing) return existing;
    const pending = this.request<Session>('/invitations/redeem', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }).finally(() => {
      if (this.redemptions.get(code) === pending) this.redemptions.delete(code);
    });
    this.redemptions.set(code, pending);
    return pending;
  };
  orders = (history = false) => this.request<Order[]>(`/orders${history ? '?history=true' : ''}`);
  order = (id: string) => this.request<Order>(`/orders/${encodeURIComponent(id)}`);
  checkout = (body: Checkout, key: string) =>
    this.request<{ order: Order; trackingToken: string }>('/orders', {
      method: 'POST',
      headers: { 'Idempotency-Key': key },
      body: JSON.stringify(body),
    });
  transition = (order: Order, status: OrderStatus) =>
    this.request<Order>(`/orders/${order.id}/status`, {
      method: 'POST',
      body: JSON.stringify({ status, version: order.version }),
    });
  track = (token: string) =>
    this.request<Order>('/tracking', { headers: { 'x-order-token': token } });
  beginEdit = (token: string, version: number, lease?: string) =>
    this.request<{ order: Order; lease: string; mode: 'edit' | 'add' }>('/tracking/edit', {
      method: 'POST',
      headers: { 'x-order-token': token },
      body: JSON.stringify({ version, lease }),
    });
  saveEdit = (token: string, version: number, lease: string, input: Checkout) =>
    this.request<Order>('/tracking/edit', {
      method: 'PUT',
      headers: { 'x-order-token': token },
      body: JSON.stringify({ ...input, version, lease }),
    });
  endEdit = (token: string, lease: string) =>
    this.request<Order>('/tracking/edit', {
      method: 'DELETE',
      headers: { 'x-order-token': token },
      body: JSON.stringify({ lease }),
    });
  cancel = (token: string, version: number) =>
    this.request<Order>('/tracking/cancel', {
      method: 'POST',
      headers: { 'x-order-token': token },
      body: JSON.stringify({ version }),
    });
  display = () => this.request<DisplayOrder[]>('/display');
  settings = (settings: Settings) =>
    this.request<Settings>('/admin/settings', { method: 'PUT', body: JSON.stringify(settings) });
  saveProduct = (product: ProductInput, id?: string) =>
    this.request<Product>(`/admin/products${id ? `/${id}` : ''}`, {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(product),
    });
  saveCategory = (category: Omit<Category, 'id'>, id?: string) =>
    this.request<Category>(`/admin/categories${id ? `/${id}` : ''}`, {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(category),
    });
}
