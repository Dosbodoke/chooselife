import { PhotoError } from '~/features/photos/photo-file';

/** Pixel size that fits `longEdge`, keeping the aspect ratio; never upscales. */
export function fitWithin(
  width: number,
  height: number,
  longEdge: number,
): { width: number; height: number } {
  const scale = Math.min(1, longEdge / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** JPEG qualities tried in order before giving up some resolution. */
const QUALITIES = [82, 74, 66, 58];
/** Shares of the target size tried when no quality fits. */
const SCALES = [1, 0.85, 0.7, 0.55, 0.4];

/**
 * Encode at decreasing quality, then decreasing size, until the result fits
 * `maxBytes`. Detail survives better at a slightly lower resolution than at
 * a very low quality, so quality only drops so far.
 */
export function encodeWithinBudget(
  encode: (scale: number, quality: number) => Uint8Array,
  maxBytes: number,
): Uint8Array {
  for (const scale of SCALES) {
    for (const quality of QUALITIES) {
      const bytes = encode(scale, quality);
      if (bytes.byteLength > 0 && bytes.byteLength <= maxBytes) return bytes;
    }
  }
  throw new PhotoError('too-large', 'Photo could not be compressed enough');
}
