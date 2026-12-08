import { RigStatuses } from '@chooselife/ui';
import { Link } from 'expo-router';
import {
  HeartIcon,
  MoveHorizontalIcon,
  MoveVerticalIcon,
} from 'lucide-react-native';
import React, { useCallback, useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type PressableStateCallbackType,
} from 'react-native';
import Animated, { FadeInRight, FadeOutLeft } from 'react-native-reanimated';

import type { Highline, ToggleFavoriteVariables } from '~/hooks/use-highline';
import { cn } from '~/lib/utils';

import { formatDistanceFromUser } from '../map/utils';
import { FavoriteHighline } from './favorite-button';
import { HighlineImage } from './highline-image';

interface HighlineCardProps {
  item: Highline;
  className?: string;
  onPress?: () => void;
  /**
   * Stable id-based press handler for virtualized lists so recycling cells
   * never allocates a new closure or invalidates Pressable props.
   */
  onOpenId?: (id: string) => void;
  /** Called only for the card's built-in detail navigation. */
  onOpen?: () => void;
  isFocused?: boolean;
  distanceFromUserMeters?: number | null;
  /**
   * Optional pre-formatted distance pill label. Passing this from a virtualized
   * list avoids running i18n interpolation and number formatting during scroll.
   */
  distanceLabel?: string | null;
  /** Optional pre-translated status chip label. */
  statusLabel?: string;
  showFavorite?: boolean;
  showStatus?: boolean;
  /** Optional hoisted favorite toggle handler for virtualized lists. */
  onToggleFavorite?: (variables: ToggleFavoriteVariables) => void;
  isFavoritePending?: boolean;
  /**
   * Fade the card in/out when it mounts and unmounts. Must be disabled inside
   * virtualized lists: an exiting card stays mounted inside the recycled row
   * container, so the row measures taller than it really is and the list
   * recalculates every position below it.
   */
  animateMount?: boolean;
}

const DOT_COLOR: Record<RigStatuses, string> = {
  planned: '#fcd34d',
  rigged: '#22c55e',
  unrigged: '#ef4444',
};

// Native CALayer continuous corner curve on iOS matches Apple's squircle
// without allocating a CAShapeLayer mask (which forces an offscreen render
// pass on every scroll frame).
const CARD_CORNER_STYLE =
  Platform.OS === 'ios' ? ({ borderCurve: 'continuous' } as const) : undefined;

const GRADIENT_STYLE = {
  position: 'absolute',
  bottom: 0,
  width: '100%',
  height: '66.666667%',
  experimental_backgroundImage:
    'linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.4) 60%, transparent 100%)',
} as const;

const STAT_ICON_STYLE = { marginRight: 4 } as const;
const STAT_ICON_COLOR = 'rgba(255, 255, 255, 0.9)';
const HEIGHT_ICON = (
  <MoveVerticalIcon
    size={12}
    color={STAT_ICON_COLOR}
    style={STAT_ICON_STYLE}
  />
);
const LENGTH_ICON = (
  <MoveHorizontalIcon
    size={12}
    color={STAT_ICON_COLOR}
    style={STAT_ICON_STYLE}
  />
);
const HEART_FILLED_ICON = (
  <HeartIcon size={24} color="#ef4444" fill="#ef4444" />
);
const HEART_OUTLINE_ICON = <HeartIcon size={24} color="#ffffff" fill="none" />;

const styles = StyleSheet.create({
  cardBase: {
    height: 192,
    width: '100%',
    overflow: 'hidden',
    borderRadius: 16,
    position: 'relative',
    marginBottom: 12,
    backgroundColor: '#f4f4f5',
  },
  cardFocused: {
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  pressed: {
    opacity: 0.92,
  },
  content: {
    flex: 1,
    padding: 16,
    justifyContent: 'space-between',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  favoriteButton: {
    display: 'flex',
    padding: 8,
    borderRadius: 9999,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  bottomContent: {
    gap: 6,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#ffffff',
    lineHeight: 25,
    textShadowColor: 'rgba(0, 0, 0, 0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  statusChip: {
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 9999,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  distancePill: {
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  statText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
});

const CARD_BASE_STYLE = CARD_CORNER_STYLE
  ? [styles.cardBase, CARD_CORNER_STYLE]
  : styles.cardBase;
const CARD_BASE_FOCUSED_STYLE = CARD_CORNER_STYLE
  ? [styles.cardBase, CARD_CORNER_STYLE, styles.cardFocused]
  : [styles.cardBase, styles.cardFocused];

const DOT_STYLES: Record<
  RigStatuses,
  [typeof styles.statusDot, { backgroundColor: string }]
> = {
  planned: [styles.statusDot, { backgroundColor: DOT_COLOR.planned }],
  rigged: [styles.statusDot, { backgroundColor: DOT_COLOR.rigged }],
  unrigged: [styles.statusDot, { backgroundColor: DOT_COLOR.unrigged }],
};

const pressableStyle = ({ pressed }: PressableStateCallbackType) =>
  pressed ? styles.pressed : undefined;

const TranslatedStatusChip: React.FC<{ status: RigStatuses }> = ({
  status,
}) => {
  const { t } = useTranslation();

  return (
    <View style={styles.statusChip}>
      <View style={DOT_STYLES[status]} />
      <Text style={styles.statusText}>
        {t(`components.map.explore-header.categories.${status}`)}
      </Text>
    </View>
  );
};

const CardStatusBadge: React.FC<{
  showStatus: boolean;
  status: RigStatuses;
  statusLabel?: string;
}> = ({ showStatus, status, statusLabel }) => {
  if (!showStatus) return <View />;
  if (statusLabel !== undefined) {
    return (
      <View style={styles.statusChip}>
        <View style={DOT_STYLES[status]} />
        <Text style={styles.statusText}>{statusLabel}</Text>
      </View>
    );
  }
  return <TranslatedStatusChip status={status} />;
};

const TranslatedDistancePill: React.FC<{
  distanceFromUserMeters: number;
}> = ({ distanceFromUserMeters }) => {
  const { i18n, t } = useTranslation();
  const formattedDistance = t('components.highline.card.distanceFromYou', {
    distance: formatDistanceFromUser(
      distanceFromUserMeters,
      i18n.resolvedLanguage ?? i18n.language,
    ),
  });

  return (
    <View style={styles.distancePill}>
      <Text style={styles.statText}>{formattedDistance}</Text>
    </View>
  );
};

const CardDistanceBadge: React.FC<{
  distanceLabel?: string | null;
  distanceFromUserMeters?: number | null;
}> = ({ distanceLabel, distanceFromUserMeters }) => {
  if (distanceLabel !== undefined) {
    if (!distanceLabel) return null;
    return (
      <View style={styles.distancePill}>
        <Text style={styles.statText}>{distanceLabel}</Text>
      </View>
    );
  }
  if (typeof distanceFromUserMeters !== 'number') return null;
  return (
    <TranslatedDistancePill distanceFromUserMeters={distanceFromUserMeters} />
  );
};

const CardFrame: React.FC<{
  animateMount: boolean;
  className?: string;
  isFocused?: boolean;
  children: React.ReactNode;
}> = ({ animateMount, className, isFocused, children }) => {
  if (animateMount) {
    return (
      <Animated.View
        className={cn(
          'h-48 w-full overflow-hidden rounded-2xl bg-muted relative mb-3',
          isFocused && 'border-2 border-white',
          className,
        )}
        style={CARD_CORNER_STYLE}
        entering={FadeInRight}
        exiting={FadeOutLeft}
      >
        {children}
      </Animated.View>
    );
  }

  if (className) {
    return (
      <View
        className={cn(
          'h-48 w-full overflow-hidden rounded-2xl bg-muted relative mb-3',
          isFocused && 'border-2 border-white',
          className,
        )}
        style={CARD_CORNER_STYLE}
      >
        {children}
      </View>
    );
  }

  return (
    <View style={isFocused ? CARD_BASE_FOCUSED_STYLE : CARD_BASE_STYLE}>
      {children}
    </View>
  );
};

export const HighlineCard: React.FC<HighlineCardProps> = React.memo(
  ({
    item,
    className,
    onPress,
    onOpenId,
    isFocused,
    distanceFromUserMeters,
    distanceLabel,
    statusLabel,
    showStatus = true,
    animateMount = true,
    onOpen,
    onToggleFavorite,
    isFavoritePending,
  }) => {
    const itemRef = useRef(item);
    useLayoutEffect(() => {
      itemRef.current = item;
    }, [item]);

    const handleOpenById = useCallback(() => {
      onOpenId?.(itemRef.current.id);
    }, [onOpenId]);

    const handleFavoriteToggle = useCallback(() => {
      if (isFavoritePending) return;
      onToggleFavorite?.({
        id: itemRef.current.id,
        isFavorite: itemRef.current.is_favorite,
      });
    }, [isFavoritePending, onToggleFavorite]);

    const status = item.status as RigStatuses;

    const content = (
      <CardFrame
        animateMount={animateMount}
        className={className}
        isFocused={isFocused}
      >
        {animateMount ? (
          <View style={StyleSheet.absoluteFill}>
            <HighlineImage
              coverImageId={item.cover_image}
              showLoadingIndicator
              transition={200}
            />
          </View>
        ) : (
          <HighlineImage
            coverImageId={item.cover_image}
            showLoadingIndicator={false}
            transition={0}
          />
        )}

        <View pointerEvents="none" style={GRADIENT_STYLE} />

        <View style={styles.content}>
          <View style={styles.topRow}>
            <CardStatusBadge
              showStatus={showStatus}
              status={status}
              statusLabel={statusLabel}
            />

            {onToggleFavorite ? (
              <Pressable
                style={styles.favoriteButton}
                disabled={isFavoritePending}
                onPress={handleFavoriteToggle}
                hitSlop={6}
              >
                {item.is_favorite ? HEART_FILLED_ICON : HEART_OUTLINE_ICON}
              </Pressable>
            ) : (
              <FavoriteHighline isFavorite={item.is_favorite} id={item.id} />
            )}
          </View>

          <View style={styles.bottomContent}>
            <Text style={styles.title} numberOfLines={2}>
              {item.name}
            </Text>
            <View style={styles.statsRow}>
              <View style={styles.statPill}>
                {HEIGHT_ICON}
                <Text style={styles.statText}>{item.height}m</Text>
              </View>
              <View style={styles.statPill}>
                {LENGTH_ICON}
                <Text style={styles.statText}>{item.length}m</Text>
              </View>
              <CardDistanceBadge
                distanceLabel={distanceLabel}
                distanceFromUserMeters={distanceFromUserMeters}
              />
            </View>
          </View>
        </View>
      </CardFrame>
    );

    if (onPress) {
      return (
        <Pressable onPress={onPress} style={pressableStyle}>
          {content}
        </Pressable>
      );
    }

    if (onOpenId) {
      return (
        <Pressable onPress={handleOpenById} style={pressableStyle}>
          {content}
        </Pressable>
      );
    }

    return (
      <Link href={`/highline/${item.id}`} asChild>
        <TouchableOpacity activeOpacity={0.9} onPress={onOpen}>
          {content}
        </TouchableOpacity>
      </Link>
    );
  },
);

HighlineCard.displayName = 'HighlineCard';
