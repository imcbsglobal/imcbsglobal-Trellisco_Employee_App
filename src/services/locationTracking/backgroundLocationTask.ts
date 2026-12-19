import * as TaskManager from 'expo-task-manager';
import { Auth } from '../../utils/auth';
import { enqueueLocationPoint } from './locationTrackingStorage';
import { fetchLocationTrackingConsent, flushQueuedLocationPoints } from './locationTrackingApi';

export const BACKGROUND_LOCATION_TASK = 'trellisco-background-location';

TaskManager.defineTask(BACKGROUND_LOCATION_TASK, async ({ data, error }) => {
  if (error || !data) return;

  await Auth.restore();
  const account = Auth.getUser()?.username?.trim();
  if (!account) return;
  const consent = await fetchLocationTrackingConsent();
  if (!consent ||
      consent.feature_enabled !== true ||
      consent.is_marketing_employee !== true ||
      consent.out_of_office !== true ||
      consent.active_attendance !== true ||
      consent.consented !== true) {
    return;
  }

  const locations = (data as { locations?: Array<{ coords: any; timestamp?: number }> }).locations ?? [];
  for (const location of locations) {
    await enqueueLocationPoint({
      account,
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
      accuracy_meters: Number(location.coords.accuracy ?? 0),
      captured_at: new Date(location.timestamp ?? Date.now()).toISOString(),
    });
  }
  await flushQueuedLocationPoints();
});
