import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { DomainError, requireThat } from './errors.js';
import type { ImageCrop } from './product-image.js';

const tags = new Set(
  'svg g path circle ellipse rect line polyline polygon defs linearGradient radialGradient stop clipPath mask pattern use symbol title desc text tspan'.split(
    ' ',
  ),
);
const attributes = new Set(
  'id viewBox width height x y x1 y1 x2 y2 cx cy r rx ry d points transform fill stroke stroke-width stroke-linecap stroke-linejoin stroke-miterlimit fill-rule clip-rule opacity fill-opacity stroke-opacity offset stop-color stop-opacity gradientUnits gradientTransform spreadMethod patternUnits patternContentUnits patternTransform preserveAspectRatio clip-path mask font-family font-size font-weight text-anchor dominant-baseline dx dy'.split(
    ' ',
  ),
);
export function sanitizeLogo(bytes: Buffer): { extension: string; bytes: Buffer } {
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    return { extension: 'png', bytes };
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return { extension: 'jpg', bytes };
  if (bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP')
    return { extension: 'webp', bytes };
  const source = bytes.toString('utf8');
  requireThat(
    !/<!DOCTYPE|<!ENTITY/i.test(source),
    400,
    'INVALID_IMAGE',
    'SVG declarations and entities are not supported.',
  );
  try {
    const doc = new DOMParser({
      onError: () => {
        throw new Error('Invalid XML');
      },
    }).parseFromString(source, 'image/svg+xml');
    const root = doc.documentElement;
    if (!root || root.tagName !== 'svg' || root.namespaceURI !== 'http://www.w3.org/2000/svg')
      throw new Error('Not SVG');
    let nodes = 0;
    const clean = (element: typeof root, depth: number) => {
      if (++nodes > 10000 || depth > 64) throw new Error('SVG too complex');
      // Common design exports use inline styles; convert static presentation properties to attributes.
      const style = element.getAttribute('style');
      if (style)
        for (const declaration of style.split(';')) {
          const colon = declaration.indexOf(':');
          const key = declaration.slice(0, colon).trim(),
            value = declaration.slice(colon + 1).trim();
          if (colon > 0 && attributes.has(key) && !element.hasAttribute(key))
            element.setAttribute(key, value);
        }
      if (element.hasAttribute('xlink:href'))
        element.setAttribute('href', element.getAttribute('xlink:href')!);
      for (let i = element.attributes.length - 1; i >= 0; i--) {
        const attr = element.attributes.item(i)!;
        if (attr.name === 'xmlns') continue;
        const localRef = /^#[a-zA-Z0-9_-]+$/.test(attr.value);
        const localPaint = /^url\(#[a-zA-Z0-9_-]+\)$/.test(attr.value);
        const safe =
          attributes.has(attr.name) &&
          (!/url\s*\(/i.test(attr.value) || localPaint) &&
          !/[<>]|javascript:|data:|https?:/i.test(attr.value);
        if (!safe && !(attr.name === 'href' && localRef)) element.removeAttributeNode(attr);
      }
      for (const child of Array.from(element.childNodes)) {
        if (child.nodeType === 1) {
          const el = child as typeof root;
          if (!tags.has(el.tagName) || el.namespaceURI !== 'http://www.w3.org/2000/svg')
            element.removeChild(el);
          else clean(el, depth + 1);
        } else if (child.nodeType !== 3) element.removeChild(child);
      }
    };
    clean(root, 0);
    return { extension: 'svg', bytes: Buffer.from(new XMLSerializer().serializeToString(root)) };
  } catch (error) {
    if (error instanceof DomainError) throw error;
    throw new DomainError(400, 'INVALID_IMAGE', 'Use a valid SVG, PNG, JPEG or WebP image.');
  }
}

export function cropSvgLogo(bytes: Buffer, crop: ImageCrop): Buffer {
  const doc = new DOMParser().parseFromString(bytes.toString('utf8'), 'image/svg+xml');
  const root = doc.documentElement!;
  const viewBox = root
    .getAttribute('viewBox')
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  const [x, y, width, height] =
    viewBox?.length === 4
      ? viewBox
      : [
          0,
          0,
          Number.parseFloat(root.getAttribute('width') ?? ''),
          Number.parseFloat(root.getAttribute('height') ?? ''),
        ];
  requireThat(
    [x, y, width, height].every(Number.isFinite) && width > 0 && height > 0,
    400,
    'INVALID_CROP',
    'This SVG needs a viewBox or dimensions before cropping.',
  );
  const w = (width * crop.width) / 100,
    h = (height * crop.height) / 100;
  root.setAttribute(
    'viewBox',
    `${x + (width * crop.x) / 100} ${y + (height * crop.y) / 100} ${w} ${h}`,
  );
  root.setAttribute('width', String(w));
  root.setAttribute('height', String(h));
  return Buffer.from(new XMLSerializer().serializeToString(root));
}
