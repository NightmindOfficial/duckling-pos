import { useCallback, useEffect, useRef, useState } from 'react';
import { type Checkout, type Product } from '@duckling/contracts';
export { api } from './api';
import { api } from './api';
export const currencyScale = (currency: string) =>
  10 **
  (new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
    .maximumFractionDigits ?? 2);
export const money = (amount: number, currency = 'EUR', locale = 'de') =>
  new Intl.NumberFormat(locale, { style: 'currency', currency }).format(
    amount / currencyScale(currency),
  );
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
      timer: ReturnType<typeof setTimeout>,
      delay = 1000;
    let opened = false;
    const connect = () => {
      if (disposed) return;
      socket = new WebSocket(
        `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/api/v1/events${tracking ? `?tracking=${encodeURIComponent(tracking)}` : ''}`,
      );
      socket.onopen = () => {
        if (disposed) return;
        delay = 1000;
        setLive(true);
      };
      socket.onmessage = (event) => {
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
        if (disposed) return;
        setLive(false);
        timer = setTimeout(connect, delay);
        delay = Math.min(delay * 2, 15000);
      };
      socket.onerror = () => socket?.close();
    };
    connect();
    const poll = setInterval(() => callback.current(), 30000);
    const focus = () => callback.current();
    window.addEventListener('focus', focus);
    return () => {
      disposed = true;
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
  lines: CartLine[];
  note: string;
  key: string;
  submission?: Checkout;
}
export const newDraft = (): Draft => ({ lines: [], note: '', key: crypto.randomUUID() });
export function readDraft(): Draft {
  try {
    const value = JSON.parse(localStorage.getItem('duckling.cart') ?? 'null');
    if (value && Array.isArray(value.lines) && typeof value.key === 'string') return value;
  } catch {}
  return newDraft();
}
export const checkoutInput = (draft: Draft): Checkout => ({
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
  (line.product.price +
    line.product.groups
      .flatMap((g) => g.options)
      .filter((o) => line.optionIds.includes(o.id))
      .reduce((n, o) => n + o.price, 0));
export function validOptions(product: Product, ids: string[]) {
  return product.groups.every((g) => {
    const n = g.options.filter((o) => ids.includes(o.id)).length;
    return n >= g.min && n <= g.max;
  });
}
