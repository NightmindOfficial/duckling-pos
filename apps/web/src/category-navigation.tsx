import { useState } from 'react';
import { Check, ChevronDown, Layers } from 'lucide-react';
import type { Category } from '@duckling/contracts';
import { Modal } from './components';
import { categoryButtonStyle } from './menu-products';
import { useLocale } from './i18n';

export function CategoryNavigation({
  categories,
  selected,
  change,
}: {
  categories: Category[];
  selected: string;
  change: (id: string) => void;
}) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const choices = [{ id: 'all', name: t('All'), color: '#e5e9f2' }, ...categories];
  const current = choices.find((category) => category.id === selected) ?? choices[0]!;
  const buttons = () =>
    choices.map((category) => (
      <button
        key={category.id}
        style={categoryButtonStyle(category.color)}
        aria-pressed={selected === category.id}
        className={selected === category.id ? 'active' : ''}
        onClick={() => {
          change(category.id);
          setOpen(false);
        }}
      >
        {category.id === 'all' && <Layers size={17} aria-hidden="true" />}
        {category.name}
        {open && selected === category.id && <Check size={17} aria-hidden="true" />}
      </button>
    ));
  return (
    <div className="category-navigation">
      <div className="category-tabs desktop-category-tabs" aria-label={t('Categories')}>
        {buttons()}
      </div>
      <button
        className="category-picker-trigger"
        style={categoryButtonStyle(current.color)}
        aria-label={`${t('Categories')}: ${current.name}`}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Layers size={19} />
        <span>
          <small>{t('Categories')}</small>
          <strong>{current.name}</strong>
        </span>
        <ChevronDown size={18} />
      </button>
      {open && (
        <Modal
          title={t('Categories')}
          className="category-picker-modal"
          onClose={() => setOpen(false)}
        >
          <div className="category-tabs category-picker-grid">{buttons()}</div>
        </Modal>
      )}
    </div>
  );
}
