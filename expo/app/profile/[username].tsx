import { SupabaseProvider } from '@chooselife/ui';
import { QueryData } from '@supabase/supabase-js';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { CalendarIcon, ChevronLeftIcon, FrownIcon } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  View,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EnduranceIcon, SpeedlineIcon } from '~/lib/icons';
import { supabase } from '~/lib/supabase';
import { transformSecondsToTimeString } from '~/utils';
import { Tables } from '~/utils/database.types';

import { SafeAreaOfflineView } from '~/components/offline-banner';
import { AchievementsCard } from '~/components/profile/achievements-card';
import { SupabaseAvatar } from '~/components/supabase-avatar';
import { Button } from '~/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card';
import { Icon } from '~/components/ui/icon';
import { Skeleton } from '~/components/ui/skeleton';
import { Text } from '~/components/ui/text';

const normalizeProfileUsernameParam = (value: string) => {
  const normalized = value.trim().replace(/^@+/, '').toLowerCase();

  return `@${normalized}`;
};

export default function Profile() {
  const { t } = useTranslation();
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const { username } = useLocalSearchParams<{ username: string }>();
  const normalizedUsername = username
    ? normalizeProfileUsernameParam(username)
    : undefined;

  const { data: profile, isPending: profilePending } = useQuery({
    queryKey: ['profile', normalizedUsername],
    queryFn: async () => {
      if (!normalizedUsername)
        throw new Error(t('app.profile.[username].errors.noUsernameError'));
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('username', normalizedUsername)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!normalizedUsername,
  });

  const { data: stats } = useQuery({
    queryKey: ['profile', normalizedUsername, 'stats'],
    queryFn: async () => {
      if (!profile)
        throw new Error(t('app.profile.[username].errors.profileNotExist'));
      const stats = await supabase
        .rpc('profile_stats', {
          username: `${profile.username}`,
        })
        .single();

      if (stats.error) throw stats.error;
      return stats.data;
    },
    enabled: !!profile,
  });

  if (profilePending) {
    return (
      <View className="flex-1 items-center justify-center">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (!profile) {
    return <UserNotFound username={normalizedUsername ?? ''} />;
  }

  return (
    <SafeAreaOfflineView className="h-full w-full bg-gray-100">
      <KeyboardAwareScrollView
        contentContainerClassName="px-2 py-4 gap-4"
        automaticallyAdjustContentInsets={false}
        contentInset={{ bottom: bottom }}
        keyboardShouldPersistTaps="handled"
        removeClippedSubviews={false}
      >
        <Pressable
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace('/(tabs)')
          }
          className="p-2 flex-row items-center rounded-full active:opacity-70"
        >
          <Icon as={ChevronLeftIcon} className="text-primary size-6" />
          <Text className="text-primary font-semibold text-xl">
            {profile.username}
          </Text>
        </Pressable>
        <SupabaseProvider supabase={supabase} userId={profile.id}>
          <UserHeader profile={profile} />
          <AchievementsCard stats={stats} />
        </SupabaseProvider>
        <Stats
          total_cadenas={stats?.total_cadenas || 0}
          total_distance_walked={stats?.total_distance_walked || 0}
          total_full_lines={stats?.total_full_lines || 0}
        />
        <LastWalks username={profile.username ?? normalizedUsername ?? ''} />
      </KeyboardAwareScrollView>
    </SafeAreaOfflineView>
  );
}

const UserHeader: React.FC<{
  profile: Tables<'profiles'>;
}> = ({ profile }) => {
  function calculateAge(birthday: string) {
    const birthdate = new Date(birthday);
    const today = new Date();

    // Get the difference between today and the user's birthdate
    let age = today.getFullYear() - birthdate.getFullYear();

    // Check if the current month is before the user's birth month,
    // or if it is their birth month but today is earlier than their actual birthday
    if (
      today.getMonth() < birthdate.getMonth() ||
      (today.getMonth() == birthdate.getMonth() &&
        today.getDate() < birthdate.getDate())
    ) {
      age--;
    }

    return age;
  }

  return (
    <Card>
      <CardContent className="flex gap-4 overflow-hidden px-3 py-4">
        <View className="flex-row items-start gap-3">
          <View className="relative overflow-hidden size-16">
            <SupabaseAvatar profileID={profile.id} />
          </View>
          <View className="flex-1 gap-1 pt-1">
            <Text variant="h3" numberOfLines={1} className="mr-1">
              {profile.name}
            </Text>
            {profile.birthday ? (
              <View className="flex-row gap-1">
                <Icon
                  as={CalendarIcon}
                  className="size-4 text-muted-foreground"
                />
                <Text variant="muted">{calculateAge(profile.birthday)}</Text>
              </View>
            ) : null}
          </View>
        </View>
        {profile.description ? (
          <Text variant="p" className="leading-7">
            {profile.description}
          </Text>
        ) : null}
      </CardContent>
    </Card>
  );
};

const Stats: React.FC<{
  total_distance_walked: number;
  total_cadenas: number;
  total_full_lines: number;
}> = ({ total_distance_walked, total_cadenas, total_full_lines }) => {
  const { t } = useTranslation();
  const displayDistanceInKM = total_distance_walked > 10000;

  return (
    <Card>
      <CardContent className="flex flex-row justify-evenly items-center px-2 py-4 sm:gap-8">
        <View className="flex items-center justify-center gap-2">
          <View className="flex-row">
            <Text className="text-3xl font-extrabold">
              {displayDistanceInKM
                ? total_distance_walked / 1000
                : total_distance_walked}
            </Text>
            <Text className="text-3xl font-extrabold text-muted-foreground">
              {displayDistanceInKM ? 'km' : 'm'}
            </Text>
          </View>
          <Text variant="lead" className="text-base">
            {t('app.profile.[username].Stats.walked')}
          </Text>
        </View>

        <View className="bg-gray-200 w-px h-full"></View>

        <View className="flex items-center justify-center gap-2">
          <Text className="text-3xl font-extrabold">{total_cadenas}</Text>
          <Text variant="lead" className="text-base">
            {t('app.profile.[username].Stats.sent')}
          </Text>
        </View>

        <View className="bg-gray-200 w-px h-full"></View>

        <View className="flex items-center justify-center gap-2">
          <Text className="text-3xl font-extrabold">{total_full_lines}</Text>
          <Text variant="lead" className="text-base">
            {t('app.profile.[username].Stats.fullLine')}
          </Text>
        </View>
      </CardContent>
    </Card>
  );
};

const UserNotFound: React.FC<{ username: string }> = ({ username }) => {
  const { t } = useTranslation();
  const router = useRouter();

  const canGoBack = router.canGoBack();

  return (
    <SafeAreaOfflineView className="flex-1">
      <View className="flex items-center justify-center h-full gap-4">
        <Text variant="h2" className="text-center">
          {t('app.profile.[username].UserNotFound.title', { username })}
        </Text>
        <Button
          onPress={() => {
            if (canGoBack) {
              router.back();
            }
          }}
        >
          <Text>{canGoBack ? 'Voltar' : 'Ir para página inicial'}</Text>
        </Button>
      </View>
    </SafeAreaOfflineView>
  );
};

const LastWalks: React.FC<{ username: string }> = ({ username }) => {
  const { t } = useTranslation();

  const entryWithHighlineQuery = supabase
    .from('entry')
    .select(`*, highline (*)`);
  type EntryWithHighline = QueryData<typeof entryWithHighlineQuery>;

  const { data, isPending } = useQuery({
    queryKey: ['profile', username, 'walks'],
    queryFn: async () => {
      const { data, error } = await entryWithHighlineQuery
        .eq('instagram', username)
        .order('created_at', { ascending: false })
        .limit(5);
      if (error) throw error;
      return data;
    },
  });

  // Memoized render function for each walk item.
  const renderWalkItem = React.useCallback(
    ({ item }: { item: EntryWithHighline[number] }) => (
      <View className="py-4">
        <Link href={`/highline/${item.highline_id}`} asChild>
          <Pressable>
            <Text className="truncate text-base font-semibold leading-none text-blue-500 dark:text-blue-400">
              {item.highline?.name}
            </Text>
          </Pressable>
        </Link>
        <Text className="text-muted-foreground">
          {new Date(item.created_at).toLocaleDateString('pt-BR', {
            dateStyle: 'medium',
          })}
        </Text>
        <View className="flex-row gap-4 py-1">
          <View className="flex-row gap-2">
            <EnduranceIcon className="text-primary" />
            <View>
              <Text className="text-muted-foreground text-sm">
                {t('app.profile.[username].LastWalks.distanceWalked')}
              </Text>
              <Text className="text-primary text-base">
                {item.distance_walked}m
              </Text>
            </View>
          </View>
          {item.crossing_time && (
            <View className="flex-row gap-2">
              <SpeedlineIcon className="text-primary" />
              <View>
                <Text className="text-muted-foreground text-sm">
                  {t('app.profile.[username].LastWalks.bestTime')}
                </Text>
                <Text className="text-primary text-base">
                  {transformSecondsToTimeString(item.crossing_time)}
                </Text>
              </View>
            </View>
          )}
        </View>
        {item.comment && <Text className="text-primary">{item.comment}</Text>}
      </View>
    ),
    [t],
  );

  // Memoized separator to render between items.
  const renderSeparator = React.useCallback(() => {
    return <View className="border-b border-muted" />;
  }, []);

  // Memoized empty state component.
  const renderEmptyComponent = React.useCallback(() => {
    if (isPending) {
      return (
        <View>
          {Array.from({ length: 5 }).map((_, index) => (
            <View key={`walk-loading-${index}`} className="gap-1 py-4">
              <Skeleton className="w-2/5 h-6" />
              <Skeleton className="w-3/6 h-4" />
              <View className="flex-row gap-4 py-1">
                <Skeleton className="w-20 h-14" />
                <Skeleton className="w-20 h-14" />
              </View>
              <Skeleton className="w-full h-4" />
              <Skeleton className="w-3/6 h-4" />
            </View>
          ))}
        </View>
      );
    }

    return (
      <View className="items-center py-4">
        <Icon
          as={FrownIcon}
          className="size-40 text-muted-foreground"
          strokeWidth={0.5}
        />
        <Text className="text-center text-muted-foreground">
          {t('app.profile.[username].LastWalks.empty')}
        </Text>
      </View>
    );
  }, [isPending, t]);

  const walks = data ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('app.profile.[username].LastWalks.title')}</CardTitle>
      </CardHeader>
      <CardContent>
        {walks.length === 0 ? (
          renderEmptyComponent()
        ) : (
          <View>
            {walks.map((item, index) => (
              <React.Fragment key={item.id.toString()}>
                {index > 0 ? renderSeparator() : null}
                {renderWalkItem({ item })}
              </React.Fragment>
            ))}
          </View>
        )}
      </CardContent>
    </Card>
  );
};
