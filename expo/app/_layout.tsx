import '~/global.css';

import { SupabaseProvider } from '@chooselife/ui';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { PortalHost } from '@rn-primitives/portal';
import Mapbox from '@rnmapbox/maps';
import * as Sentry from '@sentry/react-native';
import {
  StoreUpdateModal,
  UpdatePrompt,
  UpdateProvider,
} from '~/features/updates';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import type { Theme } from 'expo-router/react-navigation';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { Uniwind } from 'uniwind';

import { AuthProvider, useAuth } from '~/context/auth';
import { I18nProvider } from '~/context/i18n';
import { NotificationProvider } from '~/context/notifications';
import { ReactQueryProvider } from '~/context/react-query';
import { useDeepLinkHandler } from '~/hooks/use-deep-link-handler';
import { useMountEffect } from '~/hooks/use-mount-effect';
import { supabase } from '~/lib/supabase';
import { setAndroidNavigationBar } from '~/utils/android-navigation-bar';
import { NAV_THEME } from '~/utils/constants';

import { AnimatedSplashScreen } from '~/components/animated-splash-screen';
import { OfflineBanner } from '~/components/offline-banner';

Sentry.init({
  enabled: !__DEV__,
  dsn: 'https://6311d6bb9e36e9b9087bc81255984302@o4508814892466176.ingest.us.sentry.io/4509506390982656',

  // Adds more context data to events (IP address, cookies, user, etc.)
  // For more information, visit: https://docs.sentry.io/platforms/react-native/data-management/data-collected/
  sendDefaultPii: true,

  // Configure Session Replay (skip entirely in dev so Sentry's native iOS
  // RunLoop screenshot observer never runs while `enabled` is false).
  replaysSessionSampleRate: __DEV__ ? 0 : 0.1,
  replaysOnErrorSampleRate: __DEV__ ? 0 : 1,
  integrations: __DEV__
    ? []
    : [
        Sentry.mobileReplayIntegration({ enableFastViewRendering: true }),
        Sentry.feedbackIntegration(),
      ],

  // uncomment the line below to enable Spotlight (https://spotlightjs.com)
  // spotlight: __DEV__,
});

Mapbox.setAccessToken(process.env.EXPO_PUBLIC_MAPBOX_PUBLIC_KEY!);

// https://docs.expo.dev/router/advanced/router-settings/
export const unstable_settings = {
  anchor: '(tabs)',
};

// Only one theme is needed now.
const LIGHT_THEME: Theme = {
  ...DefaultTheme,
  dark: false,
  colors: NAV_THEME.light,
};

export {
  // Catch any errors thrown by the Layout component.
  ErrorBoundary,
} from 'expo-router';

// Keep the native splash up until AnimatedSplashScreen takes over.
SplashScreen.preventAutoHideAsync();
Uniwind.setTheme('light');

function SupabaseWrapper({ children }: { children: React.ReactNode }) {
  const { session } = useAuth();

  return (
    <SupabaseProvider supabase={supabase} userId={session?.user.id}>
      {children}
    </SupabaseProvider>
  );
}

export default Sentry.wrap(function RootLayout() {
  useDeepLinkHandler();

  useMountEffect(() => {
    setAndroidNavigationBar('light');
  });

  return (
    <I18nProvider>
      <ReactQueryProvider>
        <AuthProvider>
          <SupabaseWrapper>
            <GestureHandlerRootView>
              <KeyboardProvider>
                <BottomSheetModalProvider>
                  <ThemeProvider value={LIGHT_THEME}>
                    <NotificationProvider>
                      <UpdateProvider>
                        <StatusBar style="dark" />
                        <Stack
                          screenOptions={{
                            headerBackButtonDisplayMode: 'minimal',
                          }}
                        >
                          <Stack.Screen
                            name="(tabs)"
                            options={{
                              headerShown: false,
                            }}
                          />
                          <Stack.Screen
                            name="(modals)/login"
                            options={{
                              presentation: 'modal',
                              animation: 'slide_from_bottom',
                              title: 'Entrar ou criar conta',
                            }}
                          />
                          <Stack.Screen
                            name="webbing/[id]"
                            options={{
                              presentation: 'modal',
                              animation: 'slide_from_bottom',
                              title: '',
                              headerShadowVisible: false,
                              // The close button replaces Android's header back arrow
                              headerBackVisible: false,
                            }}
                          />
                          <Stack.Screen
                            name="(modals)/register-webbing"
                            options={{
                              presentation: 'modal',
                              headerShown: false,
                            }}
                          />
                          <Stack.Screen
                            name="highline/[id]"
                            options={{
                              headerShown: false,
                            }}
                          />
                          <Stack.Screen
                            name="passport"
                            options={{
                              headerShown: false,
                              gestureEnabled: false,
                              presentation: 'fullScreenModal',
                            }}
                          />
                          <Stack.Screen
                            name="profile/[username]"
                            options={{
                              headerShown: false,
                            }}
                          />
                          <Stack.Screen
                            name="setProfile"
                            options={{
                              headerShown: false,
                            }}
                          />
                          <Stack.Screen
                            name="location-picker"
                            options={{ headerShown: false }}
                          />
                          <Stack.Screen
                            name="payment"
                            options={{ headerShown: false }}
                          />
                          <Stack.Screen
                            name="learn"
                            options={{ title: 'Guia do Highline Iniciante' }}
                          />
                          <Stack.Screen
                            name="register-highline"
                            options={{ header: () => <OfflineBanner /> }}
                          />
                          <Stack.Screen
                            name="organizations"
                            options={{ headerShown: false }}
                          />
                          <Stack.Screen
                            name="en/[...slug]"
                            options={{ headerShown: false }}
                          />
                          <Stack.Screen
                            name="pt/[...slug]"
                            options={{ headerShown: false }}
                          />
                        </Stack>
                        <UpdatePrompt />
                        <StoreUpdateModal />
                        <PortalHost />
                        <AnimatedSplashScreen />
                      </UpdateProvider>
                    </NotificationProvider>
                  </ThemeProvider>
                </BottomSheetModalProvider>
              </KeyboardProvider>
            </GestureHandlerRootView>
          </SupabaseWrapper>
        </AuthProvider>
      </ReactQueryProvider>
    </I18nProvider>
  );
});
