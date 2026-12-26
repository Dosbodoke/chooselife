import appIcon from '~/assets/icons/adaptive-icon.png';
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, {
  Defs,
  G,
  LinearGradient,
  Path,
  Pattern,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

import { getR2PublicUrl } from '~/lib/r2';

export const wine = '#8B071F',
  ink = '#270F18',
  paper = '#F8F2E8',
  white = '#FFF9F0',
  coral = '#FF5A5F',
  red = '#CF202B';

export function Mark({
  x,
  y,
  w,
  color,
}: {
  x: number;
  y: number;
  w: number;
  color: string;
}) {
  // The adaptive icon includes Android's safe area around the wordmark.
  const size = (w * 1024) / 351;
  return (
    <Image
      source={appIcon}
      tintColor={color}
      style={{
        position: 'absolute',
        width: size,
        height: size,
        left: x - (size * 339) / 1024,
        top: y - (size * 296) / 1024,
      }}
    />
  );
}

export function Walker({
  width = 326,
  color = coral,
}: {
  width?: number;
  color?: string;
}) {
  return (
    <Svg width={width} height={(width * 300) / 326} viewBox="0 0 326 300">
      <G transform="translate(-374 -158) scale(.8)" fill={color}>
        <Path d="M582 244 L585 237 Q590 234 596 238 L602 248 L622 259 Q644 272 659 278 L671 279 L672 266 L661 268 L658 265 L669 258 L674 246 Q684 235 698 242 L709 244 Q712 249 705 257 L709 269 L713 279 Q724 284 736 270 L744 252 L744 246 L748 242 L749 249 L754 240 L757 241 L760 244 L757 253 L752 257 Q749 284 733 296 L723 304 L718 325 L716 347 L720 361 L724 365 L725 380 L721 377 L717 393 L709 408 L700 416 L698 436 L708 446 L731 476 L743 482 Q748 486 742 493 L726 513 L718 514 L725 500 L726 490 Q711 477 688 456 L681 453 L672 489 L671 503 L675 512 Q669 518 660 517 L647 513 Q645 508 653 506 L661 503 L666 493 L670 460 Q667 447 675 431 L671 409 L676 390 L673 379 Q664 394 660 382 L668 368 L673 357 L670 318 L667 306 Q663 300 645 292 L602 261 L600 254 L592 248 L584 248 L588 243 Z" />
      </G>
      <Path
        d="M182.8 180.4 C199 205 211 219 219 233 C233 278 248 293 258 244 M-2 229 Q88 246 153 254 Q201 255 328 234"
        fill="none"
        stroke={color}
        strokeWidth={1.9}
      />
    </Svg>
  );
}

export function Photograph({
  image,
  x,
  y,
  w,
  h,
}: {
  image: string | null;
  x: number;
  y: number;
  w: number;
  h: number;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <View
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: w,
        height: h,
        overflow: 'hidden',
        isolation: 'isolate',
        backgroundColor: wine,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Walker width={Math.min(w, h * 1.13)} />
      {image && !failed && (
        <Image
          style={StyleSheet.absoluteFill}
          source={getR2PublicUrl('images', image)}
          cachePolicy="memory-disk"
          contentFit="cover"
          contentPosition={{ top: h < w ? '72%' : '62%' }}
          onError={() => setFailed(true)}
        />
      )}
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: wine, mixBlendMode: 'screen', opacity: 0.65 },
        ]}
      />
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: wine, mixBlendMode: 'color' },
        ]}
      />
    </View>
  );
}

export function Desk() {
  return (
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
      <Defs>
        <RadialGradient id="light" cx="55%" cy="44%" rx="77%" ry="70%">
          <Stop offset="0" stopColor="#84a765" />
          <Stop offset="0.68" stopColor="#477e55" />
          <Stop offset="1" stopColor="#183e32" />
        </RadialGradient>
        <Pattern id="grid" width={32} height={32} patternUnits="userSpaceOnUse">
          <Path
            d="M0 32 V0 H32"
            fill="none"
            stroke="#fff"
            strokeOpacity={0.2}
          />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#light)" />
      <Rect width="100%" height="100%" fill="url(#grid)" />
    </Svg>
  );
}

export function Gutter() {
  return (
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id="fold" x1="0%" x2="100%" y1="0%" y2="0%">
          <Stop offset="0" stopColor="#230a18" stopOpacity={0.26} />
          <Stop offset="0.022" stopColor="#230a18" stopOpacity={0.12} />
          <Stop offset="0.036" stopColor="#fff" stopOpacity={0.09} />
          <Stop offset="0.11" stopColor="#fff" stopOpacity={0} />
          <Stop offset="0.97" stopColor="#230a18" stopOpacity={0} />
          <Stop offset="1" stopColor="#230a18" stopOpacity={0.08} />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#fold)" />
    </Svg>
  );
}
