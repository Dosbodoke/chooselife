/**
 * Size targets for anchor reference photos. The database refuses anything
 * larger, and the web server signs uploads for exactly the declared size.
 */
export const ANCHOR_PHOTO_LIMITS = {
  /** Longest edge of the full image, in pixels. */
  maxLongEdge: 2048,
  /** 500 KB. */
  maxFullBytes: 512_000,
  /** Longest edge of the preview, in pixels. */
  previewLongEdge: 512,
  /** 50 KB. */
  maxPreviewBytes: 51_200,
  maxNoteLength: 280,
} as const;

export type AnchorSide = "a" | "b";

export const ANCHOR_SIDES: readonly AnchorSide[] = ["a", "b"];

/** Logical R2 prefix; deliberately not writable through the generic routes. */
export const ANCHOR_PHOTO_BUCKET = "anchor-photos";

/** Object paths inside {@link ANCHOR_PHOTO_BUCKET} for one uploaded photo. */
export function anchorPhotoPaths(objectID: string) {
  return { full: `${objectID}.jpg`, preview: `${objectID}.preview.jpg` };
}
