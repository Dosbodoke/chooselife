import { useIsFocused } from 'expo-router';
import { ChevronLeft, Pause, Play, X } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import {
  AccessibilityInfo,
  AppState,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  clamp,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

import { useI18n } from '~/context/i18n';
import { useMountEffect } from '~/hooks/use-mount-effect';

import { Desk, ink, paper, wine } from './artwork';
import { PAGE_HEIGHT, PAGE_WIDTH } from './page';
import { peelEase } from './peel';
import { Sheet } from './sheet';
import { landingPage, type Summary } from './summary';

const LAST = 7;
const PAGES = Array.from({ length: LAST + 1 }, (_, i) => i);
const DURATION = 8500;

function Segment({
  index,
  page,
  elapsed,
}: {
  index: number;
  page: SharedValue<number>;
  elapsed: SharedValue<number>;
}) {
  const progress = useAnimatedStyle(() => ({
    transform: [
      {
        scaleX:
          index < page.get()
            ? 1
            : index > page.get()
              ? 0
              : index === 0 || index === LAST
                ? 1
                : elapsed.get() / DURATION,
      },
    ],
  }));
  return (
    <View style={styles.track}>
      <Animated.View style={[styles.fill, progress]} />
    </View>
  );
}

export function PassportStory({
  data,
  name,
  close,
}: {
  data: Summary;
  name: string;
  close: () => void;
}) {
  const pt = useI18n().locale === 'pt';
  const { width, height } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const scale = Math.max(
    0.1,
    Math.min(
      (width - 54) / PAGE_WIDTH,
      (height - top - bottom - 174) / PAGE_HEIGHT,
      1.24,
    ),
  );
  const bookWidth = PAGE_WIDTH * scale;
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState(reduced);
  const [index, setIndex] = useState(0);
  const page = useSharedValue(0);
  const position = useSharedValue(0);
  const elapsed = useSharedValue(0);
  const holding = useSharedValue(false);
  const origin = useSharedValue(0);
  const downX = useSharedValue(0);
  const grab = useSharedValue(0.88);
  const bookHeight = PAGE_HEIGHT * scale;
  const foreground = useSharedValue(AppState.currentState === 'active');

  useMountEffect(() => {
    const app = AppState.addEventListener('change', (s) =>
      foreground.set(s === 'active'),
    );
    const reader = AccessibilityInfo.addEventListener(
      'screenReaderChanged',
      (enabled) => {
        if (enabled) setPaused(true);
      },
    );
    void AccessibilityInfo.isScreenReaderEnabled().then((enabled) => {
      if (enabled) setPaused(true);
    });
    return () => {
      app.remove();
      reader.remove();
    };
  });

  const settle = useCallback(
    (next: number, velocity = 0, drag = false) => {
      'worklet';
      const target = clamp(next, 0, LAST);
      const previous = page.get();
      if (!drag && position.get() === previous) grab.set(0.88);
      if (target !== previous) {
        elapsed.set(0);
        page.set(target);
        scheduleOnRN(setIndex, target);
      }
      if (reduced || Math.abs(target - position.get()) > 1.1) {
        position.set(target);
      } else if (drag) {
        position.set(
          withSpring(target, {
            velocity,
            stiffness: 260,
            damping: 31,
            mass: 1,
            overshootClamping: true,
          }),
        );
      } else {
        position.set(
          withTiming(target, {
            duration: 550,
            easing: peelEase,
          }),
        );
      }
    },
    [elapsed, grab, page, position, reduced],
  );

  useFrameCallback(
    useCallback(
      ({ timeSincePreviousFrame }) => {
        'worklet';
        const current = page.get();
        if (
          !focused ||
          paused ||
          !foreground.get() ||
          holding.get() ||
          current === 0 ||
          current === LAST ||
          position.get() !== current
        )
          return;
        const next = elapsed.get() + Math.min(timeSincePreviousFrame ?? 0, 64);
        if (next >= DURATION) settle(current + 1);
        else elapsed.set(next);
      },
      [elapsed, focused, foreground, holding, page, paused, position, settle],
    ),
  );

  const swipe = Gesture.Pan()
    .activeOffsetX([-6, 6])
    .failOffsetY([-18, 18])
    .onBegin((e) => {
      downX.set(e.absoluteX);
      if (position.get() === page.get())
        grab.set(clamp(e.y / bookHeight, 0.04, 0.96));
      holding.set(true);
    })
    .onStart(() => {
      cancelAnimation(position);
      origin.set(position.get());
    })
    .onUpdate((e) => {
      const start = page.get();
      const raw = origin.get() - (e.absoluteX - downX.get()) / bookWidth;
      position.set(
        clamp(raw, Math.max(0, start - 1), Math.min(LAST, start + 1)),
      );
    })
    .onEnd((e, success) => {
      const release = origin.get() - (e.absoluteX - downX.get()) / bookWidth;
      const v = clamp(-e.velocityX / bookWidth, -4, 4);
      const target = success
        ? landingPage(page.get(), release, v, LAST)
        : page.get();
      settle(target, v, true);
    })
    .onFinalize(() => {
      holding.set(false);
    });
  const tap = Gesture.Tap()
    .maxDuration(260)
    .onEnd((e, success) => {
      if (!success) return;
      const current = page.get();
      settle(current + (e.x < bookWidth * 0.32 ? -1 : 1));
    });
  const advance = () => scheduleOnUI(settle, index === LAST ? 0 : index + 1);
  const previous = () => scheduleOnUI(settle, index - 1);
  const action =
    index === 0
      ? pt
        ? 'Abrir passaporte'
        : 'Open passport'
      : index === LAST
        ? pt
          ? 'Rever passaporte'
          : 'Replay passport'
        : pt
          ? 'Virar página'
          : 'Turn page';
  return (
    <View
      style={[
        styles.root,
        { paddingTop: top + 10, paddingBottom: bottom + 12 },
      ]}
    >
      <View style={StyleSheet.absoluteFill}>
        <Desk />
      </View>
      <View style={styles.progress}>
        {PAGES.map((i) => (
          <Segment key={i} index={i} page={page} elapsed={elapsed} />
        ))}
      </View>
      <View style={styles.header}>
        <Text style={styles.meta}>CHOOSELIFE / {data.year}</Text>
        <Text style={styles.meta}>0{index + 1} / 08</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            paused ? (pt ? 'Retomar' : 'Resume') : pt ? 'Pausar' : 'Pause'
          }
          onPress={() => setPaused(!paused)}
          style={styles.icon}
        >
          {paused ? (
            <Play color="white" size={18} />
          ) : (
            <Pause color="white" size={18} />
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={pt ? 'Fechar' : 'Close'}
          onPress={close}
          style={styles.icon}
        >
          <X color="white" size={23} />
        </Pressable>
      </View>
      <View style={styles.center}>
        <GestureDetector gesture={Gesture.Race(swipe, tap)}>
          <View
            style={{ width: bookWidth, height: PAGE_HEIGHT * scale }}
            collapsable={false}
          >
            <View
              pointerEvents="none"
              style={[styles.book, { transform: [{ scale }] }]}
            >
              <View style={styles.binding} />
              <View style={styles.edges} />
              {PAGES.map((i) => (
                <Sheet
                  key={i}
                  index={i}
                  active={index === i}
                  nearby={Math.abs(index - i) <= 1}
                  grab={grab}
                  name={name}
                  data={data}
                  position={position}
                  reduced={reduced}
                />
              ))}
            </View>
          </View>
        </GestureDetector>
      </View>
      <View style={styles.actions}>
        {index > 0 && (
          <Pressable
            onPress={previous}
            accessibilityRole="button"
            accessibilityLabel={pt ? 'Página anterior' : 'Previous page'}
            style={styles.back}
          >
            <ChevronLeft color="white" />
          </Pressable>
        )}
        <Pressable
          onPress={advance}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.button,
            pressed && { opacity: 0.8, transform: [{ scale: 0.97 }] },
          ]}
        >
          <Text style={styles.label}>{action}</Text>
        </Pressable>
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#427551' },
  progress: { flexDirection: 'row', gap: 4, marginHorizontal: 22 },
  track: {
    height: 3,
    borderRadius: 2,
    backgroundColor: '#ffffff55',
    flex: 1,
    overflow: 'hidden',
  },
  fill: { flex: 1, backgroundColor: 'white', transformOrigin: 'left center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 22,
    paddingRight: 10,
    marginTop: 6,
  },
  meta: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    color: 'white',
    marginRight: 'auto',
    fontVariant: ['tabular-nums'],
  },
  icon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  book: { width: PAGE_WIDTH, height: PAGE_HEIGHT, transformOrigin: 'top left' },
  binding: {
    position: 'absolute',
    left: -3,
    right: -3,
    top: 6,
    bottom: -10,
    borderRadius: 14,
    backgroundColor: wine,
    boxShadow: '2px 13px 22px rgba(15, 25, 18, .42)',
  },
  edges: {
    ...StyleSheet.absoluteFill,
    top: 4,
    bottom: -6,
    backgroundColor: paper,
    borderRadius: 12,
  },
  actions: { alignItems: 'center', justifyContent: 'center', height: 64 },
  back: {
    position: 'absolute',
    left: 16,
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#14251c88',
  },
  button: {
    minWidth: 206,
    minHeight: 50,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ink,
    paddingHorizontal: 16,
  },
  label: { color: 'white', fontWeight: '700', fontSize: 15 },
});
