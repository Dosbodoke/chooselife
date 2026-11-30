import { ANCHOR_PHOTO_LIMITS } from '@chooselife/ui';
import { PhotoError } from '~/features/photos/photo-file';
import {
  FilterMode,
  ImageFormat,
  MipmapMode,
  Skia,
  type SkImage,
} from 'react-native-skia';

import { encodeWithinBudget, fitWithin } from './budget';

function resize(image: SkImage, width: number, height: number): SkImage {
  const surface = Skia.Surface.Make(width, height);
  if (!surface) throw new PhotoError('unreadable', 'Could not resize photo');
  const canvas = surface.getCanvas();
  // JPEG has no transparency; a transparent PNG would otherwise turn black.
  canvas.clear(Skia.Color('#ffffff'));
  canvas.drawImageRectOptions(
    image,
    Skia.XYWHRect(0, 0, image.width(), image.height()),
    Skia.XYWHRect(0, 0, width, height),
    FilterMode.Linear,
    MipmapMode.None,
    null,
  );
  surface.flush();
  return surface.makeImageSnapshot();
}

/**
 * Downscale in halving steps, then once to the exact size: one large linear
 * downscale skips pixels and turns bolts and rust into noise.
 */
function downscale(image: SkImage, width: number, height: number) {
  let current = image;
  while (current.width() / 2 >= width && current.height() / 2 >= height) {
    current = resize(
      current,
      Math.round(current.width() / 2),
      Math.round(current.height() / 2),
    );
  }
  return current.width() === width && current.height() === height
    ? current
    : resize(current, width, height);
}

function encodeVariant(image: SkImage, longEdge: number, maxBytes: number) {
  const target = fitWithin(image.width(), image.height(), longEdge);
  const base = downscale(image, target.width, target.height);
  return encodeWithinBudget((scale, quality) => {
    const sized =
      scale === 1
        ? base
        : downscale(
            base,
            Math.max(1, Math.round(target.width * scale)),
            Math.max(1, Math.round(target.height * scale)),
          );
    return sized.encodeToBytes(ImageFormat.JPEG, quality);
  }, maxBytes);
}

/**
 * The full image (2048 px, at most 500 KB) and preview (512 px, at most
 * 50 KB) for an anchor photo, made on the device so no paid image service is
 * needed.
 */
export async function makeAnchorPhotoVariants(uri: string) {
  let image: SkImage | null;
  try {
    image = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(uri));
  } catch {
    image = null;
  }
  if (!image) throw new PhotoError('unreadable', 'Could not read the photo');

  return {
    full: encodeVariant(
      image,
      ANCHOR_PHOTO_LIMITS.maxLongEdge,
      ANCHOR_PHOTO_LIMITS.maxFullBytes,
    ),
    preview: encodeVariant(
      image,
      ANCHOR_PHOTO_LIMITS.previewLongEdge,
      ANCHOR_PHOTO_LIMITS.maxPreviewBytes,
    ),
  };
}
