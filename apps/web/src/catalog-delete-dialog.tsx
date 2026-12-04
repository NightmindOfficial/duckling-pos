import { useState } from 'react';
import type { Product, Category } from '@duckling/contracts';
import { Modal, ErrorBox } from './components';
import { errorMessage } from './lib';
import { useLocale } from './i18n';

export type CatalogDeletion =
  { kind: 'product'; value: Product } | { kind: 'category'; value: Category; products: Product[] };
export function CatalogDeleteDialog({
  target,
  close,
  remove,
}: {
  target: CatalogDeletion;
  close: () => void;
  remove: () => Promise<void>;
}) {
  const { t } = useLocale();
  const [confirmed, setConfirmed] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const products = target.kind === 'category' ? target.products : [];
  return (
    <Modal
      title={t(target.kind === 'product' ? 'Delete product' : 'Delete category')}
      onClose={() => {
        if (!busy) close();
      }}
    >
      <p>
        <strong>{target.value.name}</strong>
      </p>
      <p>
        {t(
          'This permanently removes the entry from the menu. Existing orders and receipts keep their saved details.',
        )}
      </p>
      {!!products.length && (
        <>
          <p>
            {t('This category contains products. Deleting it also deletes all of these products:')}
          </p>
          <ul className="deletion-products">
            {products.map((p) => (
              <li key={p.id}>{p.name}</li>
            ))}
          </ul>
          <label className="option-check">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            {t('Delete the category and all products inside it')}
          </label>
        </>
      )}
      <ErrorBox message={error} />
      <footer className="editor-footer">
        <button type="button" className="secondary" disabled={busy} onClick={close}>
          {t('Cancel')}
        </button>
        <button
          type="button"
          className="danger-button"
          disabled={busy || (!!products.length && !confirmed)}
          onClick={async () => {
            setBusy(true);
            setError('');
            try {
              await remove();
              close();
            } catch (e) {
              setError(errorMessage(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          {t(busy ? 'Loading…' : 'Delete permanently')}
        </button>
      </footer>
    </Modal>
  );
}
