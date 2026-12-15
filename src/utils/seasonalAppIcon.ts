import { AppState, Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

const SEASONAL_ICON_URL = 'https://ship.imcbs.com/api/v1/trellisco/seasonal-icon/';
const REQUEST_TIMEOUT_MS = 5000;

type SeasonalIconNativeModule = {
  setIconAsync: (iconName: string | null) => Promise<boolean>;
};

type SeasonalIconEntry = {
  icon_name?: unknown;
  is_currently_active?: unknown;
};

type SeasonalIconResponse = {
  status?: unknown;
  data?: unknown;
};

const seasonalIconNative =
  requireOptionalNativeModule<SeasonalIconNativeModule>('SeasonalIcon');

const logSeasonalIcon = (...details: unknown[]) => {
  if (__DEV__) {
    console.log('[SeasonalIcon]', ...details);
  }
};

const waitForAndroidBackground = async (): Promise<void> => {
  if (Platform.OS !== 'android' || AppState.currentState === 'background') return;

  await new Promise<void>((resolve) => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        subscription.remove();
        resolve();
      }
    });

    if (AppState.currentState === 'background') {
      subscription.remove();
      resolve();
    }
  });
};

export const syncSeasonalAppIcon = async (): Promise<void> => {
  logSeasonalIcon('Sync started.');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    logSeasonalIcon('Requesting seasonal icon configuration.');
    const response = await fetch(SEASONAL_ICON_URL, { signal: controller.signal });
    if (!response.ok) {
      console.warn(`[SeasonalIcon] API request failed with status ${response.status}.`);
      return;
    }

    const result = (await response.json()) as SeasonalIconResponse;
    if (result?.status !== 'success' || !Array.isArray(result?.data)) {
      console.warn('[SeasonalIcon] API response did not contain an icon list.');
      return;
    }
    logSeasonalIcon(
      `Received ${result.data.length} icon entr${result.data.length === 1 ? 'y' : 'ies'}.`,
    );

    const activeEntry = (result.data as SeasonalIconEntry[]).find(
      (entry) => entry?.is_currently_active === true,
    );
    const iconName =
      typeof activeEntry?.icon_name === 'string' ? activeEntry.icon_name : null;

    logSeasonalIcon(`Selected ${iconName ? `"${iconName}"` : 'the default icon'}.`);
    if (!seasonalIconNative) {
      logSeasonalIcon('Native icon module unavailable; skipping icon change (expected in Expo Go).');
      return;
    }

    if (Platform.OS === 'android' && AppState.currentState !== 'background') {
      logSeasonalIcon('Waiting until the app is in the background before changing the icon.');
      clearTimeout(timeout);
      await waitForAndroidBackground();
    }

    const changed = await seasonalIconNative.setIconAsync(iconName);
    logSeasonalIcon(
      changed
        ? `Native icon update completed for ${iconName ?? 'the default icon'}.`
        : 'Native icon did not change (already selected or unsupported on this platform).',
    );
  } catch (error) {
    console.warn('[SeasonalIcon] Could not update the launcher icon.', error);
  } finally {
    clearTimeout(timeout);
  }
};
