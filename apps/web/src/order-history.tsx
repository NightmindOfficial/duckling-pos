import { AppLoading } from './app-brand';
import { useEffect, useRef, useState, type ReactNode, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw, Search } from 'lucide-react';
import type { HistoryPage, HistoryQuery, Order, Settings } from '@duckling/contracts';
import { api, errorMessage, statusKeys } from './lib';
import { Empty, ErrorBox } from './components';
import { useLocale } from './i18n';

const emptyFilters = { q: '', status: '', source: '', serviceMode: '', from: '', to: '' };
export function HistoryOrders({
  settings,
  table,
}: {
  settings: Settings;
  table: (orders: Order[]) => ReactNode;
}) {
  const { t } = useLocale();
  const [draft, setDraft] = useState(emptyFilters);
  const [query, setQuery] = useState({ page: 1, limit: 25, filters: emptyFilters, revision: 0 });
  const [data, setData] = useState<HistoryPage>(),
    [loading, setLoading] = useState(true),
    [error, setError] = useState('');
  const anchor = useRef<number | undefined>(undefined);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const filters = Object.fromEntries(
      Object.entries(query.filters).filter(([, value]) => value !== ''),
    ) as Partial<HistoryQuery>;
    void api
      .historyPage(
        { ...filters, page: query.page, limit: query.limit, through: anchor.current },
        controller.signal,
      )
      .then((result) => {
        if (!controller.signal.aborted) {
          anchor.current = result.through;
          setData(result);
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) setError(errorMessage(error));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [query]);
  const apply = (filters = draft) => {
    anchor.current = undefined;
    setQuery((previous) => ({ ...previous, filters, page: 1, revision: previous.revision + 1 }));
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    apply();
  };
  const field = (key: keyof typeof emptyFilters, value: string) =>
    setDraft((previous) => ({ ...previous, [key]: value }));
  const page = data?.page ?? 1,
    pages = data?.pageCount ?? 1;
  const navigate = (page: number) => setQuery((previous) => ({ ...previous, page }));
  const pageNumbers = [
    ...new Set([
      1,
      ...Array.from({ length: 5 }, (_, i) => page - 2 + i).filter((n) => n >= 1 && n <= pages),
      pages,
    ]),
  ].sort((a, b) => a - b);
  return (
    <section className="history-workspace">
      <form className="history-filters panel" onSubmit={submit}>
        <div className="history-filter-grid">
          <label className="history-search">
            {t('Search orders')}
            <input
              type="search"
              value={draft.q}
              maxLength={200}
              placeholder={t('Pickup code, order number or product')}
              onChange={(event) => field('q', event.target.value)}
            />
          </label>
          <label>
            {t('Status')}
            <select value={draft.status} onChange={(event) => field('status', event.target.value)}>
              <option value="">{t('All statuses')}</option>
              {Object.entries(statusKeys).map(([key, label]) => (
                <option key={key} value={key}>
                  {t(key === 'accepted' && !settings.detailedPreparation ? 'Accepted' : label)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t('Source')}
            <select value={draft.source} onChange={(event) => field('source', event.target.value)}>
              <option value="">{t('All sources')}</option>
              <option value="guest">{t('Guest')}</option>
              <option value="pos">POS</option>
            </select>
          </label>
          <label>
            {t('Order method')}
            <select
              value={draft.serviceMode}
              onChange={(event) => field('serviceMode', event.target.value)}
            >
              <option value="">{t('All order methods')}</option>
              <option value="dine-in">{t('For here')}</option>
              <option value="takeaway">{t('To take away')}</option>
            </select>
          </label>
          <label>
            {t('From date')}
            <input
              type="date"
              value={draft.from}
              max={draft.to || undefined}
              onChange={(event) => field('from', event.target.value)}
            />
          </label>
          <label>
            {t('Until date')}
            <input
              type="date"
              value={draft.to}
              min={draft.from || undefined}
              onChange={(event) => field('to', event.target.value)}
            />
          </label>
        </div>
        <div className="history-filter-actions">
          <p className="hint">
            {t('Dates use the business timezone.')} {settings.timezone}
          </p>
          <button
            className="text-button"
            type="button"
            onClick={() => {
              setDraft(emptyFilters);
              apply(emptyFilters);
            }}
          >
            {t('Clear filters')}
          </button>
          <button className="primary" disabled={loading}>
            <Search size={16} />
            {t('Apply filters')}
          </button>
        </div>
      </form>
      <div className="panel history-panel">
        <div className="panel-heading">
          <strong aria-live="polite">
            {data
              ? t('Showing {from}–{to} of {total} orders')
                  .replace('{from}', String(data.total ? (page - 1) * data.limit + 1 : 0))
                  .replace('{to}', String(Math.min(page * data.limit, data.total)))
                  .replace('{total}', String(data.total))
              : t('Loading…')}
          </strong>
          <button className="secondary" disabled={loading} onClick={() => apply(query.filters)}>
            <RefreshCw size={16} />
            {t('Refresh')}
          </button>
        </div>
        <ErrorBox message={error} />
        <div aria-busy={loading} className={loading ? 'history-table-loading' : ''}>
          {data ? (
            data.total === 0 && Object.values(query.filters).some(Boolean) ? (
              <Empty
                title={t('No matching orders')}
                description={t('Try adjusting or clearing the filters.')}
              />
            ) : (
              table(data.items)
            )
          ) : (
            <AppLoading />
          )}
        </div>
        <div className="history-pagination">
          <label>
            {t('Entries per page')}
            <select
              value={query.limit}
              disabled={loading}
              onChange={(event) => {
                anchor.current = undefined;
                setQuery((previous) => ({
                  ...previous,
                  limit: Number(event.target.value),
                  page: 1,
                }));
              }}
            >
              {[10, 25, 50, 100].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <nav aria-label={t('History pages')}>
            <button
              className="icon-button"
              aria-label={t('Previous page')}
              disabled={loading || page <= 1}
              onClick={() => navigate(page - 1)}
            >
              <ChevronLeft size={20} />
            </button>
            {pageNumbers.map((n, i) => (
              <span className="history-page-entry" key={n}>
                {i > 0 && n > pageNumbers[i - 1]! + 1 && <span aria-hidden="true">…</span>}
                <button
                  aria-label={`${t('Page')} ${n}`}
                  aria-current={page === n ? 'page' : undefined}
                  disabled={loading}
                  onClick={() => navigate(n)}
                >
                  {n}
                </button>
              </span>
            ))}
            <button
              className="icon-button"
              aria-label={t('Next page')}
              disabled={loading || page >= pages}
              onClick={() => navigate(page + 1)}
            >
              <ChevronRight size={20} />
            </button>
          </nav>
          <span className="hint">
            {t('Page {page} of {pages}')
              .replace('{page}', String(page))
              .replace('{pages}', String(pages))}
          </span>
        </div>
      </div>
    </section>
  );
}
