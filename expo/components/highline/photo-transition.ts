import { ReduceMotion, SharedTransition } from 'react-native-reanimated';

/** Pairs the highline cover with the full-screen viewer of the same photo. */
export const coverPhotoTag = (coverImageId: string) =>
  `highline-cover-${coverImageId}`;

/**
 * The cover grows into the viewer and shrinks back into place. Both images
 * render with `contentFit="cover"`: the viewer's frame always has the photo's
 * own aspect ratio, so cover shows the whole photo there and the crop
 * unfolds smoothly instead of snapping between cover and contain at the end.
 */
export const coverPhotoTransition = SharedTransition.springify(350)
  .dampingRatio(1)
  .reduceMotion(ReduceMotion.System);

// The viewer needs its final size on its first frame, or the photo has
// nowhere to land. The cover has already loaded the photo by then.
const aspectRatios = new Map<string, number>();

export const rememberAspectRatio = (
  key: string,
  size: { width: number; height: number },
) => {
  if (size.width > 0 && size.height > 0) {
    aspectRatios.set(key, size.width / size.height);
  }
};

export const knownAspectRatio = (key: string | undefined) =>
  key === undefined ? null : (aspectRatios.get(key) ?? null);
