import { useState, type FormEvent } from 'react';
import { validAvailability, type Category } from '@duckling/contracts';
import { pastelPalette } from '@duckling/contracts/defaults';
import { AvailabilityEditor } from './availability-editor';
import { useBranding } from './branding';
import { ErrorBox, Modal } from './components';
import { errorMessage } from './lib';
import { useLocale } from './i18n';

export function CategoryEditor({
  category,
  save,
  onClose,
  remove,
}: {
  category: Category | 'new';
  save: (value: Omit<Category, 'id'>, id?: string) => Promise<void>;
  onClose: () => void;
  remove?: () => void;
}) {
  const { t } = useLocale();
  const { timezone } = useBranding();
  const [value, setValue] = useState<Omit<Category, 'id'>>(
    category === 'new' ? { name: '', sort: 0, color: '#e4ebd9', availability: [] } : category,
  );
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!validAvailability(value.availability)) {
      setError(t('Availability periods overlap or have identical start and end times.'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      await save(
        {
          name: value.name.trim(),
          sort: value.sort,
          color: value.color,
          availability: value.availability,
        },
        category === 'new' ? undefined : category.id,
      );
      onClose();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={t(category === 'new' ? 'New category' : 'Edit category')}
      onClose={onClose}
      className="category-editor-modal"
    >
      <form onSubmit={submit}>
        <ErrorBox message={error} />
        <div className="form-grid">
          <label>
            {t('Name')}
            <input
              required
              maxLength={80}
              value={value.name}
              onChange={(e) => setValue({ ...value, name: e.target.value })}
            />
          </label>
          <label>
            {t('Sort order')}
            <input
              required
              type="number"
              value={value.sort}
              onChange={(e) => setValue({ ...value, sort: Number(e.target.value) })}
            />
          </label>
        </div>
        <fieldset className="pastel-palette">
          <legend>{t('Category colour')}</legend>
          {pastelPalette.map((color) => (
            <label key={color} style={{ background: color }}>
              <input
                type="radio"
                name="color"
                value={color}
                checked={value.color === color}
                onChange={() => setValue({ ...value, color })}
              />
              <span>{color}</span>
            </label>
          ))}
        </fieldset>
        <h3>{t('Ordering periods')}</h3>
        <AvailabilityEditor
          timezone={timezone}
          value={value.availability}
          onChange={(availability) => setValue({ ...value, availability })}
        />
        <footer className="editor-footer">
          {remove && (
            <button type="button" className="text-button danger" disabled={busy} onClick={remove}>
              {t('Delete category')}
            </button>
          )}
          <button type="button" className="secondary" onClick={onClose}>
            {t('Cancel')}
          </button>
          <button className="primary" disabled={busy}>
            {t(busy ? 'Loading…' : 'Save')}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
