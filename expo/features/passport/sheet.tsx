import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  clamp,
  useAnimatedStyle,
  useDerivedValue,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { PAGE_HEIGHT as H, PassportPage, PAGE_WIDTH as W } from './page';
import { peelGeometry } from './peel';
import type { Summary } from './summary';

type Props = {
  index: number;
  position: SharedValue<number>;
  grab: SharedValue<number>;
  reduced: boolean;
  active: boolean;
  nearby: boolean;
  data: Summary;
  name: string;
};

// Large enough to contain either half of the rotated sheet at every angle.
const reach = Math.ceil(Math.hypot(W, H / 2)) + 2;
const lift = 120;

const Lighting = memo(function Lighting({ crease }: { crease?: boolean }) {
  return (
    <Svg width="100%" height="100%">
      <Defs>
        <LinearGradient id="light" x1="0%" x2="100%" y1="0%" y2="0%">
          <Stop
            offset="0"
            stopColor={crease ? '#391221' : '#18050d'}
            stopOpacity={crease ? 0.47 : 0.42}
          />
          <Stop
            offset={crease ? 0.08 : 0.3}
            stopColor={crease ? '#391221' : '#240912'}
            stopOpacity={crease ? 0.17 : 0.16}
          />
          <Stop
            offset="0.45"
            stopColor={crease ? '#fff8eb' : '#240912'}
            stopOpacity={crease ? 0.42 : 0.12}
          />
          <Stop
            offset="1"
            stopColor={crease ? '#4c1415' : '#240912'}
            stopOpacity={0}
          />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#light)" />
    </Svg>
  );
});

export const Sheet = memo(function Sheet({
  index,
  position,
  grab,
  reduced,
  active,
  nearby,
  data,
  name,
}: Props) {
  const progress = useDerivedValue(() => clamp(position.get() - index, 0, 1));
  const fold = useDerivedValue(() =>
    peelGeometry(reduced ? 0 : progress.get(), grab.get(), W),
  );
  const visibility = useAnimatedStyle(() => {
    const delta = position.get() - index;
    return {
      opacity: reduced
        ? Number(Math.round(position.get()) === index)
        : Number(delta >= -1 && delta < 1),
    };
  });

  // Rotate the clipping rectangle about its right edge. The front undoes
  // that rotation, so the printed area stays perfectly still under the fold.
  const clip = useAnimatedStyle(() => {
    const { x, angle } = fold.get();
    return { transform: [{ translateX: x }, { rotateZ: angle + 'rad' }] };
  });
  const face = useAnimatedStyle(() => {
    const { x, angle } = fold.get();
    return {
      transform: [{ rotateZ: -angle + 'rad' }, { translateX: W / 2 - x }],
    };
  });
  // Mirror in crease coordinates, before undoing the clip transform.
  const reverse = useAnimatedStyle(() => {
    const { x, angle, strength } = fold.get();
    return {
      opacity: strength > 0.001 ? 1 : 0,
      transform: [
        { scaleX: -1 },
        { rotateZ: -angle + 'rad' },
        { translateX: W / 2 - x },
      ],
    };
  });
  const highlight = useAnimatedStyle(() => {
    const { x, angle, strength } = fold.get();
    return {
      opacity: strength,
      transform: [
        { translateX: x - W / 2 },
        { rotateZ: angle + 'rad' },
        { scaleX: strength },
      ],
    };
  });
  const shadow = useAnimatedStyle(() => {
    const { x, angle, strength } = fold.get();
    return {
      opacity: strength,
      transform: [
        { translateX: x },
        { rotateZ: angle + 'rad' },
        { scaleX: strength },
      ],
    };
  });
  const print = (
    <PassportPage position={position} index={index} name={name} data={data} />
  );
  return (
    <Animated.View
      style={[styles.leaf, { zIndex: 10 - index }, visibility]}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'yes' : 'no-hide-descendants'}
    >
      <View style={styles.shadowClip}>
        <Animated.View style={[styles.light, shadow]}>
          <Lighting />
        </Animated.View>
      </View>
      <Animated.View style={[styles.clip, clip]}>
        <Animated.View style={[styles.page, face]}>{print}</Animated.View>
        {nearby && !reduced && (
          <Animated.View
            style={[
              styles.page,
              styles.back,
              { backgroundColor: index === 0 ? '#770b21' : '#eee7d9' },
              reverse,
            ]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <View style={styles.reversePrint}>{print}</View>
            <Animated.View style={[styles.light, styles.crease, highlight]}>
              <Lighting crease />
            </Animated.View>
          </Animated.View>
        )}
      </Animated.View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  leaf: {
    position: 'absolute',
    left: 0,
    top: -lift,
    width: W,
    height: H + 2 * lift,
    overflow: 'hidden',
  },
  shadowClip: {
    position: 'absolute',
    top: lift,
    width: W,
    height: H,
    borderRadius: 12,
    overflow: 'hidden',
  },
  clip: {
    position: 'absolute',
    left: -reach,
    top: lift + H / 2 - reach,
    width: reach,
    height: reach * 2,
    overflow: 'hidden',
    transformOrigin: 'right center',
  },
  page: {
    position: 'absolute',
    left: reach - W / 2,
    top: reach - H / 2,
    width: W,
    height: H,
  },
  back: {
    borderRadius: 12,
    overflow: 'hidden',
    boxShadow: '0px 6px 18px rgba(36,5,17,.28)',
  },
  reversePrint: { opacity: 0.105 },
  light: {
    position: 'absolute',
    top: H / 2 - reach,
    left: 0,
    width: 60,
    height: reach * 2,
    transformOrigin: 'left center',
  },
  crease: { left: W / 2, width: 95 },
});
