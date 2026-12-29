import * as TaskManager from 'expo-task-manager';
import { Auth } from '../../utils/auth';
import { enqueueLocationPoint, getCachedLocationTrackingConsent, getQueuedLocationPoints, updateLocationTrackingDebug } from './locationTrackingStorage';
import { fetchLocationTrackingConsent, flushQueuedLocationPoints } from './locationTrackingApi';
import { LocationTrackingConsent } from './locationTrackingTypes';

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
});
