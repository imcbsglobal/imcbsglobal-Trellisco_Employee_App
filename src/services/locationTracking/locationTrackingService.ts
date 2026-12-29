import { AppState, Linking, Platform } from 'react-native';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import NetInfo from '@react-native-community/netinfo';
import { Auth } from '../../utils/auth';
import {
  clearLocationQueue,
  getCachedLocationTrackingConsent,
  getLocationTrackingDebug,
  getQueuedLocationPoints,
  updateLocationTrackingDebug,
} from './locationTrackingStorage';
import {
  flushQueuedLocationPoints,
  patchLocationTrackingConsent,
  resolveTrackingConsentForUpload,
} from './locationTrackingApi';
import { BACKGROUND_LOCATION_TASK } from './backgroundLocationTask';
import {
  dismissLocationTrackingNotification,
  ensureLocationTrackingNotification,
  requestLocationTrackingNotificationPermission,
  updateLocationTrackingNotification,
} from './locationTrackingNotification';
import { LocationTrackingConsent, LocationTrackingDebugState } from './locationTrackingTypes';

let initialized = false;
let consentPrompt: ((consent: LocationTrackingConsent) => void) | null = null;
let appStateSubscription: { remove: () => void } | null = null;
let netInfoSubscription: (() => void) | null = null;
let maintenanceTimer: ReturnType<typeof setInterval> | null = null;
let reconcilePromise: Promise<LocationTrackingConsent | null> | null = null;
let permissionPromptAttemptedAccount: string | null = null;
// Interval the native task was last started with in this app process.
let runningIntervalMinutes: number | null = null;

function isEligible(consent: LocationTrackingConsent): boolean {
  return consent.feature_enabled === true &&
    consent.is_marketing_employee === true &&
    consent.out_of_office === true &&
    consent.active_attendance === true;
}

async function getPermissionSnapshot() {
  const foreground = await Location.getForegroundPermissionsAsync();
  const background = await Location.getBackgroundPermissionsAsync();
  return { foreground, background, granted: foreground.status === 'granted' && background.status === 'granted' };
}

export async function hasRequiredLocationPermissions(): Promise<boolean> {
  return (await getPermissionSnapshot()).granted;
}

export async function getLocationTrackingStatus(): Promise<LocationTrackingDebugState> {
  const account = Auth.getUser()?.username?.trim() || null;
  const permissions = await getPermissionSnapshot();
  const taskRegistered = await TaskManager.isTaskRegisteredAsync(BACKGROUND_LOCATION_TASK).catch(() => false);
  const queueSize = await getQueueSizeSafe(account);
  return updateLocationTrackingDebug(account, {
    task_registered: taskRegistered,
    task_running: taskRegistered,
    foreground_permission: permissions.foreground.status,
    background_permission: permissions.background.status,
    queue_size: queueSize,
  });
}

async function getQueueSizeSafe(account: string | null): Promise<number> {
  try {
    const queue = await getQueuedLocationPoints();
    return account ? queue.filter((p) => p.account === account).length : queue.length;
  } catch {
    return (await getLocationTrackingDebug(account)).queue_size;
  }
}

export async function stopLocationTracking(reason = 'stopped'): Promise<void> {
  const account = Auth.getUser()?.username?.trim() || null;
  runningIntervalMinutes = null;
  try {
    const registered = await TaskManager.isTaskRegisteredAsync(BACKGROUND_LOCATION_TASK);
    if (registered) await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
    await updateLocationTrackingDebug(account, {
      task_registered: false,
      task_running: false,
      last_stop_at: new Date().toISOString(),
      last_stop_reason: reason,
      queue_size: await getQueueSizeSafe(account),
    });
  } catch (e: any) {
    await updateLocationTrackingDebug(account, {
      task_registered: false,
      task_running: false,
      last_stop_at: new Date().toISOString(),
      last_stop_reason: reason,
      last_error: e?.message || String(e),
    });
  } finally {
    await dismissLocationTrackingNotification();
  }
}

export async function logoutLocationTracking(): Promise<void> {
  const account = Auth.getUser()?.username?.trim();
  permissionPromptAttemptedAccount = null;
  await stopLocationTracking('logout');
  await clearLocationQueue(account);
}

export async function startLocationTracking(intervalMinutes: number): Promise<boolean> {
  const account = Auth.getUser()?.username?.trim() || null;
  const permissions = await getPermissionSnapshot();
  await updateLocationTrackingDebug(account, {
    foreground_permission: permissions.foreground.status,
    background_permission: permissions.background.status,
  });
  if (!permissions.granted) {
    await updateLocationTrackingDebug(account, { last_start_result: 'skipped: missing permissions' });
    return false;
  }
  if (!Auth.isLoggedIn() || !Auth.getUser()?.username) {
    await updateLocationTrackingDebug(account, { last_start_result: 'skipped: not logged in' });
    return false;
  }

  const interval = Math.max(1, intervalMinutes);
  const alreadyRegistered = await TaskManager.isTaskRegisteredAsync(BACKGROUND_LOCATION_TASK).catch(() => false);

  // Already tracking with this interval: restarting would only reset the location timer.
  if (alreadyRegistered && runningIntervalMinutes === interval) return true;

  try {
    await requestLocationTrackingNotificationPermission();
    await ensureLocationTrackingNotification().catch((error: unknown) => {
      console.warn('[LocationTracking] Unable to set up status notification:', error);
    });

    // Starting a registered task updates it in place. Do not stop it first: if the app
    // is minimized in between, the start is refused and tracking stays off.
    await Location.startLocationUpdatesAsync(BACKGROUND_LOCATION_TASK, {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: interval * 60 * 1000,
      distanceInterval: 0,
      deferredUpdatesInterval: 0,
      showsBackgroundLocationIndicator: true,
      pausesUpdatesAutomatically: false,
      activityType: Location.ActivityType.Other,
      foregroundService: Platform.OS === 'android' ? {
        notificationTitle: 'TrellisCo location activity',
        notificationBody: 'Location tracking is active while this employee qualifies for the feature.',
        killServiceOnDestroy: false,
      } : undefined,
    });
    runningIntervalMinutes = interval;

    await updateLocationTrackingDebug(account, {
      task_registered: true,
      task_running: true,
      last_start_at: new Date().toISOString(),
      last_start_result: `started (${interval} min interval)`,
      last_error: null,
      queue_size: await getQueueSizeSafe(account),
    });
    if (account) await updateLocationTrackingNotification(account);
    return true;
  } catch (e: any) {
    const stillRegistered = await TaskManager.isTaskRegisteredAsync(BACKGROUND_LOCATION_TASK).catch(() => false);
    await updateLocationTrackingDebug(account, {
      task_registered: stillRegistered,
      task_running: stillRegistered,
      last_start_at: new Date().toISOString(),
      last_start_result: 'failed to start',
      last_error: e?.message || String(e),
      queue_size: await getQueueSizeSafe(account),
    });
    return false;
  }
}

export function reconcileLocationTracking(
  onConsentRequired?: (consent: LocationTrackingConsent) => void,
  options: { allowPermissionPrompt?: boolean } = {},
): Promise<LocationTrackingConsent | null> {
  if (reconcilePromise) return reconcilePromise;

  reconcilePromise = (async () => {
    try {
      return await reconcileLocationTrackingInternal(onConsentRequired, options);
    } finally {
      reconcilePromise = null;
    }
  })();
  return reconcilePromise;
}

async function reconcileLocationTrackingInternal(
  onConsentRequired?: (consent: LocationTrackingConsent) => void,
  options: { allowPermissionPrompt?: boolean } = {},
): Promise<LocationTrackingConsent | null> {
  const account = Auth.getUser()?.username?.trim() || null;
  if (!Auth.isLoggedIn() || Auth.isDemoUser()) {
    await logoutLocationTracking();
    await updateLocationTrackingDebug(account, { last_reconcile_at: new Date().toISOString(), last_reconcile_result: 'skipped: not logged in/demo' });
    return null;
  }
  if (!account) return null;

  const { consent, source } = await resolveTrackingConsentForUpload();
  const permissions = await getPermissionSnapshot();
  await updateLocationTrackingDebug(account, {
    consent: consent ?? undefined,
    consent_source: source,
    foreground_permission: permissions.foreground.status,
    background_permission: permissions.background.status,
    last_consent_checked_at: new Date().toISOString(),
    last_reconcile_at: new Date().toISOString(),
  });

  if (!consent || !isEligible(consent)) {
    await stopLocationTracking(`not eligible (${source})`);
    await updateLocationTrackingDebug(account, { last_reconcile_result: `stopped: not eligible (${source})` });
    return consent;
  }

  if (consent.consented) {
    if (permissions.granted) {
      permissionPromptAttemptedAccount = account;
      const started = await startLocationTracking(consent.interval_minutes);
      await updateLocationTrackingDebug(account, { last_reconcile_result: started ? `eligible and started (${source})` : `eligible but start failed (${source})` });
    } else {
      await stopLocationTracking('missing permissions');
      if (options.allowPermissionPrompt !== false && permissionPromptAttemptedAccount !== account) {
        permissionPromptAttemptedAccount = account;
        const foreground = await Location.requestForegroundPermissionsAsync();
        if (foreground.status === 'granted') {
          await Location.requestBackgroundPermissionsAsync();
          if (await hasRequiredLocationPermissions()) {
            await startLocationTracking(consent.interval_minutes);
          }
        }
      }
      await updateLocationTrackingDebug(account, { last_reconcile_result: options.allowPermissionPrompt === false ? 'eligible but missing permissions (silent)' : 'eligible but missing permissions' });
    }
    return consent;
  }

  await stopLocationTracking('consent required');
  await updateLocationTrackingDebug(account, { last_reconcile_result: 'eligible but consent required' });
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

export async function flushLocationTrackingNow(): Promise<LocationTrackingDebugState> {
  await flushQueuedLocationPoints();
  return getLocationTrackingStatus();
}

export function initializeLocationTracking(): void {
  if (initialized) return;
  initialized = true;

  void ensureLocationTrackingNotification().catch((error: unknown) => {
    console.warn('[LocationTracking] Unable to initialize status notification:', error);
  });

  void reconcileLocationTracking((consent) => {
    consentPrompt?.(consent);
  });

  appStateSubscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      // Refresh the native service on each app open in case the phone stopped it.
      runningIntervalMinutes = null;
      void reconcileLocationTracking((consent) => consentPrompt?.(consent));
      void flushQueuedLocationPoints();
    }
  });

  netInfoSubscription = NetInfo.addEventListener((state) => {
    if (state.isConnected) void flushQueuedLocationPoints();
  });

  maintenanceTimer = setInterval(() => {
    void flushQueuedLocationPoints();
    void reconcileLocationTracking((consent) => consentPrompt?.(consent), { allowPermissionPrompt: false });
  }, 2 * 60 * 1000);

  Auth.onLogout(() => {
    void logoutLocationTracking();
  });

  Auth.onAccountChange((previousAccount, nextAccount) => {
    void (async () => {
      permissionPromptAttemptedAccount = null;
      await stopLocationTracking('account changed');
      if (previousAccount) await clearLocationQueue(previousAccount);
      if (nextAccount) {
        await reconcileLocationTracking((consent) => consentPrompt?.(consent));
      }
    })();
  });
}
