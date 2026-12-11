import {
  ANCHOR_SIDES,
  useAnchorPhotos,
  type AnchorReference,
  type AnchorSide,
} from '@chooselife/ui';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '~/components/ui/text';

import { anchorPhotoUri, useAnchorSourceLabel } from './shared';

const translationKey = 'components.highline.anchors';

/**
 * The latest photo of each anchor, each opening the viewer on that anchor.
 * Hidden until some rig event has an anchor photo.
 */
export function AnchorsEntry({ highlineID }: { highlineID: string }) {
  const { t } = useTranslation();
  const { latest } = useAnchorPhotos({ highlineID });

  if (!latest || (!latest.a && !latest.b)) return null;

  return (
    <View className="gap-3 rounded-2xl bg-white p-4">
      <View className="gap-0.5">
        <Text className="text-lg font-bold text-foreground">
          {t(`${translationKey}.title`)}
        </Text>
        <Text className="text-xs text-muted-foreground">
          {t(`${translationKey}.disclaimer`)}
        </Text>
      </View>
      <View className="flex-row gap-3">
        {ANCHOR_SIDES.map((anchor) => (
          <AnchorCard
            key={anchor}
            highlineID={highlineID}
            anchor={anchor}
            photo={latest[anchor]}
          />
        ))}
      </View>
    </View>
  );
}

function AnchorCard({
  highlineID,
  anchor,
  photo,
}: {
  highlineID: string;
  anchor: AnchorSide;
  photo: AnchorReference | null;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const sourceLabel = useAnchorSourceLabel();
  const name = t(`${translationKey}.anchor.${anchor}`);

  return (
    <Pressable
      accessibilityRole={photo ? 'imagebutton' : undefined}
      accessibilityLabel={
        photo ? t(`${translationKey}.a11y.view`, { anchor: name }) : name
      }
      disabled={!photo}
      onPress={() =>
        router.push({
          pathname: '/highline/[id]/photo',
          params: { id: highlineID, anchor },
        })
      }
      className="flex-1 gap-1.5 active:opacity-80"
    >
      <View className="aspect-[4/3] items-center justify-center overflow-hidden rounded-xl bg-muted">
        {photo ? (
          <Image
            source={{ uri: anchorPhotoUri(photo.objectID, 'preview') }}
            contentFit="cover"
            transition={{ duration: 200, effect: 'cross-dissolve' }}
            style={StyleSheet.absoluteFill}
          />
        ) : (
          <Text className="text-sm text-muted-foreground">
            {t(`${translationKey}.empty`)}
          </Text>
        )}
        <View className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5">
          <Text className="text-xs font-semibold text-white">{name}</Text>
        </View>
      </View>
      {photo ? (
        <Text numberOfLines={1} className="text-xs text-muted-foreground">
          {sourceLabel(photo)}
        </Text>
      ) : null}
    </Pressable>
  );
}
