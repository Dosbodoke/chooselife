import { useEvents } from '@chooselife/ui';
import PassportWalkerImage from '~/assets/images/passport-walker.png';
import SlacCabeMaisImage from '~/assets/images/slac-cabe-mais.png';
import { usePassport } from '~/features/passport/load';
import { Link, useRouter } from 'expo-router';
import { StatusBar, StatusBarStyle } from 'expo-status-bar';
import { CalendarIcon } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Animated, {
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useSharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useOnlineStatus } from '~/context/react-query';
import { _layoutAnimation } from '~/utils/constants';

import { EventCard, EventCardSkeleton } from '~/components/event-card';
import { FloatingTabBarSpacer } from '~/components/floating-tab-bar';
import { SafeAreaOfflineView } from '~/components/offline-banner';
import { QuickActions } from '~/components/quick-actions';
import { Card, CardContent } from '~/components/ui/card';
import { Icon } from '~/components/ui/icon';
import { Text } from '~/components/ui/text';
import { Widget, WIDGET_HERO_BASE_HEIGHT } from '~/components/widget';

const STATUS_BAR_SWITCH_OFFSET = WIDGET_HERO_BASE_HEIGHT - 48;

export default function HomeScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const isOnline = useOnlineStatus();
  const hasPassport = !!usePassport().data;
  const [statusBarStyle, setStatusBarStyle] =
    React.useState<StatusBarStyle>('light');
  const scrollY = useSharedValue(0);

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.set(event.contentOffset.y);
    },
  });

  useAnimatedReaction(
    () => scrollY.get() >= STATUS_BAR_SWITCH_OFFSET,
    (isDark, previous) => {
      if (previous !== null && isDark !== previous) {
        scheduleOnRN(setStatusBarStyle, isDark ? 'dark' : 'light');
      }
    },
  );

  return (
    <SafeAreaOfflineView edges={['left', 'right']}>
      <StatusBar style={isOnline ? statusBarStyle : 'dark'} />
      <Animated.ScrollView onScroll={scrollHandler} scrollEventThrottle={16}>
        <Widget
          scrollY={scrollY}
          items={[
            {
              id: 'slac',
              eyebrow: t('app.(tabs).home.widget.slac.eyebrow'),
              title: t('app.(tabs).home.widget.slac.title'),
              subtitle: t('app.(tabs).home.widget.slac.subtitle'),
              cta: t('app.(tabs).home.widget.slac.cta'),
              image: SlacCabeMaisImage,
              kind: 'brand',
              surface: '#18181b',
              glow: 'rgba(139, 92, 246, 0.55)',
              onPress: () => {
                router.navigate('/(tabs)/organizations');
              },
            },
            ...(hasPassport
              ? [
                  {
                    id: 'passport',
                    eyebrow: t('app.(tabs).home.widget.passport.eyebrow'),
                    title: t('app.(tabs).home.widget.passport.title', {
                      year: new Date().getFullYear(),
                    }),
                    subtitle: t('app.(tabs).home.widget.passport.subtitle'),
                    cta: t('app.(tabs).home.widget.passport.cta'),
                    image: PassportWalkerImage,
                    kind: 'brand' as const,
                    surface: '#8B071F',
                    glow: 'rgba(255, 90, 95, 0.45)',
                    onPress: () => {
                      router.push('/passport');
                    },
                  },
                ]
              : []),
          ]}
        />

        <View className="flex-1 px-4 mt-4">
          <QuickActions />

          <UpcomingEvents />
          <Ranking />
        </View>
        <FloatingTabBarSpacer />
      </Animated.ScrollView>
    </SafeAreaOfflineView>
  );
}

// const FeaturedSpot: React.FC = () => {
//   return (
//     <View className="mb-8">
//       <Text className="text-lg font-bold mb-3">Featured Spot</Text>
//       <Card className="overflow-hidden">
//         <View className="relative h-48 w-full">
//           <Image
//             source={{
//               uri: 'https://via.placeholder.com/400x200.png?text=Featured+Spot',
//             }}
//             className="absolute top-0 left-0 right-0 bottom-0 w-full h-full"
//             contentFit="cover"
//           />
//         </View>
//         <CardContent className="p-4">
//           <Text className="font-bold">Yosemite Valley Highline</Text>
//           <Text className="text-sm text-muted-foreground mb-2">
//             California, USA
//           </Text>
//           <View className="flex-row items-center gap-1 text-sm">
//             <Text className="font-medium">Difficulty:</Text>
//             <Text className="text-orange-500">Advanced</Text>
//           </View>
//         </CardContent>
//       </Card>
//     </View>
//   );
// };

const Ranking: React.FC = () => {
  const { t } = useTranslation();

  return (
    <Animated.View layout={_layoutAnimation} className="mb-8">
      <Text className="text-lg font-bold mb-3">
        {t('app.(tabs).home.sections.Ranking')}
      </Text>
      <Card className="overflow-hidden py-0">
        <CardContent className="p-4 py-20 bg-primary-foreground items-center">
          <Text className="font-bold">{t('common.soon')}</Text>
        </CardContent>
      </Card>
    </Animated.View>
  );
};

const UpcomingEvents: React.FC = () => {
  const { t } = useTranslation();
  const {
    query: { data: events, isPending },
  } = useEvents();

  return (
    <Animated.View layout={_layoutAnimation} className="mb-8">
      <View className="flex-row items-center justify-between mb-3">
        <Text className="text-lg font-bold">
          {t('app.(tabs).home.sections.UpcomingEvents.title')}
        </Text>
        <Link href="/events" asChild>
          <Pressable>
            <Text className="text-sm text-blue-600">{t('common.seeAll')}</Text>
          </Pressable>
        </Link>
      </View>
      <View className="gap-3">
        {isPending ? (
          <>
            <EventCardSkeleton />
            <EventCardSkeleton />
          </>
        ) : events && events.length > 0 ? (
          events.slice(0, 2).map((e) => <EventCard key={e.id} event={e} />)
        ) : (
          <View className="rounded-lg border border-gray-200 p-6 items-center justify-center">
            <View className="w-16 h-16 bg-gray-100 rounded-full items-center justify-center mb-4">
              <Icon as={CalendarIcon} className="text-primary" />
            </View>
            <Text className="text-base font-medium text-gray-900 mb-1">
              {t('app.(tabs).home.sections.UpcomingEvents.noEventsTitle')}
            </Text>
            <Text className="text-sm text-gray-500 text-center mb-4">
              {t('app.(tabs).home.sections.UpcomingEvents.noEventsDescription')}
            </Text>
          </View>
        )}
      </View>
    </Animated.View>
  );
};
