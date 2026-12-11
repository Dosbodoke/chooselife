import { anchorPhotoKeyFactory, type AnchorSide } from '@chooselife/ui';
import { useQueryClient } from '@tanstack/react-query';
import { anchorPhotoApi } from '~/features/anchor-photos/api';
import { makeAnchorPhotoVariants } from '~/features/anchor-photos/compress';
import {
  AnchorPhotoSaveError,
  saveAnchorPhoto,
  type PendingAnchorPhoto,
} from '~/features/anchor-photos/save';
import type { LocalPhoto } from '~/features/photos/photo-file';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { usePhotoTransfer } from '~/components/photo-picker';

import { anchorPhotoErrorMessage } from './shared';

const deps = { makeVariants: makeAnchorPhotoVariants, api: anchorPhotoApi };

/**
 * Save, retry and remove one anchor photo of a saved rig event. The event is
 * already saved, so a failure only affects the photo and can be retried.
 */
export function useAnchorPhotoSlot({
  highlineID,
  setupID,
  anchor,
}: {
  highlineID: string;
  setupID: number;
  anchor: AnchorSide;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const transfer = usePhotoTransfer();
  // The picked photo, shown until the published one replaces it.
  const [local, setLocal] = useState<LocalPhoto | null>(null);
  const [pending, setPending] = useState<PendingAnchorPhoto | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: anchorPhotoKeyFactory.all({ highlineID }),
    });

  const upload = async (
    photo: LocalPhoto,
    retrying: PendingAnchorPhoto | null,
  ) => {
    setLocal(photo);
    setRemoveError(null);
    try {
      await saveAnchorPhoto({
        setupId: setupID,
        anchor,
        photo,
        pending: retrying,
        onProgress: transfer.report,
        deps,
      });
      setPending(null);
      await refresh();
      setLocal(null);
      transfer.succeed();
    } catch (error) {
      setPending(error instanceof AnchorPhotoSaveError ? error.pending : null);
      transfer.fail(anchorPhotoErrorMessage(t, error));
    }
  };

  const remove = async () => {
    setRemoving(true);
    setRemoveError(null);
    try {
      await anchorPhotoApi.remove({ setupId: setupID, anchor });
      transfer.reset();
      await refresh();
    } catch (error) {
      setRemoveError(anchorPhotoErrorMessage(t, error));
    } finally {
      setRemoving(false);
    }
  };

  return {
    transfer: transfer.transfer,
    local,
    removing,
    removeError,
    choose: (photo: LocalPhoto) => void upload(photo, null),
    retry: () => {
      if (local) void upload(local, pending);
    },
    /** Drop a failed pick and show the stored photo again. */
    discard: () => {
      setLocal(null);
      setPending(null);
      transfer.reset();
    },
    remove: () => void remove(),
  };
}
