import sharp from 'sharp';
import { Type } from '@sinclair/typebox';
import { DomainError } from './errors.js';

export const CropSchema = Type.Object(
  {
    x: Type.Number({ minimum: 0, maximum: 100 }),
    y: Type.Number({ minimum: 0, maximum: 100 }),
    width: Type.Number({ exclusiveMinimum: 0, maximum: 100 }),
    height: Type.Number({ exclusiveMinimum: 0, maximum: 100 }),
  },
  { additionalProperties: false },
);
export interface ImageCrop {
  x: number;
  y: number;
  width: number;
  height: number;
}
export async function cropProductImage(bytes: Buffer, crop?: ImageCrop) {
  try {
    const image = sharp(bytes, { limitInputPixels: 64_000_000, failOn: 'error' });
    const meta = await image.metadata();
    if (!['jpeg', 'png', 'webp'].includes(meta.format ?? '') || !meta.width || !meta.height)
      throw new Error('Unsupported image');
    const rotated = (meta.orientation ?? 1) >= 5;
    const width = rotated ? meta.height : meta.width,
      height = rotated ? meta.width : meta.height;
    let pipeline = image.rotate();
    if (crop) {
      if (
        ![crop.x, crop.y, crop.width, crop.height].every(Number.isFinite) ||
        crop.x < 0 ||
        crop.y < 0 ||
        crop.width <= 0 ||
        crop.height <= 0 ||
        crop.x + crop.width > 100.01 ||
        crop.y + crop.height > 100.01
      )
        throw new Error('Invalid crop');
      const left = Math.min(width - 1, Math.floor((width * crop.x) / 100)),
        top = Math.min(height - 1, Math.floor((height * crop.y) / 100));
      pipeline = pipeline.extract({
        left,
        top,
        width: Math.max(1, Math.min(width - left, Math.round((width * crop.width) / 100))),
        height: Math.max(1, Math.min(height - top, Math.round((height * crop.height) / 100))),
      });
    }
    return {
      bytes: await pipeline
        .resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 88 })
        .toBuffer(),
      originalExtension: meta.format === 'jpeg' ? 'jpg' : meta.format,
    };
  } catch {
    throw new DomainError(400, 'INVALID_IMAGE', 'Use a valid PNG, JPEG or WebP image and crop.');
  }
}
