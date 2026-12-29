import * as TaskManager from 'expo-task-manager';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { Auth } from '../../utils/auth';
import { enqueueLocationPoint, getCachedLocationTrackingConsent, getQueuedLocationPoints, updateLocationTrackingDebug } from './locationTrackingStorage';
import { fetchLocationTrackingConsent, flushQueuedLocationPoints, resolveTrackingConsentForUpload } from './locationTrackingApi';
import { LocationTrackingConsent } from './locationTrackingTypes';
import {
  LOCATION_TRACKING_NOTIFICATION_TASK,
  LOCATION_TRACKING_SEND_NOW_ACTION,
  updateLocationTrackingNotification,
} from './locationTrackingNotification';

export const BACKGROUND_LOCATION_TASK = 'trellisco-background-location';

function isEligible(consent: LocationTrackingConsent | null): consent is LocationTrackingConsent {
  return !!consent &&
    consent.feature_enabled === true &&
    consent.is_marketing_employee === true &&
    consent.out_of_office === true &&
    consent.active_attendance === true &&
    consent.consented === true;
}

TaskManager.defineTask(BACKGROUND_LOCATION_TASK, async ({ data, error }) => {
  await Auth.restore();
  const account = Auth.getUser()?.username?.trim() || null;
  await updateLocationTrackingDebug(account, {
    last_background_task_invocation_at: new Date().toISOString(),
  });

  if (error) {
    await updateLocationTrackingDebug(account, {
      last_error: `Background task error: ${error.message || String(error)}`,
      task_running: false,
    });
    await flushQueuedLocationPoints({ source: 'background' });
    return;
  }
  if (!data) return;
  if (!account) return;

  const liveConsent = await fetchLocationTrackingConsent();
  const cachedConsent = liveConsent ? null : await getCachedLocationTrackingConsent(account);
  const consent = liveConsent ?? cachedConsent;
  const source = liveConsent ? 'live' : (cachedConsent ? 'cache' : 'none');
  if (!isEligible(consent)) {
    await updateLocationTrackingDebug(account, {
      consent: liveConsent ?? consent,
      consent_source: source,
      last_error: liveConsent ? 'Background capture skipped: consent not eligible' : 'Background capture skipped: consent unavailable',
      task_running: true,
    });
    return;
  }

  const locations = (data as { locations?: Array<{ coords: any; timestamp?: number }> }).locations ?? [];
  let newestLocation: (typeof locations)[number] | undefined;
  for (const location of locations) {
    if (!newestLocation || (location.timestamp ?? 0) > (newestLocation.timestamp ?? 0)) {
      newestLocation = location;
    }
  }
  const capturedAt = newestLocation
    ? new Date(newestLocation.timestamp ?? Date.now()).toISOString()
    : null;
  if (newestLocation && capturedAt) {
    await enqueueLocationPoint({
      account,
      latitude: newestLocation.coords.latitude,
      longitude: newestLocation.coords.longitude,
      accuracy_meters: Number(newestLocation.coords.accuracy ?? 0),
      captured_at: capturedAt,
    });
  }
  await updateLocationTrackingDebug(account, {
    task_running: true,
    consent,
    consent_source: source,
    ...(newestLocation ? {
      last_capture_at: capturedAt,
      last_capture_latitude: newestLocation.coords?.latitude ?? null,
      last_capture_longitude: newestLocation.coords?.longitude ?? null,
      last_capture_accuracy_meters: Number(newestLocation.coords?.accuracy ?? 0),
    } : {}),
    queue_size: await (async () => (await getQueuedLocationPoints()).filter((p) => p.account === account).length)(),
    last_error: null,
  });

  await flushQueuedLocationPoints({ source: 'background', consent, consentSource: source });
  await updateLocationTrackingNotification(account);
});

function isEligibleForManualSend(consent: LocationTrackingConsent | null): consent is LocationTrackingConsent {
  return !!consent &&
    consent.feature_enabled === true &&
    consent.is_marketing_employee === true &&
    consent.out_of_office === true &&
    consent.active_attendance === true &&
    consent.consented === true;
}

TaskManager.defineTask<Notifications.NotificationTaskPayload>(
  LOCATION_TRACKING_NOTIFICATION_TASK,
  async ({ data, error }) => {
    if (Platform.OS !== 'android' || error || !data || !('actionIdentifier' in data) ||
      data.actionIdentifier !== LOCATION_TRACKING_SEND_NOW_ACTION) {
      return;
    }

    await Auth.restore();
    const account = Auth.getUser()?.username?.trim() || null;
    if (!account || !Auth.isLoggedIn() || Auth.isDemoUser()) return;

    await updateLocationTrackingNotification(account, 'Getting a fresh location...');

    try {
      const { consent, source } = await resolveTrackingConsentForUpload();
      if (!isEligibleForManualSend(consent)) {
        await updateLocationTrackingDebug(account, {
          last_error: 'Send now skipped: location tracking consent is not eligible',
        });
        await updateLocationTrackingNotification(account, 'Location tracking is not eligible');
        return;
      }

      const foregroundPermission = await Location.getForegroundPermissionsAsync();
      const backgroundPermission = await Location.getBackgroundPermissionsAsync();
      if (foregroundPermission.status !== 'granted' || backgroundPermission.status !== 'granted') {
        await updateLocationTrackingDebug(account, {
          last_error: 'Send now failed: foreground and background location permissions are required',
        });
        await updateLocationTrackingNotification(account, 'Location permission is required');
        return;
      }

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const capturedAt = new Date(location.timestamp || Date.now()).toISOString();
      const enqueued = await enqueueLocationPoint({
        account,
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        accuracy_meters: Number(location.coords.accuracy ?? 0),
        captured_at: capturedAt,
      }, { retryImmediately: true });

      if (!enqueued) {
        await updateLocationTrackingDebug(account, {
          last_error: 'Send now skipped: the fresh location is older than the queued location',
        });
        await updateLocationTrackingNotification(account, 'A newer location is already queued');
        return;
      }

      await updateLocationTrackingDebug(account, {
        last_capture_at: capturedAt,
        last_capture_latitude: location.coords.latitude,
        last_capture_longitude: location.coords.longitude,
        last_capture_accuracy_meters: Number(location.coords.accuracy ?? 0),
        last_error: null,
      });
      await updateLocationTrackingNotification(account, 'Sending fresh location...');

      await flushQueuedLocationPoints({ source: 'background', consent, consentSource: source });
      const pendingPoint = (await getQueuedLocationPoints()).find((point) => point.account === account);
      if (pendingPoint && Date.parse(pendingPoint.next_retry_at) <= Date.now()) {
        await flushQueuedLocationPoints({ source: 'background', consent, consentSource: source });
      }
      await updateLocationTrackingNotification(account);
    } catch (sendError: unknown) {
      const message = sendError instanceof Error ? sendError.message : String(sendError);
      await updateLocationTrackingDebug(account, {
        last_error: `Send now failed: ${message}`,
      });
      await updateLocationTrackingNotification(account, 'Could not send location');
      console.warn('[LocationTracking] Notification Send now failed:', sendError);
    }
  },
);
