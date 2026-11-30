// PROTOTYPE: throwaway variant switcher. Lives on a prototype branch only.
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '~/components/ui/icon';
import { Text } from '~/components/ui/text';

export type PrototypeVariant<K extends string> = { key: K; name: string };

/** Floating pill that cycles `?variant=` between prototype variants. */
export function PrototypeSwitcher<K extends string>({
  variants,
  current,
  onChange,
}: {
  variants: readonly PrototypeVariant<K>[];
  current: K;
  onChange: (key: K) => void;
}) {
  const { bottom } = useSafeAreaInsets();
  if (!__DEV__) return null;

  const index = Math.max(
    0,
    variants.findIndex((v) => v.key === current),
  );
  const step = (delta: number) =>
    onChange(variants[(index + delta + variants.length) % variants.length].key);

  return (
    <View
      pointerEvents="box-none"
      className="absolute left-0 right-0 items-center"
      style={{ bottom: bottom + 12 }}
    >
      <View
        className="flex-row items-center gap-1 rounded-full bg-fuchsia-600 px-1.5 py-1.5"
        style={{
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.25,
          shadowRadius: 12,
          elevation: 8,
        }}
      >
        <Pressable
          onPress={() => step(-1)}
          hitSlop={8}
          className="size-9 items-center justify-center rounded-full active:bg-white/20"
        >
          <Icon as={ChevronLeftIcon} className="size-5 text-white" />
        </Pressable>
        <Text className="min-w-[180px] text-center text-sm font-semibold text-white">
          {variants[index].key} · {variants[index].name}
        </Text>
        <Pressable
          onPress={() => step(1)}
          hitSlop={8}
          className="size-9 items-center justify-center rounded-full active:bg-white/20"
        >
          <Icon as={ChevronRightIcon} className="size-5 text-white" />
        </Pressable>
      </View>
    </View>
  );
}
