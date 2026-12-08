import { useCallback, useEffect, useRef, useState } from 'react';
import {
  permitsServiceMode,
  permitsOptionServiceMode,
  type ServiceMode,
  type Checkout,
  type Product,
  type Catalog,
  type ProductQuantityViolation,
  quantityLimitViolations,
} from '@duckling/contracts';
export { api } from './api';
import { api } from './api';
import { connection, ConnectionMonitor } from './connection-state';
export const currencyScale = (currency: string) =>
  10 **
  (new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
    .maximumFractionDigits ?? 2);
export const money = (amount: number, currency = 'EUR', locale = 'de') =>
  new Intl.NumberFormat(locale, { style: 'currency', currency }).format(
    amount / currencyScale(currency),
  );
export const productPrice = (amount: number, currency = 'EUR', locale = 'de') =>
  amount === 0 ? (locale.startsWith('de') ? 'gratis' : 'free') : money(amount, currency, locale);
export const pickupLabel = (order: { number: number; pickupCode?: string }) =>
  order.pickupCode ?? `#${String(order.number).padStart(3, '0')}`;
export const statusKeys: Record<string, string> = {
  pending: 'Waiting for acceptance',
  accepted: 'In the queue',
  preparing: 'In preparation',
  ready: 'Ready for pickup',
  completed: 'Collected',
  rejected: 'Declined',
  cancelled: 'Cancelled',
};
export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong.';
export function useLive(reload: (resource?: string) => void, tracking?: string, enabled = true) {
  const callback = useRef(reload);
  callback.current = reload;
  const [live, setLive] = useState(false);
  useEffect(() => {
    if (!enabled) {
      setLive(false);
      return;
    }
    let disposed = false,
      socket: WebSocket | undefined,
      timer: ReturnType<typeof setTimeout>;
    let opened = false;
    const connect = () => {
      if (disposed || connection.exhausted) return;
      socket = new WebSocket(
        `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/api/v1/events${tracking ? `?tracking=${encodeURIComponent(tracking)}` : ''}`,
      );
      socket.onopen = () => {
        if (disposed || connection.exhausted) return;
        setLive(true);
      };
      socket.onmessage = (event) => {
        if (disposed || connection.exhausted) return;
        try {
          const eventData = JSON.parse(event.data);
          if (eventData.type === 'changed') callback.current(eventData.resource);
          if (eventData.type === 'connected') {
            if (opened || tracking || api.revision !== eventData.revision) callback.current();
            opened = true;
          }
        } catch {
          callback.current();
        }
      };
      socket.onclose = () => {
        if (disposed || connection.exhausted) return;
        setLive(false);
        timer = setTimeout(connect, ConnectionMonitor.retryInterval);
      };
      socket.onerror = () => socket?.close();
    };
    connect();
    const refresh = () => {
      if (!connection.exhausted) callback.current();
    };
    const poll = setInterval(refresh, 30000);
    const focus = refresh;
    const unsubscribe = connection.subscribe(() => {
      if (!connection.exhausted) return;
      clearTimeout(timer);
      clearInterval(poll);
      socket?.close();
      setLive(false);
    });
    window.addEventListener('focus', focus);
    return () => {
      disposed = true;
      unsubscribe();
      clearTimeout(timer);
      clearInterval(poll);
      socket?.close();
      window.removeEventListener('focus', focus);
    };
  }, [tracking, enabled]);
  return live;
}
export function useResource<T>(loader: () => Promise<T>) {
  const [data, setData] = useState<T>(),
    [error, setError] = useState('');
  const ref = useRef(loader);
  ref.current = loader;
  const inFlight = useRef(false),
    dirty = useRef(false);
  const reload = useCallback(async () => {
    if (connection.exhausted) return;
    if (inFlight.current) {
      dirty.current = true;
      return;
    }
    inFlight.current = true;
    try {
      setData(await ref.current());
      setError('');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      inFlight.current = false;
      if (dirty.current) {
        dirty.current = false;
        void reload();
      }
    }
  }, []);
  useEffect(() => {
    if (!inFlight.current) void reload();
    window.addEventListener('duckling-reconnected', reload);
    return () => window.removeEventListener('duckling-reconnected', reload);
  }, [reload]);
  return { data, error, reload, setData };
}
export interface CartLine {
  id: string;
  product: Product;
  quantity: number;
  optionIds: string[];
  note: string;
}
export interface Draft {
  promos?: import('@duckling/contracts').PromoSnapshot[];
  promoCodes?: string[];
  promo?: import('@duckling/contracts').PromoSnapshot;
  promoCode?: string;
  serviceMode?: 'dine-in' | 'takeaway';
  lines: CartLine[];
  note: string;
  key: string;
  submission?: Checkout;
}
export function cartQuantityViolations(
  lines: CartLine[],
  catalog: Catalog,
  mode?: ServiceMode,
  existing: readonly { productId: string; quantity: number }[] = [],
) {
  return quantityLimitViolations(
    catalog.products.filter((p) => lines.some((line) => line.product.id === p.id)),
    [
      ...existing,
      ...lines.map((line) => ({ productId: line.product.id, quantity: line.quantity })),
    ],
    catalog.settings.orderMethodsEnabled,
    mode,
  );
}
export const quantityLimitMessage = (violations: ProductQuantityViolation[], locale: string) =>
  violations
    .map((v) =>
      locale.startsWith('de')
        ? `${v.name}: maximal ${v.limit} pro Bestellung, über alle Varianten zusammen (${v.quantity} ausgewählt).`
        : `${v.name}: maximum ${v.limit} per order across all configurations (${v.quantity} selected).`,
    )
    .join(' ');
export function mergeCartLines(lines: CartLine[]): CartLine[] {
  const grouped = new Map<string, CartLine>();
  for (const line of lines) {
    const optionIds = [...new Set(line.optionIds)].sort(),
      note = line.note.trim();
    const key = JSON.stringify([line.product.id, optionIds, note]);
    const previous = grouped.get(key);
    grouped.set(
      key,
      previous
        ? { ...previous, quantity: previous.quantity + line.quantity }
        : { ...line, optionIds, note },
    );
  }
  return [...grouped.values()];
}
export const newDraft = (): Draft => ({ lines: [], note: '', key: crypto.randomUUID() });
export function readDraft(): Draft {
  try {
    const value = JSON.parse(localStorage.getItem('duckling.cart') ?? 'null');
    if (value && Array.isArray(value.lines) && typeof value.key === 'string')
      return { ...value, lines: mergeCartLines(value.lines) };
  } catch {}
  return newDraft();
}
export const checkoutInput = (draft: Draft): Checkout => ({
  channel: 'guest',
  ...(draft.promoCodes !== undefined ? { promoCodes: draft.promoCodes } : {}),
  ...(draft.promoCode ? { promoCode: draft.promoCode } : {}),
  ...(draft.serviceMode ? { serviceMode: draft.serviceMode } : {}),
  items: draft.lines.map((l) => ({
    productId: l.product.id,
    version: l.product.version,
    quantity: l.quantity,
    optionIds: l.optionIds,
    note: l.note,
  })),
  note: draft.note,
});
export const lineTotal = (line: CartLine) =>
  line.quantity *
  Math.max(
    0,
    line.product.price +
      line.product.groups
        .flatMap((g) => g.options)
        .filter((o) => line.optionIds.includes(o.id))
        .reduce((n, o) => n + o.price, 0),
  );
export function validOptions(product: Product, ids: string[], mode?: ServiceMode) {
  return (
    permitsServiceMode(product, mode) &&
    ids.every((id) =>
      product.groups.some((group) =>
        group.options.some(
          (option) =>
            option.id === id &&
            option.available !== false &&
            permitsOptionServiceMode(product, option, mode),
        ),
      ),
    ) &&
    product.groups.every((g) => {
      const n = g.options.filter((o) => ids.includes(o.id)).length;
      return n >= g.min && n <= g.max;
    })
  );
}
