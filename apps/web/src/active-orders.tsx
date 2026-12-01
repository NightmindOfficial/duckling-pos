import { useEffect, useState } from 'react';
import { ShoppingBag, X, ArrowUpRight } from 'lucide-react';
import { terminalStatuses } from '@duckling/contracts/status';
import type { Order } from '@duckling/contracts';
import { api, statusKeys, pickupLabel } from './lib';
import { useBranding } from './branding';
import { useLocale } from './i18n';

type SavedOrder = {
  token: string;
  number: number;
  pickupCode?: string;
  status: string;
  createdAt: string;
};
export function savedOrders(): SavedOrder[] {
  try {
    return JSON.parse(localStorage.getItem('duckling.activeOrders') || '[]');
  } catch {
    return [];
  }
}
export function rememberOrder(token: string, order: Order) {
  const orders = savedOrders().filter(
    (o) => o.token !== token && Date.now() - Date.parse(o.createdAt) < 7 * 86400000,
  );
  if (!terminalStatuses.includes(order.status))
    orders.unshift({
      token,
      number: order.number,
      pickupCode: order.pickupCode,
      status: order.status,
      createdAt: order.createdAt,
    });
  localStorage.setItem('duckling.activeOrders', JSON.stringify(orders.slice(0, 10)));
  window.dispatchEvent(new Event('duckling-active-orders'));
}
export function ActiveOrders() {
  const { t } = useLocale();
  const settings = useBranding();
  const [orders, setOrders] = useState(savedOrders),
    [open, setOpen] = useState(false);
  useEffect(() => {
    let active = true;
    const refresh = () => {
      const list = savedOrders();
      if (active) setOrders(list);
    };
    const poll = () =>
      void Promise.allSettled(
        savedOrders().map(async (item) => {
          try {
            const order = await api.track(item.token);
            if (active) rememberOrder(item.token, order);
          } catch {}
        }),
      );
    refresh();
    poll();
    const timer = setInterval(poll, 10000);
    window.addEventListener('storage', refresh);
    window.addEventListener('duckling-active-orders', refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('storage', refresh);
      window.removeEventListener('duckling-active-orders', refresh);
    };
  }, []);
  if (!orders.length) return null;
  return (
    <aside className="active-orders-widget" aria-label={t('Your active orders')}>
      {open && (
        <div className="active-orders-panel">
          <header>
            <strong>{t('Your active orders')}</strong>
            <button className="icon-button" aria-label={t('Close')} onClick={() => setOpen(false)}>
              <X size={18} />
            </button>
          </header>
          {orders.map((order) => (
            <a
              key={order.token}
              href={`/track#${order.token}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <strong>{pickupLabel(order)}</strong>
              <span className={order.status === 'ready' ? 'ready-pulse' : ''}>
                {t(
                  order.status === 'accepted' && !settings.detailedPreparation
                    ? 'In preparation'
                    : statusKeys[order.status]!,
                )}
              </span>
              <ArrowUpRight size={17} />
            </a>
          ))}
        </div>
      )}
      <button
        className="active-orders-toggle"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <ShoppingBag size={20} />
        {t('Your active orders')}
        <span>{orders.length}</span>
      </button>
    </aside>
  );
}
