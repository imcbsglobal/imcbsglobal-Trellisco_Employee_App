import { api } from '../../utils/api';
import { Auth, fetchWithAuth } from '../../utils/auth';
import { createBackgroundSafeFetch } from '../../utils/backgroundSafeFetch';
import {
  cacheLocationTrackingConsent,
  getCachedLocationTrackingConsent,
  getQueuedLocationPoints,
  mutateQueuedLocationPoints,
  updateLocationTrackingDebug,
} from './locationTrackingStorage';
import { LocationTrackingConsent, LocationTrackingDebugState } from './locationTrackingTypes';
import { updateLocationTrackingNotification } from './locationTrackingNotification';

const uploadFetch = createBackgroundSafeFetch(20000);
let flushPromise: Promise<void> | null = null;
type UploadSource = 'background' | 'foreground';

interface FlushOptions {
  source?: UploadSource;
  consent?: LocationTrackingConsent | null;
  consentSource?: 'live' | 'cache' | 'none';
}

interface PostDiagnosticUpdate {
  attemptAt?: string;
  result?: string;
  status?: number | null;
  error?: string | null;
  nextUpdateAt?: string | null;
}

function updatePostDiagnostics(
  account: string,
  source: UploadSource,
  update: PostDiagnosticUpdate,
): Promise<LocationTrackingDebugState> {
  if (source === 'background') {
    return updateLocationTrackingDebug(account, {
      last_background_post_attempt_at: update.attemptAt,
      last_background_post_result: update.result,
      last_background_post_status: update.status,
      last_background_post_error: update.error,
      last_background_next_update_at: update.nextUpdateAt,
    });
  }
  return updateLocationTrackingDebug(account, {
    last_foreground_post_attempt_at: update.attemptAt,
    last_foreground_post_result: update.result,
    last_foreground_post_status: update.status,
    last_foreground_post_error: update.error,
    last_foreground_next_update_at: update.nextUpdateAt,
  });
}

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

function findNextUpdateAt(value: unknown): unknown {
  if (!value || typeof value !== 'object') return undefined;
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (key === 'next_update_at') return nested;
    const found = findNextUpdateAt(nested);
    if (found !== undefined) return found;
  }
  return undefined;
}

function parseServerFailure(text: string, status: number): {
  message: string;
  rateLimited: boolean;
  nextUpdateAt: string | null;
  invalidNextUpdateAt: boolean;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = undefined;
  }

  const rawNextUpdate = findNextUpdateAt(parsed);
  const message = humanizeApiError(text, status);
  const messageTimestamp = text.match(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})/i)?.[0];
  const value = rawNextUpdate ?? messageTimestamp;
  const timestamp = typeof value === 'string' ? Date.parse(value) : NaN;
  const rateLimited = status === 429 ||
    rawNextUpdate !== undefined ||
    /rate.?limit|too early|too soon|too many requests|throttl|not yet|next update|next_update_at/i.test(text);
  const invalidNextUpdateAt = rateLimited && !Number.isFinite(timestamp);

  return {
    message,
    rateLimited,
    nextUpdateAt: Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null,
    invalidNextUpdateAt,
  };
}

export async function fetchLocationTrackingConsent(): Promise<LocationTrackingConsent | null> {
  const account = Auth.getUser()?.username?.trim() || null;
  const response = await api.get<LocationTrackingConsent>('/location-tracking/consent/', {
    backgroundSafe: true,
  });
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
  }, { backgroundSafe: true });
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

export function flushQueuedLocationPoints(options: FlushOptions = {}): Promise<void> {
  if (flushPromise) return flushPromise;

  flushPromise = (async () => {
    try {
      await flushQueuedLocationPointsInternal(options);
    } finally {
      flushPromise = null;
    }
  })();
  return flushPromise;
}

async function flushQueuedLocationPointsInternal(options: FlushOptions): Promise<void> {
  const source = options.source ?? 'foreground';
  const account = Auth.getUser()?.username?.trim();
  if (!account) return;
  const resolved = options.consent !== undefined
    ? { consent: options.consent, source: options.consentSource ?? 'none' }
    : await resolveTrackingConsentForUpload();
  const { consent } = resolved;
  if (!isEligible(consent)) {
    await updateLocationTrackingDebug(account, {
      last_flush_at: new Date().toISOString(),
      last_flush_result: `skipped: consent not eligible (${resolved.source})`,
      queue_size: (await getQueuedLocationPoints()).filter((i) => i.account === account).length,
    });
    return;
  }

  const queue = await mutateQueuedLocationPoints((current) => ({
    points: current,
    result: current,
  }));
  const candidates = queue
    .filter((point) => point.account === account)
    .sort((a, b) => new Date(b.captured_at).getTime() - new Date(a.captured_at).getTime());
  const point = candidates[0];
  const queueSize = candidates.length;
  if (!point) {
    await updateLocationTrackingDebug(account, {
      last_flush_at: new Date().toISOString(),
      last_flush_result: 'sent 0, pending 0',
      last_sent_count: 0,
      queue_size: 0,
      consent,
      consent_source: resolved.source,
    });
    await updateLocationTrackingNotification(account);
    return;
  }

  const now = Date.now();
  const nextRetryAt = new Date(point.next_retry_at).getTime();
  if (Number.isFinite(nextRetryAt) && nextRetryAt > now) {
    await updateLocationTrackingDebug(account, {
      last_flush_at: new Date().toISOString(),
      last_flush_result: `skipped: newest point eligible at ${point.next_retry_at}`,
      last_sent_count: 0,
      queue_size: queueSize,
      consent,
      consent_source: resolved.source,
    });
    await updateLocationTrackingNotification(account);
    return;
  }

  const attemptAt = new Date().toISOString();
  await updatePostDiagnostics(account, source, {
    attemptAt,
    result: 'request in progress',
    status: null,
    error: null,
    nextUpdateAt: null,
  });

  const payload = {
    latitude: toMaxDigits(point.latitude, 8),
    longitude: toMaxDigits(point.longitude, 8),
    accuracy_meters: Math.round(point.accuracy_meters),
  };
  let status: number | null = null;
  let error: string | null = null;
  let rateLimited = false;
  let nextUpdateAt: string | null = null;
  let invalidNextUpdateAt = false;

  try {
    const response = await fetchWithAuth('https://trellisco.in/api/location-tracking/points/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }, uploadFetch);
    if (!response) {
      error = 'Session expired';
    } else {
      status = response.status;
      if (!response.ok) {
        const failure = parseServerFailure(await response.text(), response.status);
        error = failure.message;
        rateLimited = failure.rateLimited;
        nextUpdateAt = failure.nextUpdateAt;
        invalidNextUpdateAt = failure.invalidNextUpdateAt;
      }
    }
  } catch (requestError: unknown) {
    error = requestError instanceof Error ? requestError.message : String(requestError);
    if (status === 429) {
      rateLimited = true;
      invalidNextUpdateAt = true;
    }
  }

  if (!error) {
    const sentAt = new Date().toISOString();
    const remaining = await mutateQueuedLocationPoints((current) => ({
      points: current.filter((item) => item.id !== point.id),
      result: current.filter((item) => item.account === account && item.id !== point.id).length,
    }));
    await updatePostDiagnostics(account, source, {
      result: `success (HTTP ${status})`,
      status,
      error: null,
      nextUpdateAt: null,
    });
    await updateLocationTrackingDebug(account, {
      last_flush_at: sentAt,
      last_flush_result: `sent 1, pending ${remaining}`,
      last_sent_at: sentAt,
      last_sent_count: 1,
      queue_size: remaining,
      last_error: null,
      consent,
      consent_source: resolved.source,
    });
    await updateLocationTrackingNotification(account);
    return;
  }

  const backoffSeconds = [30, 60, 120, 300, 900, 1800, 3600, 7200, 21600][point.retry_count] ?? 43200;
  const retryAt = rateLimited && nextUpdateAt
    ? Date.parse(nextUpdateAt)
    : now + backoffSeconds * 1000;
  if (rateLimited && invalidNextUpdateAt) {
    error = `${error}; rate-limit response missing or invalid next_update_at, using bounded retry`;
  }
  const pending = await mutateQueuedLocationPoints((current) => {
    const sameAccount = current.filter((item) => item.account === account);
    const pendingPoint = sameAccount.find((item) => item.id === point.id) ??
      sameAccount.sort((a, b) => new Date(b.captured_at).getTime() - new Date(a.captured_at).getTime())[0];
    if (!pendingPoint) return { points: current, result: 0 };

    const existingRetryAt = Date.parse(pendingPoint.next_retry_at);
    const applicableRetryAt = Math.max(
      Number.isFinite(existingRetryAt) ? existingRetryAt : 0,
      retryAt,
    );
    const updatedPoint = {
      ...pendingPoint,
      retry_count: Math.max(pendingPoint.retry_count, point.retry_count) + 1,
      next_retry_at: new Date(applicableRetryAt).toISOString(),
    };
    return {
      points: current.map((item) => item.id === pendingPoint.id ? updatedPoint : item),
      result: sameAccount.length,
    };
  });
  await updatePostDiagnostics(account, source, {
    result: rateLimited && nextUpdateAt
      ? `rate limited; retry no earlier than ${nextUpdateAt}`
      : `failed${status !== null ? ` (HTTP ${status})` : ''}: ${error}`,
    status,
    error,
    nextUpdateAt,
  });
  await updateLocationTrackingDebug(account, {
    last_flush_at: new Date().toISOString(),
    last_flush_result: `sent 0, pending ${pending}, error: ${error}`,
    last_sent_count: 0,
    queue_size: pending,
    last_error: error,
    consent,
    consent_source: resolved.source,
  });
  await updateLocationTrackingNotification(account);
}
