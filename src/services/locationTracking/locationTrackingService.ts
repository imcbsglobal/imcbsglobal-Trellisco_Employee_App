import { AppState, Linking, Platform } from 'react-native';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import NetInfo from '@react-native-community/netinfo';
import { Auth } from '../../utils/auth';
import {
  clearLocationQueue,
} from './locationTrackingStorage';
import {
  fetchLocationTrackingConsent,
  flushQueuedLocationPoints,
  patchLocationTrackingConsent,
} from './locationTrackingApi';
import { BACKGROUND_LOCATION_TASK } from './backgroundLocationTask';
import { LocationTrackingConsent } from './locationTrackingTypes';

let initialized = false;
let consentPrompt: ((consent: LocationTrackingConsent) => void) | null = null;
let appStateSubscription: { remove: () => void } | null = null;
let netInfoSubscription: (() => void) | null = null;
let permissionPromptAttemptedAccount: string | null = null;

function isEligible(consent: LocationTrackingConsent): boolean {
  return consent.feature_enabled === true &&
    consent.is_marketing_employee === true &&
    consent.out_of_office === true &&
    consent.active_attendance === true;
}

export async function hasRequiredLocationPermissions(): Promise<boolean> {
  const foreground = await Location.getForegroundPermissionsAsync();
  if (foreground.status !== 'granted') return false;
  const background = await Location.getBackgroundPermissionsAsync();
  return background.status === 'granted';
}

export async function stopLocationTracking(): Promise<void> {
  try {
    const registered = await TaskManager.isTaskRegisteredAsync(BACKGROUND_LOCATION_TASK);
    if (registered) await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
  } catch {}
}

export async function logoutLocationTracking(): Promise<void> {
  const account = Auth.getUser()?.username?.trim();
  permissionPromptAttemptedAccount = null;
  await stopLocationTracking();
  await clearLocationQueue(account);
}

export async function startLocationTracking(intervalMinutes: number): Promise<boolean> {
  if (!await hasRequiredLocationPermissions()) return false;
  if (!Auth.isLoggedIn() || !Auth.getUser()?.username) return false;

  const registered = await TaskManager.isTaskRegisteredAsync(BACKGROUND_LOCATION_TASK);
  if (registered) await stopLocationTracking();

  await Location.startLocationUpdatesAsync(BACKGROUND_LOCATION_TASK, {
    accuracy: Location.Accuracy.Balanced,
    timeInterval: Math.max(1, intervalMinutes) * 60 * 1000,
    distanceInterval: 100,
    deferredUpdatesInterval: Math.max(1, intervalMinutes) * 60 * 1000,
    showsBackgroundLocationIndicator: true,
    pausesUpdatesAutomatically: false,
    foregroundService: Platform.OS === 'android' ? {
      notificationTitle: 'TrellisCo location activity',
      notificationBody: 'Location tracking is active while this employee qualifies for the feature.',
    } : undefined,
  });
  return true;
}

export async function reconcileLocationTracking(
  onConsentRequired?: (consent: LocationTrackingConsent) => void,
): Promise<LocationTrackingConsent | null> {
  if (!Auth.isLoggedIn() || Auth.isDemoUser()) {
    await logoutLocationTracking();
    return null;
  }
  const account = Auth.getUser()?.username?.trim();
  if (!account) return null;

  const consent = await fetchLocationTrackingConsent();
  if (!consent || !isEligible(consent)) {
    await stopLocationTracking();
    return consent;
  }

  if (consent.consented) {
    if (await hasRequiredLocationPermissions()) {
      permissionPromptAttemptedAccount = account;
      await startLocationTracking(consent.interval_minutes);
    } else {
      await stopLocationTracking();
      if (permissionPromptAttemptedAccount !== account) {
        permissionPromptAttemptedAccount = account;
        const foreground = await Location.requestForegroundPermissionsAsync();
        if (foreground.status === 'granted') {
          await Location.requestBackgroundPermissionsAsync();
          if (await hasRequiredLocationPermissions()) {
            await startLocationTracking(consent.interval_minutes);
          }
        }
      }
    }
    return consent;
  }

  await stopLocationTracking();
  if (onConsentRequired) onConsentRequired(consent);
  return consent;
}

export async function requestLocationConsent(
  consent: LocationTrackingConsent,
): Promise<'granted' | 'denied' | 'failed'> {
  const foreground = await Location.requestForegroundPermissionsAsync();
  if (foreground.status !== 'granted') return 'denied';

  const background = await Location.requestBackgroundPermissionsAsync();
  if (background.status !== 'granted') return 'denied';

  if (!await patchLocationTrackingConsent()) return 'failed';
  const started = await startLocationTracking(consent.interval_minutes);
  return started ? 'granted' : 'denied';
}

export function openLocationSettings(): void {
  void Linking.openSettings();
}

export function setLocationConsentPrompt(
  handler: ((consent: LocationTrackingConsent) => void) | null,
): void {
  consentPrompt = handler;
}

export function initializeLocationTracking(): void {
  if (initialized) return;
  initialized = true;

  void reconcileLocationTracking((consent) => {
    consentPrompt?.(consent);
  });

  appStateSubscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      void reconcileLocationTracking((consent) => consentPrompt?.(consent));
      void flushQueuedLocationPoints();
    }
  });

  netInfoSubscription = NetInfo.addEventListener((state) => {
    if (state.isConnected) void flushQueuedLocationPoints();
  });

  Auth.onLogout(() => {
    void logoutLocationTracking();
  });

  Auth.onAccountChange((previousAccount, nextAccount) => {
    void (async () => {
      permissionPromptAttemptedAccount = null;
      await stopLocationTracking();
      if (previousAccount) await clearLocationQueue(previousAccount);
      if (nextAccount) {
        await reconcileLocationTracking((consent) => consentPrompt?.(consent));
      }
    })();
  });
}
