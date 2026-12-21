import {
  ANCHOR_SIDES,
  anchorReferenceHistory,
  latestAnchorReferences,
  useAnchorPhotos,
  type AnchorReference,
} from '@chooselife/ui';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

import { useHighline } from '~/hooks/use-highline';
import { getR2PublicUrl } from '~/lib/r2';

import {
  anchorPhotoUri,
  useAnchorSourceLabel,
} from '~/components/highline/anchor-photos/shared';
import { coverPhotoTag } from '~/components/highline/photo-transition';
import {
  PhotoViewer,
  type ViewerPhoto,
} from '~/components/highline/photo-viewer';

/**
 * The cover followed by the latest photo of each anchor, or with `setup`,
 * the anchor photos of that one rig event. `anchor` opens on that anchor.
 */
export default function HighlinePhotoPage() {
  const { t } = useTranslation();
  const { id, anchor, setup } = useLocalSearchParams<{
    id: string;
    anchor?: string;
    setup?: string;
  }>();
  const router = useRouter();
  const { highline, isPending } = useHighline({ id });
  const { query } = useAnchorPhotos({ highlineID: id });
  const sourceLabel = useAnchorSourceLabel();

  const close = () =>
    router.canGoBack() ? router.back() : router.replace(`/highline/${id}`);

  if (isPending || query.isPending) {
    return (
      <View className="flex-1 items-center justify-center bg-black">
        <ActivityIndicator color="#fff" />
      </View>
    );
  }

  if (!highline) return <Redirect href={`/highline/${id}`} />;

  // Rows are fetched by this highline, so another highline's event finds
  // nothing here. Viewing still works when the photos fail to load.
  const rows = query.data ?? [];
  const anchors = setup
    ? (() => {
        const history = anchorReferenceHistory(rows);
        const ofEvent = (photos: AnchorReference[]) =>
          photos.find((photo) => String(photo.setupID) === setup) ?? null;
        return { a: ofEvent(history.a), b: ofEvent(history.b) };
      })()
    : latestAnchorReferences(rows);

  const photos: ViewerPhoto[] = [];
  if (!setup && highline.cover_image) {
    photos.push({
      key: highline.cover_image,
      uri: getR2PublicUrl('images', highline.cover_image),
      label: t('app.highline.photo.cover'),
      sharedTransitionTag: coverPhotoTag(highline.cover_image),
    });
  }
  for (const side of ANCHOR_SIDES) {
    const photo = anchors[side];
    if (!photo) continue;
    photos.push({
      key: photo.objectID,
      uri: anchorPhotoUri(photo.objectID, 'full'),
      previewUri: anchorPhotoUri(photo.objectID, 'preview'),
      label: t(`components.highline.anchors.anchor.${side}`),
      caption: sourceLabel(photo),
      note: photo.note,
      footnote: t('components.highline.anchors.disclaimer'),
    });
  }

  if (photos.length === 0) return <Redirect href={`/highline/${id}`} />;

  const initialIndex = anchor
    ? Math.max(
        0,
        photos.findIndex(
          (photo) => photo.key === anchors[anchor as 'a' | 'b']?.objectID,
        ),
      )
    : 0;

  return (
    <PhotoViewer
      key={`${setup ?? 'latest'}-${anchor ?? 'cover'}`}
      photos={photos}
      initialIndex={initialIndex}
      title={highline.name}
      onClose={close}
    />
  );
}
