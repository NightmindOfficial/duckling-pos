import type { Dashboard, Settings } from '@duckling/contracts';
import {
  Coffee,
  CheckCircle2,
  Clock3,
  Timer,
  TrendingUp,
  Receipt,
  AlertCircle,
} from 'lucide-react';
import { money } from './lib';
import { useLocale } from './i18n';

export function DashboardOverview({ value, settings }: { value: Dashboard; settings: Settings }) {
  const { t, locale } = useLocale();
  const duration = value.today.averagePreparationSeconds;
  const cards = [
    { label: 'Orders today', value: String(value.today.orders), Icon: Receipt },
    { label: 'Collected today', value: String(value.today.completed), Icon: CheckCircle2 },
    {
      label: 'Active orders',
      value: String(value.active.pending + value.active.preparing + value.active.ready),
      Icon: Coffee,
    },
    {
      label: 'Overdue',
      value: String(value.active.overdue),
      Icon: AlertCircle,
      alert: value.active.overdue > 0,
    },
    {
      label: 'Average preparation',
      value:
        duration === null
          ? '—'
          : `${Math.floor(duration / 60)}:${String(duration % 60).padStart(2, '0')} min`,
      Icon: Timer,
    },
    ...(settings.pricesEnabled
      ? [
          {
            label: 'Order value today',
            value: money(value.today.orderValue, settings.currency, locale),
            Icon: TrendingUp,
          },
        ]
      : []),
  ];
  const max = Math.max(1, ...value.trend.map((day) => day.orders));
  return (
    <div className="dashboard-overview">
      <div className="dashboard-metrics">
        {cards.map(({ label, value, Icon, alert }) => (
          <article className={`metric-card ${alert ? 'metric-alert' : ''}`} key={label}>
            <div>
              <span>{t(label)}</span>
              <Icon size={20} />
            </div>
            <strong>{value}</strong>
          </article>
        ))}
      </div>
      <div className="workflow-summary">
        {[
          ['Waiting for acceptance', value.active.pending],
          ['In preparation', value.active.preparing],
          ['Ready for pickup', value.active.ready],
          ['Cancelled / declined today', value.today.cancelled + value.today.rejected],
        ].map(([label, count]) => (
          <div key={label}>
            <span>{t(String(label))}</span>
            <strong>{count}</strong>
          </div>
        ))}
      </div>
      <div className="dashboard-detail-grid">
        <section className="panel dashboard-trend">
          <header>
            <h2>{t('Last seven days')}</h2>
            <Clock3 size={20} />
          </header>
          <div
            className="order-trend"
            role="img"
            aria-label={value.trend.map((day) => `${day.date}: ${day.orders}`).join(', ')}
          >
            {value.trend.map((day) => (
              <div key={day.date} title={`${day.date}: ${day.orders}`}>
                <strong>{day.orders}</strong>
                <div className="trend-track">
                  <i style={{ height: `${Math.max(3, (day.orders / max) * 100)}%` }} />
                </div>
                <span>
                  {new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(
                    new Date(`${day.date}T12:00:00Z`),
                  )}
                </span>
              </div>
            ))}
          </div>
        </section>
        <section className="panel popular-products">
          <header>
            <h2>{t('Popular today')}</h2>
            <Coffee size={20} />
          </header>
          {value.popular.length ? (
            <ol>
              {value.popular.map((item) => (
                <li key={item.name}>
                  <span>{item.name}</span>
                  <strong>{item.quantity}×</strong>
                </li>
              ))}
            </ol>
          ) : (
            <p className="muted">{t('Your most ordered products will appear here.')}</p>
          )}
          <div className="order-sources">
            <h3>{t('Order sources today')}</h3>
            <div className="source-bar">
              <span
                style={{
                  width: `${value.today.orders ? (value.today.guests / value.today.orders) * 100 : 0}%`,
                }}
              />
            </div>
            <p>
              <span>
                {t('Guests')} <strong>{value.today.guests}</strong>
              </span>
              <span>
                POS <strong>{value.today.pos}</strong>
              </span>
            </p>
          </div>
        </section>
      </div>
      <p className="dashboard-note">
        {t(
          'Preparation time is measured from preparation start to ready for pickup. Cancelled and declined orders are excluded from popular products and order value.',
        )}
        {settings.pricesEnabled &&
          ` ${t('Order value uses the current currency and does not represent collected payments.')}`}
      </p>
    </div>
  );
}
