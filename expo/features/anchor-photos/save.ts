import type { AnchorSide } from '@chooselife/ui';
import {
  checkLocalPhoto,
  PhotoError,
  photoProgress,
  type LocalPhoto,
  type PhotoProgress,
} from '~/features/photos/photo-file';

import { AnchorPhotoApiError, type anchorPhotoApi } from './api';

export interface SaveAnchorPhotoDeps {
  makeVariants(uri: string): Promise<{ full: Uint8Array; preview: Uint8Array }>;
  api: Pick<typeof anchorPhotoApi, 'reserve' | 'commit' | 'put'>;
}

/** Uploaded objects whose publication is unconfirmed; retry publishes them. */
export interface PendingAnchorPhoto {
  objectId: string;
  sourceUri: string;
}

export class AnchorPhotoSaveError extends Error {
  constructor(
    readonly cause: unknown,
    readonly pending: PendingAnchorPhoto | null,
  ) {
    super('Anchor photo could not be saved');
    this.name = 'AnchorPhotoSaveError';
  }
}

/** Refusals that mean the reservation is gone: upload again from scratch. */
const isStaleReservation = (error: unknown) =>
  error instanceof AnchorPhotoApiError &&
  (error.code === 'anchor_photo_upload_expired' ||
    error.code === 'anchor_photo_upload_incomplete' ||
    error.code === 'anchor_photo_upload_not_found');

/** Only an unanswered publish is worth repeating with the same objects. */
const mayHavePublished = (error: unknown) =>
  !(error instanceof AnchorPhotoApiError) || !error.definitive;

/**
 * Compress, upload and publish one anchor photo for a saved rig event. The
 * rig itself is never touched, so a failure here leaves it as it was.
 *
 * Publishing is idempotent on the server, so when it fails after the upload,
 * the error carries the uploaded objects and a retry only publishes them.
 */
export async function saveAnchorPhoto({
  setupId,
  anchor,
  photo,
  note = null,
  pending = null,
  onProgress,
  deps,
}: {
  setupId: number;
  anchor: AnchorSide;
  photo: LocalPhoto;
  note?: string | null;
  pending?: PendingAnchorPhoto | null;
  onProgress?: (progress: PhotoProgress) => void;
  deps: SaveAnchorPhotoDeps;
}): Promise<string> {
  if (pending && pending.sourceUri === photo.uri) {
    onProgress?.(photoProgress('saving'));
    try {
      await deps.api.commit({ objectId: pending.objectId, note });
      return pending.objectId;
    } catch (error) {
      if (!isStaleReservation(error)) {
        throw new AnchorPhotoSaveError(
          error,
          mayHavePublished(error) ? pending : null,
        );
      }
    }
  }

  onProgress?.(photoProgress('preparing'));
  checkLocalPhoto(photo);
  const variants = await deps.makeVariants(photo.uri);

  let reservation: Awaited<ReturnType<SaveAnchorPhotoDeps['api']['reserve']>>;
  try {
    reservation = await deps.api.reserve({
      setupId,
      anchor,
      fullBytes: variants.full.byteLength,
      previewBytes: variants.preview.byteLength,
    });
  } catch (error) {
    throw new AnchorPhotoSaveError(error, null);
  }

  onProgress?.(photoProgress('sending'));
  const total = variants.full.byteLength + variants.preview.byteLength;
  try {
    await deps.api.put(reservation.previewUrl, variants.preview, (sent) =>
      onProgress?.(
        photoProgress('sending', (sent * variants.preview.byteLength) / total),
      ),
    );
    await deps.api.put(reservation.fullUrl, variants.full, (sent) =>
      onProgress?.(
        photoProgress(
          'sending',
          (variants.preview.byteLength + sent * variants.full.byteLength) /
            total,
        ),
      ),
    );
  } catch {
    // The reservation expires and the sweep deletes whatever arrived.
    throw new AnchorPhotoSaveError(
      new PhotoError('upload-failed', 'Photo could not be uploaded'),
      null,
    );
  }

  onProgress?.(photoProgress('saving'));
  const uploaded = { objectId: reservation.objectId, sourceUri: photo.uri };
  try {
    await deps.api.commit({ objectId: reservation.objectId, note });
  } catch (error) {
    throw new AnchorPhotoSaveError(
      error,
      mayHavePublished(error) ? uploaded : null,
    );
  }
  return reservation.objectId;
}
