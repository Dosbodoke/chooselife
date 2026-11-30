import { router } from 'expo-router';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react-native';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// PROTOTYPE tooling: floating bar that cycles a route's `?variant=` param. Dev builds only.
export function PrototypeSwitcher({
  variants,
  current,
}: {
  variants: { key: string; name?: string }[];
  current: string;
}) {
  const insets = useSafeAreaInsets();
  if (!__DEV__) return null;

  const index = Math.max(
    0,
    variants.findIndex((variant) => variant.key === current),
  );
  const active = variants[index];
  function go(offset: number) {
    const next = variants[(index + offset + variants.length) % variants.length];
    router.setParams({ variant: next.key });
  }

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: insets.bottom + 12,
        alignItems: 'center',
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 4,
          padding: 4,
          borderRadius: 999,
          backgroundColor: '#111',
          borderWidth: 1,
          borderColor: '#facc15',
          shadowColor: '#000',
          shadowOpacity: 0.3,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 4 },
        }}
      >
        <Pressable
          onPress={() => go(-1)}
          hitSlop={8}
          accessibilityLabel="Previous prototype variant"
          style={{ padding: 8 }}
        >
          <ChevronLeftIcon size={18} color="#fff" />
        </Pressable>
        <Text
          style={{
            color: '#fff',
            fontSize: 13,
            fontWeight: '600',
            fontVariant: ['tabular-nums'],
            minWidth: 110,
            textAlign: 'center',
          }}
        >
          {active.key}
          {active.name ? ` (${active.name})` : ''}
        </Text>
        <Pressable
          onPress={() => go(1)}
          hitSlop={8}
          accessibilityLabel="Next prototype variant"
          style={{ padding: 8 }}
        >
          <ChevronRightIcon size={18} color="#fff" />
        </Pressable>
      </View>
    </View>
  );
}
