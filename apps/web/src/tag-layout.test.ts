import { expect, it } from 'vitest';
import { layoutImageTags } from './tag-layout';
it('packs measured chips into complete fixed-height rows with visible spacing', () => {
  expect(layoutImageTags([60.2, 45, 90], 130)).toEqual({
    items: [
      { x: 0, y: 0, width: 61 },
      { x: 69, y: 0, width: 45 },
      { x: 0, y: 37, width: 90 },
    ],
    height: 66,
  });
  expect(layoutImageTags([65, 57], 130).height).toBe(29);
});
it('caps long labels at the available image width and handles empty/compact layouts', () => {
  expect(layoutImageTags([400], 100).items[0]).toEqual({ x: 0, y: 0, width: 100 });
  expect(layoutImageTags([], 100).height).toBe(0);
  expect(layoutImageTags([29, 29, 29], 66).items[2]!.y).toBe(37);
});
