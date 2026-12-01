import { useLayoutEffect, useRef } from 'react';
import { possibleProductTags, type Product } from '@duckling/contracts';
import { FoodTags } from './food-information';
import { layoutImageTags, imageTagHeight } from './tag-layout';
import { useLocale } from './i18n';
import { useBranding } from './branding';

/** Measure the final, unwrapped labels before hover; animate clipping and position only. */
export function ImageFoodTags({ product }: { product: Product }) {
  const root = useRef<HTMLDivElement>(null);
  const { locale } = useLocale();
  const scale = useBranding().appearance.guest.textScale;
  const possible = possibleProductTags(product);
  const tags = [...(product.tags ?? []), ...possible];
  const signature = tags.join(',');
  useLayoutEffect(() => {
    const node = root.current;
    if (!node) return;
    let active = true;
    const context = document.createElement('canvas').getContext('2d');
    const measure = () => {
      if (!active || !node.clientWidth) return;
      const initial = node.dataset.measured !== 'true';
      if (initial) node.dataset.initializing = 'true';
      const chips = [...node.querySelectorAll<HTMLElement>('.food-tag')];
      const expanded = layoutImageTags(
        chips.map((chip) => {
          const label = chip.querySelector<HTMLElement>('.food-tag-copy');
          if (!label || !context) return 29;
          const style = getComputedStyle(label),
            text = label.textContent ?? '';
          context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
          const spacing = parseFloat(style.letterSpacing) || 0;
          return context.measureText(text).width + spacing * Math.max(0, text.length - 1) + 36;
        }),
        node.clientWidth,
      );
      const compact = layoutImageTags(
        chips.map(() => imageTagHeight),
        node.clientWidth,
      );
      node.style.setProperty('--tags-compact-height', `${compact.height}px`);
      node.style.setProperty('--tags-expanded-height', `${expanded.height}px`);
      chips.forEach((chip, i) => {
        const from = compact.items[i]!,
          to = expanded.items[i]!;
        for (const [key, value] of Object.entries({
          'compact-x': from.x,
          'compact-y': from.y,
          'expanded-x': to.x,
          'expanded-y': to.y,
          'expanded-width': to.width,
        }))
          chip.style.setProperty(`--tag-${key}`, `${value}px`);
      });
      if (initial) void node.clientWidth;
      node.dataset.measured = 'true';
      delete node.dataset.initializing;
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    void document.fonts.ready.then(measure);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [signature, locale, scale]);
  if (!tags.length) return null;
  return (
    <div ref={root} className="image-food-tags">
      <FoodTags tags={tags} possibleTags={possible} />
    </div>
  );
}
