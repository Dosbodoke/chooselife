import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { ImageOffIcon, XIcon } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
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
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { BlurView } from '~/components/ui/backdrop';
import { Icon } from '~/components/ui/icon';
import { Text } from '~/components/ui/text';

const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;
/** Past either of these, letting go of an unzoomed photo closes the viewer. */
const DISMISS_DISTANCE = 120;
const DISMISS_VELOCITY = 800;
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

/**
 * Full-screen photo with the whole image fitted (never cropped). Pinch or
 * double-tap to zoom, drag to look around while zoomed, and drag the unzoomed
 * photo up or down to close. A single tap hides the controls.
 *
 * Every transform lives in shared values, so gestures never re-render React.
 */
export const PhotoViewer: React.FC<{
  uri: string;
  cacheKey?: string;
  title?: string;
  onClose: () => void;
}> = ({ uri, cacheKey, title, onClose }) => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const [aspectRatio, setAspectRatio] = useState<number | null>(null);
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>(
    'loading',
  );
  const [chromeVisible, setChromeVisible] = useState(true);

  // The close button, a swipe and the escape gesture can race each other;
  // only the first may navigate back, or it would pop the highline too.
  const closed = useRef(false);
  const close = () => {
    if (closed.current) return;
    closed.current = true;
    onClose();
  };

  // Size of the photo when fitted inside the screen at scale 1.
  const fitted =
    aspectRatio === null
      ? { width, height }
      : width / height > aspectRatio
        ? { width: height * aspectRatio, height }
        : { width, height: width / aspectRatio };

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
  const panMode = useSharedValue<'pan' | 'dismiss'>('dismiss');
  const panStart = useSharedValue({ x: 0, y: 0, dismissY: 0 });

  const toggleChrome = () => setChromeVisible((visible) => !visible);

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
  };

  const pinch = Gesture.Pinch()
    .onStart((e) => {
      if (dismissing.get()) return;
      stopMotion();
      pinching.set(true);
      // A pinch takes over a drag that was heading for dismissal.
      if (panMode.get() === 'dismiss') {
        panMode.set('pan');
        dismissY.set(withSpring(0, SETTLE));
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
      panMode.set(scale.get() > 1.01 || pinching.get() ? 'pan' : 'dismiss');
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
      if (panMode.get() === 'dismiss') {
        dismissY.set(start.dismissY + e.translationY);
        return;
      }
      const b = bounds(scale.get());
      translateX.set(rubberBand(start.x + e.translationX, b.x));
      translateY.set(rubberBand(start.y + e.translationY, b.y));
    })
    .onEnd((e, success) => {
      if (!success || dismissing.get() || pinching.get()) return;
      if (panMode.get() === 'dismiss') {
        const y = dismissY.get();
        const flung =
          Math.abs(y) > 20 &&
          Math.abs(e.velocityY) > DISMISS_VELOCITY &&
          Math.sign(e.velocityY) === Math.sign(y);
        if (Math.abs(y) > DISMISS_DISTANCE || flung) {
          dismissing.set(true);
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

  /** 0 at rest, 1 once the photo is dragged most of the way off screen. */
  const dismissProgress = () => {
    'worklet';
    return Math.min(Math.abs(dismissY.get()) / (height * 0.6), 1);
  };

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: 1 - dismissProgress(),
  }));

  const photoStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.get() },
      { translateY: translateY.get() + dismissY.get() },
      {
        scale:
          scale.get() *
          (reducedMotion
            ? 1
            : interpolate(dismissProgress(), [0, 1], [1, 0.85])),
      },
    ],
  }));

  const chromeStyle = useAnimatedStyle(() => ({
    opacity: interpolate(dismissProgress(), [0, 0.3], [1, 0], 'clamp'),
  }));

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
        <View className="flex-1 items-center justify-center">
          {status === 'error' ? (
            <View className="items-center gap-3 px-8">
              <Icon as={ImageOffIcon} className="size-10 text-white/70" />
              <Text className="text-center text-base text-white/70">
                {t('app.highline.photo.error')}
              </Text>
            </View>
          ) : (
            <Animated.View
              accessible
              accessibilityRole="image"
              accessibilityLabel={
                title
                  ? t('app.highline.photo.label', { name: title })
                  : undefined
              }
              style={[
                { width: fitted.width, height: fitted.height },
                photoStyle,
              ]}
            >
              <Image
                source={{ uri, cacheKey }}
                cachePolicy="memory-disk"
                contentFit="contain"
                style={{ width: '100%', height: '100%' }}
                onLoad={(e) => {
                  setAspectRatio(e.source.width / e.source.height);
                  setStatus('loaded');
                }}
                onError={() => setStatus('error')}
              />
            </Animated.View>
          )}
          {status === 'loading' && (
            <ActivityIndicator color="#fff" style={StyleSheet.absoluteFill} />
          )}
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
    </View>
  );
};
