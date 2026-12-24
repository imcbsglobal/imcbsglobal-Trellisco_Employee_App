import { api } from '../../utils/api';
import { Auth, fetchWithAuth } from '../../utils/auth';
import {
  cacheLocationTrackingConsent,
  getCachedLocationTrackingConsent,
  getQueuedLocationPoints,
  updateLocationTrackingDebug,
  updateQueuedLocationPoints,
} from './locationTrackingStorage';
import { LocationTrackingConsent, QueuedLocationPoint } from './locationTrackingTypes';

let flushPromise: Promise<void> | null = null;

function isEligible(consent: LocationTrackingConsent | null): consent is LocationTrackingConsent {
  return !!consent &&
    consent.feature_enabled === true &&
    consent.is_marketing_employee === true &&
    consent.out_of_office === true &&
    consent.active_attendance === true &&
    consent.consented === true;
}

function toMaxDigits(value: number, maxDigits = 8): number {
  if (!Number.isFinite(value)) return 0;
  const negative = value < 0;
  const abs = Math.abs(value);
  const intPart = Math.floor(abs).toString();
  const intDigits = intPart === '0' ? 1 : intPart.length;
  const decimals = Math.max(0, maxDigits - intDigits);
  const rounded = Number(abs.toFixed(decimals));
  return negative ? -rounded : rounded;
}

function humanizeApiError(text: string, status: number): string {
  const raw = (text || '').trim();
  if (!raw) return `Request failed (HTTP ${status})`;
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed === 'string') return parsed;
    if (parsed && typeof parsed === 'object') {
      const obj = parsed as Record<string, unknown>;
      if (typeof obj.detail === 'string') return obj.detail;
      if (typeof obj.message === 'string') return obj.message;
      if (typeof obj.error === 'string') return obj.error;
      const parts: string[] = [];
      for (const [key, value] of Object.entries(obj)) {
        const label = key.replace(/_/g, ' ');
        if (Array.isArray(value)) {
          const msgs = value.filter((v) => typeof v === 'string').join(', ');
          if (msgs) parts.push(`${label}: ${msgs}`);
        } else if (typeof value === 'string' && value.trim()) {
          parts.push(`${label}: ${value}`);
        }
      }
      if (parts.length > 0) return parts.join('. ');
    }
  } catch {}
  return raw.replace(/\s+/g, ' ').slice(0, 160);
}

export async function fetchLocationTrackingConsent(): Promise<LocationTrackingConsent | null> {
  const account = Auth.getUser()?.username?.trim() || null;
  const response = await api.get<LocationTrackingConsent>('/location-tracking/consent/');
  if (response.error || !response.data) {
    await updateLocationTrackingDebug(account, {
      last_consent_checked_at: new Date().toISOString(),
      last_error: response.error ? `Consent check failed: ${response.error}` : null,
      consent_source: (await getCachedLocationTrackingConsent(account)) ? 'cache' : 'none',
    });
    return null;
  }
  if (account) await cacheLocationTrackingConsent(account, response.data);
  await updateLocationTrackingDebug(account, {
    consent: response.data,
    consent_source: 'live',
    last_consent_checked_at: new Date().toISOString(),
  });
  return response.data;
}

export async function patchLocationTrackingConsent(): Promise<boolean> {
  const response = await api.patch<LocationTrackingConsent>('/location-tracking/consent/', {
    consented: true,
  });
  return !response.error && response.status >= 200 && response.status < 300;
}

export async function resolveTrackingConsentForUpload(): Promise<{ consent: LocationTrackingConsent | null; source: 'live' | 'cache' | 'none' }> {
  const account = Auth.getUser()?.username?.trim() || null;
  const live = await fetchLocationTrackingConsent();
  if (isEligible(live)) return { consent: live, source: 'live' };
  if (live) {
    await updateLocationTrackingDebug(account, { consent: live, consent_source: 'live' });
    return { consent: live, source: 'live' };
  }
  const cached = await getCachedLocationTrackingConsent(account);
  if (isEligible(cached)) {
    await updateLocationTrackingDebug(account, {
      consent: cached,
      consent_source: 'cache',
      last_consent_checked_at: new Date().toISOString(),
    });
    return { consent: cached, source: 'cache' };
  }
  return { consent: cached, source: cached ? 'cache' : 'none' };
}

export function flushQueuedLocationPoints(): Promise<void> {
  if (flushPromise) return flushPromise;

  flushPromise = (async () => {
    try {
      await flushQueuedLocationPointsInternal();
    } finally {
      flushPromise = null;
    }
  })();
  return flushPromise;
}

async function flushQueuedLocationPointsInternal(): Promise<void> {
  const account = Auth.getUser()?.username?.trim();
  if (!account) return;
  const { consent, source } = await resolveTrackingConsentForUpload();
  if (!isEligible(consent)) {
    await updateLocationTrackingDebug(account, {
      last_flush_at: new Date().toISOString(),
      last_flush_result: `skipped: consent not eligible (${source})`,
      queue_size: (await getQueuedLocationPoints()).filter((i) => i.account === account).length,
    });
    return;
  }

  const now = Date.now();
  const queue = await getQueuedLocationPoints();
  const remaining: QueuedLocationPoint[] = [];
  let sentCount = 0;
  let lastError: string | null = null;

  for (const point of queue) {
    if (point.account !== account) continue;
    if (new Date(point.next_retry_at).getTime() > now) {
      remaining.push(point);
      continue;
    }

    const payload = {
      latitude: toMaxDigits(point.latitude, 8),
      longitude: toMaxDigits(point.longitude, 8),
      accuracy_meters: Math.round(point.accuracy_meters),
    };

    try {
      const res = await fetchWithAuth('https://trellisco.in/api/location-tracking/points/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res) throw new Error('Session expired');
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`HTTP ${res.status}: ${humanizeApiError(text, res.status)}`);
      }
      sentCount += 1;
    } catch (e: any) {
      const backoffSeconds = [30, 60, 120, 300, 900, 1800, 3600, 7200, 21600][point.retry_count] ?? 43200;
      lastError = e?.message || 'Location upload failed';
      remaining.push({
        ...point,
        retry_count: point.retry_count + 1,
        next_retry_at: new Date(now + backoffSeconds * 1000).toISOString(),
      });
    }
  }

  const nextQueue = [
    ...queue.filter((item) => item.account !== account),
    ...remaining,
  ];
  await updateQueuedLocationPoints(nextQueue);

  const queueSize = nextQueue.filter((item) => item.account === account).length;
  await updateLocationTrackingDebug(account, {
    last_flush_at: new Date().toISOString(),
    last_flush_result: lastError
      ? `sent ${sentCount}, pending ${queueSize}, error: ${lastError}`
      : `sent ${sentCount}, pending ${queueSize}`,
    last_sent_at: sentCount > 0 ? new Date().toISOString() : undefined,
    last_sent_count: sentCount,
    queue_size: queueSize,
    last_error: lastError,
    consent,
    consent_source: source,
  });
}
