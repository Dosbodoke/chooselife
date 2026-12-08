import { HeartIcon } from 'lucide-react-native';
import React, { useCallback } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useDerivedValue,
  withSpring,
} from 'react-native-reanimated';

import {
  useToggleFavoriteMutation,
  type ToggleFavoriteVariables,
} from '~/hooks/use-highline';
import { cn } from '~/lib/utils';

import { Icon } from '~/components/ui/icon';

export interface FavoriteHighlineProps {
  isFavorite: boolean;
  id: string;
  className?: string;
  hearthClassName?: string; // Classname for unfilled hearth
  /**
   * Optional hoisted toggle handler. Passing this from a virtualized list
   * avoids mounting a TanStack mutation observer, auth/router hooks, and
   * Reanimated worklets inside every recycled card.
   */
  onToggle?: (variables: ToggleFavoriteVariables) => void;
  disabled?: boolean;
}

const HEART_FILLED_ICON = (
  <HeartIcon size={24} color="#ef4444" fill="#ef4444" />
);
const HEART_OUTLINE_ICON = <HeartIcon size={24} color="#ffffff" fill="none" />;

const staticFavStyles = StyleSheet.create({
  button: {
    display: 'flex',
    padding: 8,
    borderRadius: 9999,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
});

const StaticFavoriteButton: React.FC<{
  isFavorite: boolean;
  id: string;
  className?: string;
  onToggle: (variables: ToggleFavoriteVariables) => void;
  disabled?: boolean;
}> = React.memo(({ isFavorite, id, className, onToggle, disabled }) => {
  const handlePress = useCallback(() => {
    if (disabled) return;
    onToggle({ id, isFavorite });
  }, [disabled, id, isFavorite, onToggle]);

  return (
    <Pressable
      className={
        className ? cn('flex p-2 rounded-full bg-black/60', className) : undefined
      }
      style={className ? undefined : staticFavStyles.button}
      disabled={disabled}
      onPress={handlePress}
      hitSlop={6}
    >
      {isFavorite ? HEART_FILLED_ICON : HEART_OUTLINE_ICON}
    </Pressable>
  );
});

StaticFavoriteButton.displayName = 'StaticFavoriteButton';

const AnimatedFavoriteButton: React.FC<{
  isFavorite: boolean;
  id: string;
  className?: string;
  hearthClassName?: string;
}> = ({ isFavorite, id, className, hearthClassName }) => {
  const { mutateAsync, isPending } = useToggleFavoriteMutation();
  const liked = useDerivedValue(() => withSpring(isFavorite ? 1 : 0));

  const outlineStyle = useAnimatedStyle(() => {
    return {
      transform: [
        {
          scale: interpolate(liked.value, [0, 1], [1, 0], Extrapolation.CLAMP),
        },
      ],
    };
  });

  const fillStyle = useAnimatedStyle(() => {
    return {
      transform: [
        {
          scale: liked.value,
        },
      ],
    };
  });

  const handlePress = async () => {
    if (isPending) return;

    try {
      await mutateAsync({ id, isFavorite });
    } catch (e) {
      console.error('Failed to toggle favorite status:', e);
    }
  };

  return (
    <Pressable
      className={cn('flex p-2 rounded-full bg-black/60', className)}
      disabled={isPending}
      onPress={handlePress}
    >
      <Animated.View
        className="items-center justify-center"
        style={[StyleSheet.absoluteFill, outlineStyle]}
      >
        <Icon
          as={HeartIcon}
          className={cn('size-6 text-white', hearthClassName)}
        />
      </Animated.View>

      <Animated.View className="items-center justify-center" style={fillStyle}>
        <Icon as={HeartIcon} className="size-6 text-red-500 fill-red-500" />
      </Animated.View>
    </Pressable>
  );
};

export const FavoriteHighline: React.FC<FavoriteHighlineProps> = ({
  onToggle,
  disabled,
  ...props
}) => {
  if (onToggle) {
    return (
      <StaticFavoriteButton
        id={props.id}
        isFavorite={props.isFavorite}
        className={props.className}
        onToggle={onToggle}
        disabled={disabled}
      />
    );
  }

  return <AnimatedFavoriteButton {...props} />;
};
