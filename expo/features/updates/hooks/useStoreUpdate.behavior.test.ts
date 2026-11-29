import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { supabase } from '~/lib/supabase';

import * as constants from '../constants';
import { useStoreUpdate } from './useStoreUpdate';

// Exercise the hook's version-check action without a native renderer.
let mockState: Record<string, unknown>;
jest.mock('react', () => ({
  useState: (initial: Record<string, unknown>) => {
    mockState = initial;
    return [
      initial,
      (update: (previous: typeof initial) => typeof initial) => {
        mockState = update(mockState);
      },
    ];
  },
  useCallback: (callback: unknown) => callback,
  useEffect: jest.fn(),
}));

jest.mock('../constants', () => ({
  __esModule: true,
  DEV_TEST_STORE_UPDATE: false,
  MIN_VERSION_CONFIG_KEY: 'min_app_version',
}));

describe('store update enforcement', () => {
  const mockSingle = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    (globalThis as Record<string, unknown>).__DEV__ = true;
    Constants.expoConfig!.ios = undefined;
    Constants.expoConfig!.android = undefined;
    Platform.OS = 'ios';
    (constants as { DEV_TEST_STORE_UPDATE: boolean }).DEV_TEST_STORE_UPDATE =
      false;
    (supabase.from as jest.Mock).mockReturnValue({
      select: () => ({ eq: () => ({ single: mockSingle }) }),
    });
    mockSingle.mockResolvedValue({
      data: { value: { ios: '99.0.0' } },
      error: null,
    });
  });

  afterEach(() => {
    (globalThis as Record<string, unknown>).__DEV__ = true;
    Constants.expoConfig!.ios = undefined;
    Constants.expoConfig!.android = undefined;
    Platform.OS = 'ios';
  });

  it('keeps development usable even when the store minimum is newer', async () => {
    await useStoreUpdate().checkStoreVersion();
    expect(mockState.storeUpdateRequired).toBe(false);
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it('still supports the explicit development update test flag', async () => {
    (constants as { DEV_TEST_STORE_UPDATE: boolean }).DEV_TEST_STORE_UPDATE =
      true;
    await useStoreUpdate().checkStoreVersion();
    expect(mockState.storeUpdateRequired).toBe(true);
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it('blocks release builds below the store minimum', async () => {
    (globalThis as Record<string, unknown>).__DEV__ = false;
    await useStoreUpdate().checkStoreVersion();
    expect(mockState.storeUpdateRequired).toBe(true);
    expect(mockSingle).toHaveBeenCalled();
  });

  it.each(['ios', 'android'] as const)(
    'keeps the %s Dev variant usable when compiled in Release mode',
    async (platform) => {
      (globalThis as Record<string, unknown>).__DEV__ = false;
      Platform.OS = platform;
      if (platform === 'ios') {
        Constants.expoConfig!.ios = {
          bundleIdentifier: 'com.bodok.chooselife.dev',
        };
      } else {
        Constants.expoConfig!.android = { package: 'com.bodok.chooselife.dev' };
      }
      await useStoreUpdate().checkStoreVersion();
      expect(mockState.storeUpdateRequired).toBe(false);
      expect(supabase.from).not.toHaveBeenCalled();
    },
  );

  it('still enforces the minimum for the production app identifier', async () => {
    (globalThis as Record<string, unknown>).__DEV__ = false;
    Constants.expoConfig!.ios = { bundleIdentifier: 'com.bodok.chooselife' };
    await useStoreUpdate().checkStoreVersion();
    expect(mockState.storeUpdateRequired).toBe(true);
    expect(mockSingle).toHaveBeenCalled();
  });

  it('allows release builds that meet the store minimum', async () => {
    (globalThis as Record<string, unknown>).__DEV__ = false;
    mockSingle.mockResolvedValue({
      data: { value: { ios: '1.3.14' } },
      error: null,
    });
    await useStoreUpdate().checkStoreVersion();
    expect(mockState.storeUpdateRequired).toBe(false);
  });
});
