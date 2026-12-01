import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Copy, Archive, Trash2 } from 'lucide-react';
import { useLocale } from './i18n';
export function ProductContextMenu({
  x,
  y,
  archived,
  close,
  duplicate,
  archive,
  remove,
}: {
  x: number;
  y: number;
  archived: boolean;
  close: () => void;
  duplicate: () => void;
  archive: () => void;
  remove: () => void;
}) {
  const { t } = useLocale(),
    ref = useRef<HTMLDivElement>(null),
    [position, setPosition] = useState({ left: x, top: y });
  useLayoutEffect(() => {
    const box = ref.current!.getBoundingClientRect();
    setPosition({
      left: Math.max(8, Math.min(x, innerWidth - box.width - 8)),
      top: Math.max(8, Math.min(y, innerHeight - box.height - 8)),
    });
    ref.current?.querySelector('button')?.focus();
  }, [x, y]);
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('resize', close);
    };
  }, [close]);
  return (
    <div
      ref={ref}
      role="menu"
      className="product-context-menu"
      style={position}
      onKeyDown={(e) => {
        if (e.key === 'Escape' || e.key === 'Tab') {
          close();
          return;
        }
        if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
          e.preventDefault();
          const items = [...e.currentTarget.querySelectorAll('button')];
          let i = items.indexOf(document.activeElement as HTMLButtonElement);
          i =
            e.key === 'Home'
              ? 0
              : e.key === 'End'
                ? items.length - 1
                : (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
          items[i]?.focus();
        }
      }}
    >
      <button
        role="menuitem"
        type="button"
        onClick={() => {
          close();
          duplicate();
        }}
      >
        <Copy size={17} />
        {t('Duplicate product')}
      </button>
      <button
        role="menuitem"
        type="button"
        onClick={() => {
          close();
          archive();
        }}
      >
        <Archive size={17} />
        {t(archived ? 'Unarchive product' : 'Archive product')}
      </button>
      <button
        role="menuitem"
        type="button"
        className="danger"
        onClick={() => {
          close();
          remove();
        }}
      >
        <Trash2 size={17} />
        {t('Delete product')}
      </button>
    </div>
  );
}
