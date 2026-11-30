import {
  ANCHOR_PHOTO_BUCKET,
  anchorPhotoPaths,
  type AnchorReference,
} from '@chooselife/ui';
import { AnchorPhotoApiError } from '~/features/anchor-photos/api';
import { AnchorPhotoSaveError } from '~/features/anchor-photos/save';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import { getR2PublicUrl } from '~/lib/r2';

import { photoErrorMessage } from '~/components/photo-picker';

import { formatUsername } from '../rig-setup-utils';

export const anchorPhotoUri = (objectID: string, variant: 'full' | 'preview') =>
  getR2PublicUrl(ANCHOR_PHOTO_BUCKET, anchorPhotoPaths(objectID)[variant]);

/** "Rig of 03/12/2025 · @ana": where a photo comes from, never when it was uploaded. */
export function useAnchorSourceLabel() {
  const { t, i18n } = useTranslation();
  const format = new Intl.DateTimeFormat(
    i18n.resolvedLanguage ?? i18n.language,
    {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    },
  );
  return (photo: AnchorReference) => {
    const date = format.format(new Date(photo.rigDate));
    const username = photo.contributor?.username;
    return username
      ? t('components.highline.anchors.sourceBy', {
          date,
          user: formatUsername(username),
        })
      : t('components.highline.anchors.source', { date });
  };
}

export function anchorPhotoErrorMessage(t: TFunction, error: unknown) {
  const cause = error instanceof AnchorPhotoSaveError ? error.cause : error;
  if (cause instanceof AnchorPhotoApiError) {
    return t(`components.highline.anchors.errors.${cause.code}`, {
      defaultValue: t('components.highline.anchors.errors.unknown'),
    });
  }
  return photoErrorMessage(t, cause);
}
