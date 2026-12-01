export const imageTagHeight = 29;
export const imageTagGap = 8;
export function layoutImageTags(widths: number[], available: number) {
  const limit = Math.max(imageTagHeight, available);
  let x = 0,
    y = 0;
  const items = widths.map((natural) => {
    const width = Math.min(limit, Math.max(imageTagHeight, Math.ceil(natural)));
    if (x > 0 && x + width > limit) {
      x = 0;
      y += imageTagHeight + imageTagGap;
    }
    const item = { x, y, width };
    x += width + imageTagGap;
    return item;
  });
  return { items, height: items.length ? y + imageTagHeight : 0 };
}
