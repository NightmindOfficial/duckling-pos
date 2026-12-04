import { DiscountLines } from './discount-lines';
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { Order, Settings } from '@duckling/contracts';
import { useLocale } from './i18n';
import { money, productPrice, pickupLabel } from './lib';
import { Status } from './components';

export function ReceiptContent({
  order,
  settings,
  token,
}: {
  order: Order;
  settings: Settings;
  token?: string;
}) {
  const { t, locale } = useLocale(),
    r = settings.receipt;
  const logo =
    r.logo === 'none'
      ? ''
      : r.logo === 'small'
        ? settings.smallLogo || settings.logo
        : settings.logo || settings.smallLogo;
  const width = r.paperWidth === 'a4' ? '180mm' : `${Number(r.paperWidth) - 8}mm`;
  return (
    <article
      className={`receipt receipt-custom ${r.compact ? 'compact' : ''}`}
      style={
        {
          '--receipt-width': width,
          '--receipt-font': `${r.fontSize}px`,
          '--receipt-divider': r.divider,
          '--receipt-align': r.alignment,
        } as CSSProperties
      }
    >
      <header className="receipt-branding">
        {order.serviceMode && (
          <p className="receipt-method">
            {t(order.serviceMode === 'dine-in' ? 'For here' : 'To take away')}
          </p>
        )}
        {logo && (
          <img src={logo} alt={settings.name} style={{ width: r.logoWidth, maxWidth: '100%' }} />
        )}
        {r.showName && <h2>{settings.name}</h2>}
        {r.showSubtitle && settings.subtitle && <p>{settings.subtitle}</p>}
        {r.showAddress && settings.address && <p className="preserve-lines">{settings.address}</p>}
        {r.showContact && settings.contact && <p className="preserve-lines">{settings.contact}</p>}
        {r.header && <p className="preserve-lines">{r.header}</p>}
        <p>{r.title || t('Order confirmation')}</p>
        {r.showPickupCode && (
          <ReceiptPickupCode code={pickupLabel(order)} maximum={r.fontSize * 2.8} />
        )}
        {r.showOrderNumber && (
          <p className="order-reference">
            {t('Order number')}: {order.orderNumber ?? order.id}
          </p>
        )}
        {r.showDate && (
          <p>
            {new Intl.DateTimeFormat(locale, {
              dateStyle: 'medium',
              timeStyle: 'short',
              timeZone: settings.timezone,
            }).format(new Date(order.createdAt))}
          </p>
        )}
        {r.showSource && <p>{t(order.source === 'guest' ? 'Guest' : 'POS')}</p>}
        {r.showStatus && (
          <span
            className={
              ['completed', 'cancelled', 'rejected'].includes(order.status)
                ? 'receipt-terminal-status'
                : 'receipt-live-status'
            }
          >
            <Status status={order.status} />
          </span>
        )}
      </header>
      <div className="receipt-items">
        {order.items.map((item, i) => (
          <div className="review-line" key={i}>
            <span>
              {item.quantity} × {item.name}
              <small>
                {r.showOptions && item.options.map((o) => o.name).join(' · ')}
                {r.showItemNotes && item.note && (
                  <span className="preserve-lines">{item.note}</span>
                )}
              </small>
            </span>
            {r.showPrices && order.pricesEnabled && (
              <strong>
                {productPrice(item.quantity * item.unitPrice, order.currency, locale)}
              </strong>
            )}
          </div>
        ))}
      </div>
      {r.showOrderNote && order.note && <p className="preserve-lines">{order.note}</p>}
      {r.showPrices && order.pricesEnabled && <DiscountLines order={order} />}
      {order.statusReason && <p className="status-reason">{order.statusReason}</p>}
      {r.showPrices && order.pricesEnabled && (
        <div className="basket-total">
          <strong>{t('Total')}</strong>
          <strong>{money(order.total, order.currency, locale)}</strong>
        </div>
      )}
      <footer className="receipt-branding">
        {r.footer && <p className="preserve-lines">{r.footer}</p>}
        {r.showTrackingLink && token && (
          <p className="receipt-tracking">
            {location.origin}/track#{token}
          </p>
        )}
        <p className="hint">{t('Order confirmation, no payment receipt.')}</p>
      </footer>
    </article>
  );
}
function ReceiptPickupCode({ code, maximum }: { code: string; maximum: number }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [size, setSize] = useState(maximum);
  useLayoutEffect(() => {
    const fit = () => {
      const node = heading.current;
      if (!node) return;
      const context = document.createElement('canvas').getContext('2d');
      if (!context) return;
      const style = getComputedStyle(node);
      context.font = `${style.fontWeight} ${maximum}px ${style.fontFamily}`;
      const width = context.measureText(code).width;
      setSize(
        Math.min(
          maximum,
          Math.floor((node.clientWidth / Math.max(1, width)) * maximum * 100) / 100,
        ),
      );
    };
    fit();
    const observer = new ResizeObserver(fit);
    if (heading.current) observer.observe(heading.current);
    window.addEventListener('beforeprint', fit);
    void document.fonts.ready.then(fit);
    return () => {
      observer.disconnect();
      window.removeEventListener('beforeprint', fit);
    };
  }, [code, maximum]);
  return (
    <h1 ref={heading} className="receipt-pickup-code" style={{ fontSize: size }}>
      {code}
    </h1>
  );
}
export function sampleOrder(settings: Settings): Order {
  const pickupCode =
    settings.pickup.mode === 'phrases'
      ? 'Berlin'
      : `${settings.pickup.defaultPrefix}${'42'.padStart(settings.pickup.digits, '0').slice(-settings.pickup.digits)}`;
  return {
    id: 'preview',
    number: 42,
    pickupCode,
    orderNumber: `20261130123000-${pickupCode}`,
    status: 'accepted',
    version: 1,
    source: 'guest',
    items: [
      {
        productId: 'sample',
        name: 'Cappuccino',
        quantity: 2,
        unitPrice: 350,
        options: [
          { id: 'oat', name: settings.locale === 'de' ? 'Hafermilch' : 'Oat milk', price: 0 },
        ],
        note: settings.locale === 'de' ? 'Extra heiß' : 'Extra hot',
      },
    ],
    note: settings.locale === 'de' ? 'Zum Mitnehmen, bitte.' : 'To go, please.',
    total: 700,
    pricesEnabled: settings.pricesEnabled,
    currency: settings.currency,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    history: [],
  };
}
