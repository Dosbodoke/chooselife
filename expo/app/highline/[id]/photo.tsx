import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { useHighline } from '~/hooks/use-highline';
import { getR2PublicUrl } from '~/lib/r2';

import { coverPhotoTag } from '~/components/highline/photo-transition';
import { PhotoViewer } from '~/components/highline/photo-viewer';

export default function HighlinePhotoPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { highline, isPending } = useHighline({ id });

  const close = () =>
    router.canGoBack() ? router.back() : router.replace(`/highline/${id}`);

  if (isPending) {
    return (
      <View className="flex-1 items-center justify-center bg-black">
        <ActivityIndicator color="#fff" />
      </View>
    );
  }

  if (!highline?.cover_image) return <Redirect href={`/highline/${id}`} />;

  return (
    <PhotoViewer
      key={highline.cover_image}
      uri={getR2PublicUrl('images', highline.cover_image)}
      cacheKey={highline.cover_image}
      title={highline.name}
      sharedTransitionTag={coverPhotoTag(highline.cover_image)}
      onClose={close}
    />
  );
}
