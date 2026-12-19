import { api } from '../../utils/api';
import { Auth, fetchWithAuth } from '../../utils/auth';
import {
  getQueuedLocationPoints,
  updateQueuedLocationPoints,
} from './locationTrackingStorage';
import { LocationTrackingConsent, QueuedLocationPoint } from './locationTrackingTypes';

export async function fetchLocationTrackingConsent(): Promise<LocationTrackingConsent | null> {
  const response = await api.get<LocationTrackingConsent>('/location-tracking/consent/');
  return response.error ? null : response.data;
}

export async function patchLocationTrackingConsent(): Promise<boolean> {
  const response = await api.patch<LocationTrackingConsent>('/location-tracking/consent/', {
    consented: true,
  });
  return !response.error && response.status >= 200 && response.status < 300;
}

export async function flushQueuedLocationPoints(): Promise<void> {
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

  const now = Date.now();
  let queue = await getQueuedLocationPoints();
  const remaining: QueuedLocationPoint[] = [];

  for (const point of queue) {
    if (point.account !== account) continue;
    if (new Date(point.next_retry_at).getTime() > now) {
      remaining.push(point);
      continue;
    }

    if (point.retry_count >= 10) {
      continue;
    }

    const payload = {
      latitude: Number(point.latitude.toFixed(6)),
      longitude: Number(point.longitude.toFixed(6)),
      accuracy_meters: point.accuracy_meters,
    };

    try {
      const res = await fetchWithAuth('https://trellisco.in/api/location-tracking/points/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res || !res.ok) throw new Error('Location upload failed');
    } catch {
      const backoffSeconds = [30, 60, 120][point.retry_count] ?? 120;
      remaining.push({
        ...point,
        retry_count: point.retry_count + 1,
        next_retry_at: new Date(now + backoffSeconds * 1000).toISOString(),
      });
    }
  }

  await updateQueuedLocationPoints([
    ...queue.filter((item) => item.account !== account),
    ...remaining,
  ]);
}
