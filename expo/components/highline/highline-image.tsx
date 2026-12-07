import ChooselifeBlackImage from '~/assets/images/chooselife_black.png';
import {
  Image,
  type ImageLoadEventData,
  type ImageProps,
  type ImageSource,
} from 'expo-image';
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { getR2PublicUrl } from '~/lib/r2';
import { cn } from '~/lib/utils';

import {
  coverPhotoTransition,
  rememberAspectRatio,
} from '~/components/highline/photo-transition';

const AnimatedImage = Animated.createAnimatedComponent(Image);

const FULL_SIZE_STYLE = { width: '100%', height: '100%' } as const;

const styles = StyleSheet.create({
  container: {
    width: '100%',
    height: '100%',
    backgroundColor: '#f4f4f5',
    position: 'relative',
  },
  clipped: {
    overflow: 'hidden',
  },
  clippedContainer: {
    width: '100%',
    height: '100%',
    backgroundColor: '#f4f4f5',
    position: 'relative',
    overflow: 'hidden',
  },
  fallbackContainer: {
    width: '100%',
    height: '100%',
    backgroundColor: '#f4f4f5',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

const sourceCache = new Map<string, ImageSource>();

function getCoverSource(coverImageId: string, thumbnail = false): ImageSource {
  const key = thumbnail ? `${coverImageId}:card` : coverImageId;
  let cached = sourceCache.get(key);
  if (!cached) {
    cached = {
      uri: getR2PublicUrl('images', coverImageId),
      cacheKey: key,
    };
    sourceCache.set(key, cached);
  }
  return cached;
}

export const HighlineImage: React.FC<{
  coverImageId: string | null;
  className?: string;
  dotSize?: 'default' | 'small';
  /** Lets the photo move into the viewer that opens it. */
  sharedTransitionTag?: string;
  /**
   * Show animated loading dots before the image resolves. Disable in
   * virtualized lists so recycling cells never triggers mid-scroll re-renders
   * or mounts Reanimated loops.
   */
  showLoadingIndicator?: boolean;
  /** Crossfade duration in ms. Use 0 in recycled lists for instant cached paints. */
  transition?: number;
}> = React.memo(
  ({
    coverImageId,
    className,
    dotSize = 'default',
    sharedTransitionTag,
    showLoadingIndicator = true,
    transition = 200,
  }) => {
    const [loadedImageId, setLoadedImageId] = useState<string | null>(null);
    const [failedImageId, setFailedImageId] = useState<string | null>(null);

    const isShared = Boolean(sharedTransitionTag);
    const isListCard = !isShared && !showLoadingIndicator && !className;
    const hasError = coverImageId !== null && failedImageId === coverImageId;
    const loaded = coverImageId !== null && loadedImageId === coverImageId;
    const source = coverImageId
      ? getCoverSource(coverImageId, isListCard)
      : null;

    const handleLoad = useCallback(
      (e: ImageLoadEventData) => {
        if (!coverImageId) return;
        rememberAspectRatio(coverImageId, e.source);
        if (showLoadingIndicator) {
          setLoadedImageId(coverImageId);
        }
      },
      [coverImageId, showLoadingIndicator],
    );

    const handleError = useCallback(() => {
      if (coverImageId) {
        setFailedImageId(coverImageId);
      }
    }, [coverImageId]);

    if (!source || hasError) {
      if (isListCard) {
        return (
          <Image
            source={ChooselifeBlackImage}
            alt="Chooselife"
            contentFit="contain"
            style={StyleSheet.absoluteFill}
          />
        );
      }

      return (
        <View
          className={
            className
              ? cn(
                  'bg-muted items-center justify-center w-full h-full',
                  className,
                )
              : undefined
          }
          style={className ? undefined : styles.fallbackContainer}
        >
          <Image
            source={ChooselifeBlackImage}
            alt="Chooselife"
            contentFit="contain"
            style={FULL_SIZE_STYLE}
          />
        </View>
      );
    }

    const needsLoadCallback = showLoadingIndicator || isShared;

    // Fast path for recycled list cards:
    // - Render `<Image>` directly with absolute fill (parent card already clips
    //   and provides the muted background), eliminating redundant wrapper Views.
    // - `enforceEarlyResizing` decodes thumbnails at card bounds on SDWebImage's
    //   background queue instead of decoding multi-megapixel photos into memory.
    // - `allowDownscaling={false}` prevents expo-image from re-running
    //   synchronous UIGraphicsImageRenderer resizing on the iOS main thread on
    //   every memory-cache hit during scroll recycling.
    if (isListCard) {
      return (
        <Image
          source={source}
          recyclingKey={coverImageId ?? undefined}
          cachePolicy="memory-disk"
          contentFit="cover"
          allowDownscaling={false}
          enforceEarlyResizing
          alt="Image of the Highline"
          onError={handleError}
          style={StyleSheet.absoluteFill}
          transition={transition}
        />
      );
    }

    const imageProps = {
      source,
      recyclingKey: isShared ? undefined : coverImageId ?? undefined,
      cachePolicy: 'memory-disk',
      contentFit: 'cover',
      // Shared transitions resize this view every frame. Keep the decoded
      // bitmap instead of synchronously downscaling it for each new size.
      allowDownscaling: !isShared,
      enforceEarlyResizing: !isShared,
      alt: 'Image of the Highline',
      onLoad: needsLoadCallback ? handleLoad : undefined,
      onError: handleError,
      style: FULL_SIZE_STYLE,
      transition,
    } satisfies ImageProps;

    return (
      <View
        className={
          className
            ? cn(
                'bg-muted relative',
                // A shared photo takes its clip from the nearest clipping ancestor,
                // so leave that to the screen showing it.
                !isShared && 'overflow-hidden',
                className,
              )
            : undefined
        }
        style={
          className
            ? undefined
            : isShared
              ? styles.container
              : styles.clippedContainer
        }
      >
        {showLoadingIndicator && !loaded && (
          <View className="absolute inset-0 items-center justify-center">
            <LoadingDots dotSize={dotSize} />
          </View>
        )}
        {/* Only a shared photo needs an animated component. */}
        {sharedTransitionTag ? (
          <AnimatedImage
            {...imageProps}
            sharedTransitionTag={sharedTransitionTag}
            sharedTransitionStyle={coverPhotoTransition}
          />
        ) : (
          <Image {...imageProps} />
        )}
      </View>
    );
  },
);

HighlineImage.displayName = 'HighlineImage';

const LoadingDots: React.FC<{ dotSize?: 'default' | 'small' }> = ({
  dotSize,
}) => {
  const dotProgress = useSharedValue(0);

  useEffect(() => {
    dotProgress.value = withRepeat(
      withTiming(1, {
        duration: 2000,
        easing: Easing.inOut(Easing.cubic),
      }),
      -1,
      true,
    );
  }, [dotProgress]);

  const dotStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      dotProgress.value,
      [0, 0.1, 0.3, 0.7, 1],
      [1, 0.8, 0.5, 0.8, 1],
    ),
    transform: [
      {
        translateY: interpolate(dotProgress.value, [0, 1], [0, -12]),
      },
    ],
  }));

  const dotClassName = cn(
    'rounded-full bg-muted-foreground',
    dotSize === 'default' ? 'size-6' : 'size-3',
  );

  return (
    <View
      className={cn(
        'flex-row w-full h-full items-center justify-center opacity-70',
        dotSize === 'default' ? 'gap-3' : 'gap-2',
      )}
    >
      <Animated.View className={dotClassName} style={dotStyle} />
      <Animated.View className={dotClassName} style={dotStyle} />
      <Animated.View className={dotClassName} style={dotStyle} />
    </View>
  );
};
