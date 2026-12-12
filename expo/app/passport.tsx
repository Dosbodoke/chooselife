import { white, wine } from '~/features/passport/artwork';
import { usePassport } from '~/features/passport/load';
import { PassportStory } from '~/features/passport/story';
import { summarize } from '~/features/passport/summary';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useAuth } from '~/context/auth';
import { useI18n } from '~/context/i18n';

export default function Passport() {
  const { profile } = useAuth();
  const router = useRouter();
  const pt = useI18n().locale === 'pt';
  const { preview } = useLocalSearchParams<{ preview?: string }>();
  const demo = __DEV__ && preview === '1';
  const year = new Date().getFullYear();
  const username = profile?.username;
  const close = () =>
    router.canGoBack() ? router.back() : router.replace('/(tabs)/settings');
  const query = usePassport({ enabled: !demo });
  const name = demo
    ? 'Marina'
    : profile?.name?.trim().split(/\s+/)[0] ||
      username?.replace(/^@/, '') ||
      'Highliner';
  const data = demo ? previewData(year) : username ? query.data : null;
  const loading = username && query.isPending && !query.isPaused;
  const failed = query.isError || query.isPaused;
  // Every entry point is hidden without walks; a stale deep link just goes home.
  if (!data && !loading && !failed) return <Redirect href="/(tabs)/home" />;
  return (
    <>
      <StatusBar style="light" />
      {data ? (
        <PassportStory data={data} name={name} close={close} />
      ) : (
        <View style={styles.empty}>
          <Text style={styles.title}>
            {pt ? 'Passaporte' : 'Passport'} {year}
          </Text>
          {loading ? (
            <ActivityIndicator color={white} />
          ) : (
            <Text style={styles.message}>
              {pt
                ? 'Não foi possível carregar seus registros.'
                : 'Could not load your entries.'}
            </Text>
          )}
          {!loading && (
            <Pressable
              accessibilityRole="button"
              style={styles.action}
              onPress={() => void query.refetch()}
            >
              <Text style={styles.actionText}>
                {pt ? 'Tentar novamente' : 'Try again'}
              </Text>
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            style={{ padding: 16 }}
            onPress={close}
          >
            <Text style={styles.message}>{pt ? 'Fechar' : 'Close'}</Text>
          </Pressable>
        </View>
      )}
    </>
  );
}

// Development-only fixture for the eight Figma pages, never a fallback for a real account.
function previewData(year: number) {
  return summarize(
    [0, 2, 4, 4, 6, 8, 8, 8, 9].map((month, i) => {
      const [name, image] = [
        ['Brazilian Jenks', 'e37cf42d-78b4-41bd-83c2-783616efed71.webp'],
        ['Baile das Araras', 'b70caa43-2771-4d0c-8b63-6b47475830d2.webp'],
        ['Me Gusta', 'ced38877-054f-459b-8979-0c70768f7313.jpeg'],
      ][[0, 0, 1, 1, 0, 2, 0, 0, 2][i]];
      return {
        created_at: new Date(
          year,
          month,
          [18, 1, 24, 25, 5, 7, 11, 20, 22][i],
        ).toISOString(),
        highline_id: name,
        highline: { name, cover_image: image },
        distance_walked: i === 0 ? 120 : 140,
        full_lines: i ? 1 : 0,
        cadenas: i < 4 ? 1 : 0,
      };
    }),
    year,
  );
}
const styles = StyleSheet.create({
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 20,
    backgroundColor: wine,
  },
  title: { fontSize: 30, color: white, fontWeight: '700' },
  message: { fontSize: 16, lineHeight: 22, color: white, textAlign: 'center' },
  action: {
    backgroundColor: white,
    paddingVertical: 15,
    paddingHorizontal: 28,
    borderRadius: 28,
  },
  actionText: { fontWeight: '700', color: wine },
});
