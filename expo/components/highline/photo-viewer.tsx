import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { ImageOffIcon, XIcon } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  clamp,
  Easing,
  interpolate,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDecay,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { cn } from '~/lib/utils';

import {
  coverPhotoTransition,
  knownAspectRatio,
} from '~/components/highline/photo-transition';
import { BlurView } from '~/components/ui/backdrop';
import { Icon } from '~/components/ui/icon';
import { Text } from '~/components/ui/text';

const AnimatedImage = Animated.createAnimatedComponent(Image);

const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;
/** Past either of these, letting go of an unzoomed photo closes the viewer. */
const DISMISS_DISTANCE = 120;
const DISMISS_VELOCITY = 800;
/** Past either of these, letting go of a sideways drag turns the page. */
const PAGE_DISTANCE_SHARE = 0.2;
const PAGE_VELOCITY = 500;
/** Movement before a drag of the unzoomed photo picks paging or dismissal. */
const DIRECTION_SLOP = 12;
const CLOSE_BUTTON_SIZE = 44;

const SETTLE = {
  duration: 400,
  dampingRatio: 1,
  reduceMotion: ReduceMotion.System,
};
const SNAP_BACK = {
  duration: 400,
  dampingRatio: 0.8,
  reduceMotion: ReduceMotion.System,
};
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

/** Past the photo's edge, a drag resists instead of stopping dead. */
const rubberBand = (value: number, bound: number) => {
  'worklet';
  const overshoot = Math.abs(value) - bound;
  if (overshoot <= 0) return value;
  return Math.sign(value) * (bound + overshoot * 0.35);
};

export type ViewerPhoto = {
  /** Stable id; also the full image's cache key. */
  key: string;
  /** Full-size image, loaded once its page is shown. */
  uri: string;
  /** Small image shown until the full one has loaded. */
  previewUri?: string;
  /** Names the photo in the page selector and for screen readers. */
  label?: string;
  /** Where the photo comes from, shown under it. */
  caption?: string;
  note?: string | null;
  /** Shown under the caption, e.g. that a photo is historical. */
  footnote?: string;
  /** Moves this photo between the opening screen and the viewer. */
  sharedTransitionTag?: string;
};

type PageStatus = 'loading' | 'loaded' | 'error';

/**
 * One photo's frame. Zoom and dismissal apply only while it is the current
 * page; every other page is told so explicitly, since a view keeps the last
 * transform an animated style gave it once that style is gone.
 */
function PageFrame({
  index,
  page,
  scale,
  translateX,
  translateY,
  dismissY,
  dismissProgress,
  reducedMotion,
  label,
  size,
  children,
}: {
  index: number;
  page: SharedValue<number>;
  scale: SharedValue<number>;
  translateX: SharedValue<number>;
  translateY: SharedValue<number>;
  dismissY: SharedValue<number>;
  dismissProgress: (y: number) => number;
  reducedMotion: boolean;
  label: string | undefined;
  size: { width: number; height: number };
  children: React.ReactNode;
}) {
  const style = useAnimatedStyle(() => {
    if (page.get() !== index) {
      return {
        transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }],
      };
    }
    return {
      transform: [
        { translateX: translateX.get() },
        { translateY: translateY.get() + dismissY.get() },
        {
          scale:
            scale.get() *
            (reducedMotion
              ? 1
              : interpolate(
                  dismissProgress(dismissY.get()),
                  [0, 1],
                  [1, 0.85],
                )),
        },
      ],
    };
  });

  return (
    <Animated.View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={[{ width: size.width, height: size.height }, style]}
    >
      {children}
    </Animated.View>
  );
}

/**
 * Full-screen photos with each one fitted (never cropped). Swipe sideways
 * between photos, pinch or double-tap to zoom, drag to look around while
 * zoomed, and drag the unzoomed photo up or down to close. A single tap
 * hides the controls.
 *
 * Every transform lives in shared values, so gestures never re-render React.
 *
 * A photo's `sharedTransitionTag` moves it between the screen that opened it
 * and the viewer, as long as it is still the photo on screen. Gestures
 * transform its parent, so the two never fight over the same view.
 */
export const PhotoViewer: React.FC<{
  photos: ViewerPhoto[];
  initialIndex?: number;
  title?: string;
  onClose: () => void;
}> = ({ photos, initialIndex = 0, title, onClose }) => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const count = photos.length;
  const startIndex = clamp(initialIndex, 0, Math.max(0, count - 1));

  const [index, setIndex] = useState(startIndex);
  // Full images load only once their page is shown.
  const [shownPages, setShownPages] = useState(() => new Set([startIndex]));
  // Known up front when the opening screen already showed the photo, so it
  // mounts at the size the shared transition lands on.
  const [aspectRatios, setAspectRatios] = useState<
    Record<string, number | null>
  >(() =>
    Object.fromEntries(photos.map((p) => [p.key, knownAspectRatio(p.key)])),
  );
  const [statuses, setStatuses] = useState<Record<string, PageStatus>>({});
  const [chromeVisible, setChromeVisible] = useState(true);

  // The close button, a swipe and the escape gesture can race each other;
  // only the first may navigate back, or it would pop the highline too.
  const closed = useRef(false);
  const imageRef = useRef<Image>(null);
  const close = () => {
    if (closed.current) return;
    closed.current = true;
    // On the way back the photo resizes every frame, and expo-image would
    // reload and downscale it each time. Keep the bitmap it already has.
    void imageRef.current?.lockResourceAsync();
    onClose();
  };

  /** Size of a photo when fitted inside the screen at scale 1. */
  const fittedSize = (aspectRatio: number | null | undefined) =>
    !aspectRatio
      ? { width, height }
      : width / height > aspectRatio
        ? { width: height * aspectRatio, height }
        : { width, height: width / aspectRatio };

  const current = photos[index];
  const fitted = fittedSize(aspectRatios[current.key]);
  // Only the photo that opened the viewer flies back to where it came from.
  const transitionTag =
    index === startIndex ? current.sharedTransitionTag : undefined;

  const scale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  /** Vertical drag of the unzoomed photo, toward dismissal. */
  const dismissY = useSharedValue(0);
  const dismissing = useSharedValue(false);
  const pinching = useSharedValue(false);
  const pinchStart = useSharedValue({
    scale: 1,
    x: 0,
    y: 0,
    focalX: 0,
    focalY: 0,
  });
  const panMode = useSharedValue<'pending' | 'pan' | 'dismiss' | 'page'>(
    'dismiss',
  );
  const panStart = useSharedValue({ x: 0, y: 0, dismissY: 0 });
  const page = useSharedValue(startIndex);
  /** Horizontal offset of the row of photos; -page * width at rest. */
  const stripX = useSharedValue(-startIndex * width);

  const toggleChrome = () => setChromeVisible((visible) => !visible);

  const showPage = (next: number) => {
    setIndex(next);
    setShownPages((pages) =>
      pages.has(next) ? pages : new Set(pages).add(next),
    );
  };

  // Keep the row aligned when the window resizes (rotation, split view).
  const [laidOutWidth, setLaidOutWidth] = useState(width);
  if (laidOutWidth !== width) {
    setLaidOutWidth(width);
    stripX.set(-page.get() * width);
  }

  /** How far the photo can move from center before showing past its edge. */
  const bounds = (s: number) => {
    'worklet';
    return {
      x: Math.max(0, (fitted.width * s - width) / 2),
      y: Math.max(0, (fitted.height * s - height) / 2),
    };
  };

  const settle = () => {
    'worklet';
    const s = clamp(scale.get(), 1, MAX_SCALE);
    const b = bounds(s);
    scale.set(withSpring(s, SETTLE));
    translateX.set(withSpring(clamp(translateX.get(), -b.x, b.x), SETTLE));
    translateY.set(withSpring(clamp(translateY.get(), -b.y, b.y), SETTLE));
  };

  const stopMotion = () => {
    'worklet';
    cancelAnimation(scale);
    cancelAnimation(translateX);
    cancelAnimation(translateY);
    cancelAnimation(dismissY);
    cancelAnimation(stripX);
  };

  /** Turn to `target` (or back to the current page) at the given speed. */
  const goToPage = (target: number, velocity = 0) => {
    'worklet';
    stripX.set(withSpring(-target * width, { ...SETTLE, velocity }));
    if (target !== page.get()) {
      page.set(target);
      scale.set(1);
      translateX.set(0);
      translateY.set(0);
      scheduleOnRN(showPage, target);
    }
  };

  const pinch = Gesture.Pinch()
    .onStart((e) => {
      if (dismissing.get()) return;
      stopMotion();
      pinching.set(true);
      // A pinch takes over a drag that was heading for dismissal or paging.
      if (panMode.get() !== 'pan') {
        panMode.set('pan');
        dismissY.set(withSpring(0, SETTLE));
        stripX.set(withSpring(-page.get() * width, SETTLE));
      }
      pinchStart.set({
        scale: scale.get(),
        x: translateX.get(),
        y: translateY.get(),
        focalX: e.focalX - width / 2,
        focalY: e.focalY - height / 2,
      });
    })
    .onUpdate((e) => {
      if (dismissing.get()) return;
      const start = pinchStart.get();
      const s = clamp(start.scale * e.scale, 0.8, MAX_SCALE);
      const ratio = s / start.scale;
      // Keep the point that was under the fingers under the fingers.
      translateX.set(e.focalX - width / 2 - (start.focalX - start.x) * ratio);
      translateY.set(e.focalY - height / 2 - (start.focalY - start.y) * ratio);
      scale.set(s);
    })
    .onFinalize(() => {
      if (pinching.get() && !dismissing.get()) settle();
      pinching.set(false);
    });

  const pan = Gesture.Pan()
    .maxPointers(1)
    .onStart(() => {
      if (dismissing.get() || pinching.get()) return;
      stopMotion();
      // Zoomed in, a drag looks around; otherwise its direction decides.
      panMode.set(scale.get() > 1.01 ? 'pan' : 'pending');
      // Start from wherever an interrupted animation left things.
      panStart.set({
        x: translateX.get(),
        y: translateY.get(),
        dismissY: dismissY.get(),
      });
    })
    .onUpdate((e) => {
      if (dismissing.get() || pinching.get()) return;
      const start = panStart.get();
      if (panMode.get() === 'pending') {
        const dx = Math.abs(e.translationX);
        const dy = Math.abs(e.translationY);
        if (Math.max(dx, dy) < DIRECTION_SLOP) return;
        panMode.set(dx > dy && count > 1 ? 'page' : 'dismiss');
      }
      if (panMode.get() === 'dismiss') {
        dismissY.set(start.dismissY + e.translationY);
        return;
      }
      if (panMode.get() === 'page') {
        const atEdge =
          (page.get() === 0 && e.translationX > 0) ||
          (page.get() === count - 1 && e.translationX < 0);
        stripX.set(-page.get() * width + e.translationX * (atEdge ? 0.35 : 1));
        return;
      }
      const b = bounds(scale.get());
      translateX.set(rubberBand(start.x + e.translationX, b.x));
      translateY.set(rubberBand(start.y + e.translationY, b.y));
    })
    .onEnd((e, success) => {
      if (!success || dismissing.get() || pinching.get()) return;
      const mode = panMode.get();
      if (mode === 'pending') return;
      if (mode === 'page') {
        const turned =
          Math.abs(e.translationX) > width * PAGE_DISTANCE_SHARE ||
          Math.abs(e.velocityX) > PAGE_VELOCITY;
        const direction = turned
          ? -Math.sign(e.translationX || e.velocityX)
          : 0;
        goToPage(clamp(page.get() + direction, 0, count - 1), e.velocityX);
        return;
      }
      if (mode === 'dismiss') {
        const y = dismissY.get();
        const flung =
          Math.abs(y) > 20 &&
          Math.abs(e.velocityY) > DISMISS_VELOCITY &&
          Math.sign(e.velocityY) === Math.sign(y);
        if (Math.abs(y) > DISMISS_DISTANCE || flung) {
          dismissing.set(true);
          // The shared transition carries the photo back from where the
          // finger left it.
          if (transitionTag && !reducedMotion) {
            scheduleOnRN(close);
            return;
          }
          dismissY.set(
            withTiming(
              Math.sign(y || e.velocityY) * height,
              {
                duration: 200,
                easing: EASE_OUT,
                reduceMotion: ReduceMotion.System,
              },
              (finished) => {
                if (finished) scheduleOnRN(close);
              },
            ),
          );
        } else {
          dismissY.set(withSpring(0, { ...SNAP_BACK, velocity: e.velocityY }));
        }
        return;
      }
      // Glide to a stop inside the photo, or spring back if dragged past it.
      const b = bounds(scale.get());
      const x = translateX.get();
      const y = translateY.get();
      translateX.set(
        Math.abs(x) > b.x
          ? withSpring(clamp(x, -b.x, b.x), {
              ...SNAP_BACK,
              velocity: e.velocityX,
            })
          : withDecay({
              velocity: e.velocityX,
              clamp: [-b.x, b.x],
              reduceMotion: ReduceMotion.System,
            }),
      );
      translateY.set(
        Math.abs(y) > b.y
          ? withSpring(clamp(y, -b.y, b.y), {
              ...SNAP_BACK,
              velocity: e.velocityY,
            })
          : withDecay({
              velocity: e.velocityY,
              clamp: [-b.y, b.y],
              reduceMotion: ReduceMotion.System,
            }),
      );
    })
    .onFinalize((_e, success) => {
      if (!success && !pinching.get() && !dismissing.get()) {
        dismissY.set(withSpring(0, SNAP_BACK));
        stripX.set(withSpring(-page.get() * width, SNAP_BACK));
        settle();
      }
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd((e, success) => {
      if (!success || dismissing.get()) return;
      if (scale.get() > 1.01) {
        scale.set(withSpring(1, SETTLE));
        translateX.set(withSpring(0, SETTLE));
        translateY.set(withSpring(0, SETTLE));
        return;
      }
      // Zoom in on the tapped point.
      const b = bounds(DOUBLE_TAP_SCALE);
      const x = -(e.x - width / 2) * (DOUBLE_TAP_SCALE - 1);
      const y = -(e.y - height / 2) * (DOUBLE_TAP_SCALE - 1);
      scale.set(withSpring(DOUBLE_TAP_SCALE, SETTLE));
      translateX.set(withSpring(clamp(x, -b.x, b.x), SETTLE));
      translateY.set(withSpring(clamp(y, -b.y, b.y), SETTLE));
    });

  const singleTap = Gesture.Tap().onEnd((_e, success) => {
    if (success && !dismissing.get()) scheduleOnRN(toggleChrome);
  });

  const gesture = Gesture.Race(
    Gesture.Simultaneous(pinch, pan),
    Gesture.Exclusive(doubleTap, singleTap),
  );

  /**
   * 0 at rest, 1 once the photo is dragged most of the way off screen. Takes
   * the drag as an argument: an animated style only updates for the shared
   * values it reads itself, not ones read inside a function it calls.
   */
  const dismissProgress = (y: number) => {
    'worklet';
    return Math.min(Math.abs(y) / (height * 0.6), 1);
  };

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: 1 - dismissProgress(dismissY.get()),
  }));

  const stripStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: stripX.get() }],
  }));

  const chromeStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      dismissProgress(dismissY.get()),
      [0, 0.3],
      [1, 0],
      'clamp',
    ),
  }));

  /** A tap on the page selector: jump straight to that photo, unzoomed. */
  const selectPage = (target: number) => {
    if (target === index) return;
    cancelAnimation(stripX);
    stripX.set(withSpring(-target * width, SETTLE));
    page.set(target);
    scale.set(1);
    translateX.set(0);
    translateY.set(0);
    showPage(target);
  };

  const hasCaption = !!(
    current.caption ||
    current.note ||
    current.footnote ||
    count > 1
  );

  return (
    <View
      className="flex-1"
      accessibilityViewIsModal
      onAccessibilityEscape={close}
    >
      <StatusBar
        style="light"
        hidden={!chromeVisible}
        animated={!reducedMotion}
      />

      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: '#000' },
          backdropStyle,
        ]}
      />

      <GestureDetector gesture={gesture}>
        <View className="flex-1 overflow-hidden">
          <Animated.View
            style={[
              { flexDirection: 'row', width: width * count, height },
              stripStyle,
            ]}
          >
            {photos.map((photo, i) => {
              const isCurrent = i === index;
              const size = fittedSize(aspectRatios[photo.key]);
              const status = statuses[photo.key] ?? 'loading';
              const showFull = shownPages.has(i) || !photo.previewUri;
              const setStatus = (next: PageStatus) =>
                setStatuses((all) => ({ ...all, [photo.key]: next }));
              return (
                <View
                  key={photo.key}
                  style={{ width, height }}
                  className="items-center justify-center"
                >
                  {status === 'error' ? (
                    <View className="items-center gap-3 px-8">
                      <Icon
                        as={ImageOffIcon}
                        className="size-10 text-white/70"
                      />
                      <Text className="text-center text-base text-white/70">
                        {t('app.highline.photo.error')}
                      </Text>
                    </View>
                  ) : (
                    <PageFrame
                      index={i}
                      page={page}
                      scale={scale}
                      translateX={translateX}
                      translateY={translateY}
                      dismissY={dismissY}
                      dismissProgress={dismissProgress}
                      reducedMotion={reducedMotion}
                      label={
                        photo.label ??
                        (title
                          ? t('app.highline.photo.label', { name: title })
                          : undefined)
                      }
                      size={size}
                    >
                      <AnimatedImage
                        ref={isCurrent ? imageRef : undefined}
                        sharedTransitionTag={
                          isCurrent ? transitionTag : undefined
                        }
                        sharedTransitionStyle={coverPhotoTransition}
                        source={
                          showFull
                            ? { uri: photo.uri, cacheKey: photo.key }
                            : { uri: photo.previewUri }
                        }
                        placeholder={
                          showFull && photo.previewUri
                            ? { uri: photo.previewUri }
                            : undefined
                        }
                        cachePolicy="memory-disk"
                        allowDownscaling={false}
                        // The fitted frame has the photo's own aspect ratio,
                        // so cover shows all of it and matches the cover
                        // photo while moving.
                        contentFit={
                          aspectRatios[photo.key] ? 'cover' : 'contain'
                        }
                        style={{ width: '100%', height: '100%' }}
                        onLoad={(e) => {
                          const ratio = e.source.width / e.source.height;
                          setAspectRatios((all) =>
                            all[photo.key] === ratio
                              ? all
                              : { ...all, [photo.key]: ratio },
                          );
                          setStatus('loaded');
                        }}
                        onError={() => setStatus('error')}
                      />
                    </PageFrame>
                  )}
                  {status === 'loading' && (
                    <ActivityIndicator
                      color="#fff"
                      style={StyleSheet.absoluteFill}
                    />
                  )}
                </View>
              );
            })}
          </Animated.View>
        </View>
      </GestureDetector>

      {chromeVisible && (
        <Animated.View
          pointerEvents="box-none"
          className="absolute left-0 right-0 flex-row items-center gap-3"
          style={[
            {
              top: insets.top + 8,
              paddingLeft: insets.left + 16,
              paddingRight: insets.right + 16,
            },
            chromeStyle,
          ]}
        >
          <BlurView
            intensity={60}
            tint="systemThinMaterialDark"
            cornerRadius={CLOSE_BUTTON_SIZE / 2}
            style={{ width: CLOSE_BUTTON_SIZE, height: CLOSE_BUTTON_SIZE }}
          >
            <TouchableOpacity
              onPress={close}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('app.highline.photo.close')}
              className="flex-1 items-center justify-center"
            >
              <Icon as={XIcon} className="size-6 text-white" />
            </TouchableOpacity>
          </BlurView>
          {title ? (
            <Text
              numberOfLines={1}
              className="flex-1 text-base font-semibold text-white"
            >
              {title}
            </Text>
          ) : null}
        </Animated.View>
      )}

      {chromeVisible && hasCaption && (
        <Animated.View
          pointerEvents="box-none"
          className="absolute bottom-0 left-0 right-0 gap-3 bg-black/55 pt-3"
          style={[
            {
              paddingBottom: insets.bottom + 12,
              paddingLeft: insets.left + 16,
              paddingRight: insets.right + 16,
            },
            chromeStyle,
          ]}
        >
          {count > 1 ? (
            <View accessibilityRole="tablist" className="flex-row gap-2">
              {photos.map((photo, i) => (
                <Pressable
                  key={photo.key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: i === index }}
                  onPress={() => selectPage(i)}
                  hitSlop={6}
                  className={cn(
                    'rounded-full px-3 py-1.5',
                    i === index ? 'bg-white' : 'bg-white/15',
                  )}
                >
                  <Text
                    className={cn(
                      'text-sm font-semibold',
                      i === index ? 'text-zinc-900' : 'text-white',
                    )}
                  >
                    {photo.label ?? String(i + 1)}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {current.caption || current.note || current.footnote ? (
            <View className="gap-1">
              {current.caption ? (
                <Text className="text-sm font-medium text-white">
                  {current.caption}
                </Text>
              ) : null}
              {current.note ? (
                <Text className="text-sm text-white/90">{current.note}</Text>
              ) : null}
              {current.footnote ? (
                <Text className="text-xs text-white/70">
                  {current.footnote}
                </Text>
              ) : null}
            </View>
          ) : null}
        </Animated.View>
      )}
    </View>
  );
};
